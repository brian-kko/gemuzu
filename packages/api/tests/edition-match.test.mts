import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../src/price-history", () => ({ recordPriceSnapshots: vi.fn() }));

const start = Date.parse("2026-11-19T12:00:00Z");
const minute = 60_000;
const appId = 12345;
const packageId = 1001;
const offer = {
  id: "edition-deal",
  title: "Example Game Deluxe Edition",
  steamAppId: null,
  cheapestPrice: 4.99,
  normalPrice: 99.99,
  savingsPercent: 95,
  storeId: "7",
  url: "https://example.com/deal",
  thumb: "",
};

function appDetails(packagePrice: number, basePrice = 1999) {
  return Response.json({
    [appId]: {
      success: true,
      data: {
        price_overview: { currency: "USD", final: basePrice },
        package_groups: [
          {
            subs: [
              {
                packageid: packageId,
                option_text: "Example Game Deluxe Edition",
                price_in_cents_with_discount: packagePrice,
              },
            ],
          },
        ],
      },
    },
  });
}

function mockSteam(loadPrices: () => Response | Promise<Response>) {
  const search = vi.fn((title: string) =>
    Response.json({
      items:
        title === "example game" ? [{ id: appId, name: "Example Game" }] : [],
    }),
  );
  const appdetails = vi.fn(loadPrices);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      return url.pathname.endsWith("/appdetails")
        ? appdetails()
        : search(url.searchParams.get("term") ?? "");
    }),
  );
  return { search, appdetails };
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout", "performance"],
  });
  vi.setSystemTime(start);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("rechecks package prices independently of the 24-hour title mapping", async () => {
  let packagePrice = 9999;
  let available = true;
  const { search, appdetails } = mockSteam(() =>
    available ? appDetails(packagePrice) : new Response(null, { status: 503 }),
  );
  const { addSteamEditionMatches } = await import("../src/edition-match");

  const [initial] = await addSteamEditionMatches([offer]);
  expect(initial?.steamMatch).toEqual({
    steamAppId: appId,
    matchedBy: "edition-package",
    packageId,
    baseTitle: "Example Game",
    quote: { status: "ok", price: 99.99, checkedAt: start },
  });
  expect(search.mock.calls).toEqual([
    ["example game deluxe edition"],
    ["example game"],
  ]);
  expect(appdetails).toHaveBeenCalledTimes(1);

  vi.setSystemTime(start + minute);
  expect(await addSteamEditionMatches([offer])).toEqual([initial]);
  expect(appdetails).toHaveBeenCalledTimes(1);

  const refreshedAt = start + 6 * minute;
  vi.setSystemTime(refreshedAt);
  packagePrice = 499;
  const [refreshed] = await addSteamEditionMatches([offer]);
  expect(refreshed?.steamMatch).toEqual({
    ...initial?.steamMatch,
    quote: { status: "ok", price: 4.99, checkedAt: refreshedAt },
  });
  expect(appdetails).toHaveBeenCalledTimes(2);

  available = false;
  const failedAt = refreshedAt + 6 * minute;
  vi.setSystemTime(failedAt);
  const [failed] = await addSteamEditionMatches([offer]);
  expect(failed?.steamMatch).toEqual({
    ...initial?.steamMatch,
    quote: { status: "unavailable", checkedAt: failedAt },
  });

  vi.setSystemTime(start + 23 * 60 * minute);
  expect(
    (await addSteamEditionMatches([offer]))[0]?.steamMatch?.quote?.status,
  ).toBe("unavailable");
  expect(appdetails).toHaveBeenCalledTimes(4);
  expect(search).toHaveBeenCalledTimes(2);
});

test("rechecks the base-game price for an exact title match", async () => {
  let basePrice = 1999;
  const { search, appdetails } = mockSteam(() => appDetails(9999, basePrice));
  const { addSteamEditionMatches } = await import("../src/edition-match");
  const baseOffer = { ...offer, title: "Example Game" };

  const [initial] = await addSteamEditionMatches([baseOffer]);
  expect(initial?.steamMatch).toEqual({
    steamAppId: appId,
    matchedBy: "title",
    quote: { status: "ok", price: 19.99, checkedAt: start },
  });

  const refreshedAt = start + 6 * minute;
  vi.setSystemTime(refreshedAt);
  basePrice = 999;
  const [refreshed] = await addSteamEditionMatches([baseOffer]);
  expect(refreshed?.steamMatch).toEqual({
    ...initial?.steamMatch,
    quote: { status: "ok", price: 9.99, checkedAt: refreshedAt },
  });
  expect(appdetails).toHaveBeenCalledTimes(2);
  expect(search).toHaveBeenCalledTimes(1);
});

test("returns at the budget and lets a hanging Steam read warm the cache", async () => {
  const { search, appdetails } = mockSteam(
    () =>
      new Promise((resolve) =>
        setTimeout(() => resolve(appDetails(499)), 1600),
      ),
  );
  const { addSteamEditionMatches } = await import("../src/edition-match");
  let finished = false;
  const cold = addSteamEditionMatches([offer]).then((offers) => {
    finished = true;
    return offers;
  });

  await vi.advanceTimersByTimeAsync(1499);
  expect(appdetails).toHaveBeenCalledTimes(1);
  expect(finished).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(finished).toBe(true);
  const unenriched = await cold;
  expect(unenriched).toEqual([{ ...offer, steamLookupStatus: "pending" }]);

  await vi.advanceTimersByTimeAsync(100);
  const { lookupSteamEdition } = await import("../src/edition-match");
  const warm = await lookupSteamEdition(offer.title);
  expect(warm.steamLookupStatus).toBe("matched");
  expect(warm.steamMatch).toMatchObject({
    packageId,
    quote: { status: "ok", price: 4.99, checkedAt: start + 1600 },
  });
  expect(appdetails).toHaveBeenCalledTimes(1);
  expect(search).toHaveBeenCalledTimes(2);
  expect(unenriched).toEqual([{ ...offer, steamLookupStatus: "pending" }]);
});

test("base quotes retain the Steam read time across batches and edition reads", async () => {
  const { appdetails } = mockSteam(() => appDetails(9999));
  const { addSteamEditionMatches } = await import("../src/edition-match");
  const { fetchSteamPrices } = await import("../src/steam-discovery");
  const [matched] = await addSteamEditionMatches([offer]);
  expect(matched?.steamMatch?.quote).toEqual({
    status: "ok",
    price: 99.99,
    checkedAt: start,
  });

  // Within PRICE_REUSE_MS (TTL − 90 s) the read is reused.
  vi.setSystemTime(start + 3 * minute);
  const direct = {
    ...offer,
    id: "base-deal",
    steamAppId: appId,
    title: "Example Game",
  };
  const [enriched] = await addSteamEditionMatches([direct]);
  const quote = { status: "ok", price: 19.99, checkedAt: start };
  expect(enriched?.steamQuote).toEqual(quote);
  expect(await fetchSteamPrices([appId])).toEqual({ [appId]: quote });
  expect(appdetails).toHaveBeenCalledTimes(1);

  vi.setSystemTime(start + 5 * minute);
  expect(await fetchSteamPrices([appId])).toEqual({
    [appId]: { ...quote, checkedAt: start + 5 * minute },
  });
  expect(appdetails).toHaveBeenCalledTimes(2);
});

test("completed misses stay distinct from failed searches and failures can be retried by title", async () => {
  let available = false;
  const fetch = vi.fn(() =>
    Promise.resolve(
      available
        ? Response.json({ items: [], total: 0 })
        : new Response(null, { status: 503 }),
    ),
  );
  vi.stubGlobal("fetch", fetch);
  const { addSteamEditionMatches, lookupSteamEdition } = await import(
    "../src/edition-match"
  );
  expect((await addSteamEditionMatches([offer]))[0]?.steamLookupStatus).toBe(
    "failed",
  );
  available = true;
  expect(await lookupSteamEdition(offer.title)).toEqual({
    steamLookupStatus: "none",
  });
  const calls = fetch.mock.calls.length;
  expect(await lookupSteamEdition(offer.title)).toEqual({
    steamLookupStatus: "none",
  });
  expect(fetch).toHaveBeenCalledTimes(calls);
});

test("the title follow-up also returns pending at its budget and shares the running lookup", async () => {
  const { appdetails, search } = mockSteam(
    () =>
      new Promise((resolve) =>
        setTimeout(() => resolve(appDetails(499)), 1600),
      ),
  );
  const { lookupSteamEdition } = await import("../src/edition-match");
  const first = lookupSteamEdition(offer.title, 100);
  await vi.advanceTimersByTimeAsync(100);
  expect(await first).toEqual({ steamLookupStatus: "pending" });
  const second = lookupSteamEdition(offer.title, 100);
  await vi.advanceTimersByTimeAsync(100);
  expect(await second).toEqual({ steamLookupStatus: "pending" });
  await vi.advanceTimersByTimeAsync(1400);
  expect(await lookupSteamEdition(offer.title)).toMatchObject({
    steamLookupStatus: "matched",
    steamMatch: { packageId: 1001 },
  });
  expect(appdetails).toHaveBeenCalledTimes(1);
  expect(search).toHaveBeenCalledTimes(2);
});

test("a bulk read preserves valid prices, verified no-price, and unavailable independently", async () => {
  const fetch = vi.fn(async (input: string) => {
    const url = new URL(input);
    if (!url.searchParams.has("filters")) {
      return Response.json({
        23456: { success: true, data: { is_free: false } },
        34567: { success: true, data: { is_free: true } },
        45678: { success: false },
      });
    }
    // 56789 is missing from Steam's answer: that's a failed read.
    return Response.json({
      [appId]: { success: true, data: { price_overview: { final: 1999 } } },
      23456: { success: true, data: [] },
      34567: { success: true, data: [] },
      45678: { success: false },
    });
  });
  vi.stubGlobal("fetch", fetch);
  const { fetchSteamPrices } = await import("../src/steam-discovery");
  const initial = await fetchSteamPrices([appId, 23456, 34567, 45678, 56789]);
  expect(initial).toEqual({
    [appId]: { status: "ok", price: 19.99, checkedAt: start },
    23456: { status: "no-price", checkedAt: start },
    34567: { status: "ok", price: 0, checkedAt: start },
    // Steam answered success:false: delisted or not sold here, not a failure.
    45678: { status: "no-price", checkedAt: start },
    56789: { status: "unavailable", checkedAt: start },
  });

  vi.setSystemTime(start + minute);
  expect(await fetchSteamPrices([23456, appId, 34567])).toEqual({
    [appId]: initial[appId],
    23456: initial[23456],
    34567: initial[34567],
  });
  // One filtered batch plus one full check per no-price app; then all cached.
  expect(fetch).toHaveBeenCalledTimes(4);
});

test("a provider failure can be retried without a cached unavailable result", async () => {
  let available = false;
  const { appdetails } = mockSteam(() =>
    available ? appDetails(9999) : new Response(null, { status: 503 }),
  );
  const { fetchSteamPrices } = await import("../src/steam-discovery");
  expect(await fetchSteamPrices([appId])).toEqual({
    [appId]: { status: "unavailable", checkedAt: start },
  });

  available = true;
  vi.setSystemTime(start + 100);
  expect(await fetchSteamPrices([appId])).toEqual({
    [appId]: { status: "ok", price: 19.99, checkedAt: start + 100 },
  });
  expect(appdetails).toHaveBeenCalledTimes(2);
});

test("enriches ready base quotes within the same budget as slow edition matches", async () => {
  const { appdetails } = mockSteam(() => appDetails(9999));
  const steamFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (input: string) => {
    if (new URL(input).pathname.endsWith("/storesearch/"))
      return new Promise(() => undefined);
    return steamFetch(input);
  });
  const { addSteamEditionMatches } = await import("../src/edition-match");
  const result = addSteamEditionMatches([
    offer,
    { ...offer, steamAppId: appId },
  ]);
  await vi.advanceTimersByTimeAsync(1500);
  expect(await result).toEqual([
    { ...offer, steamLookupStatus: "pending" },
    {
      ...offer,
      steamAppId: appId,
      steamLookupStatus: "matched",
      steamQuote: { status: "ok", price: 19.99, checkedAt: start },
    },
  ]);
  expect(appdetails).toHaveBeenCalledTimes(1);
});

test("retailer checks keep their original time and extra store names are cached for a day", async () => {
  const fetch = vi.fn(async (input: string) => {
    const { pathname } = new URL(input);
    if (pathname.endsWith("/stores"))
      return Response.json([{ storeID: "90", storeName: "Example Retailer" }]);
    if (pathname.endsWith("/deals"))
      return Response.json([
        {
          dealID: "base-deal",
          title: "Example Game",
          salePrice: "4.99",
          storeID: "90",
          steamAppID: appId,
        },
      ]);
    return appDetails(9999);
  });
  vi.stubGlobal("fetch", fetch);
  const { addSteamEditionMatches } = await import("../src/edition-match");
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  const load = async () =>
    addSteamEditionMatches((await fetchDealsWithStatus("Example Game")).offers);
  expect((await load())[0]).toMatchObject({
    checkedAt: start,
    storeName: "Example Retailer",
  });
  vi.setSystemTime(start + minute);
  expect((await load())[0]).toMatchObject({
    checkedAt: start,
    storeName: "Example Retailer",
  });
  vi.setSystemTime(start + 60 * minute);
  expect((await load())[0]).toMatchObject({
    checkedAt: start + 60 * minute,
    storeName: "Example Retailer",
  });
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith("/stores")),
  ).toHaveLength(1);
});

test("a package retry preserves the mapping and distinguishes a removed Steam price", async () => {
  let packageExists = true;
  const { search, appdetails } = mockSteam(() =>
    packageExists
      ? appDetails(9999)
      : Response.json({
          [appId]: {
            success: true,
            data: { price_overview: { currency: "USD", final: 1999 } },
          },
        }),
  );
  const { addSteamEditionMatches } = await import("../src/edition-match");
  const { fetchSteamPrices } = await import("../src/steam-discovery");

  const [first] = await addSteamEditionMatches([offer]);
  expect(first?.steamMatch?.quote).toEqual({
    status: "ok",
    price: 99.99,
    checkedAt: start,
  });
  vi.setSystemTime(start + 6 * minute);
  packageExists = false;
  const quote = { status: "no-price", checkedAt: start + 6 * minute };
  expect(await fetchSteamPrices([appId], packageId)).toEqual({
    [appId]: quote,
  });
  expect((await addSteamEditionMatches([offer]))[0]?.steamMatch).toEqual({
    ...first?.steamMatch,
    quote,
  });
  expect(search).toHaveBeenCalledTimes(2);
  expect(appdetails).toHaveBeenCalledTimes(2);
});

test("exact Deluxe and Digital Deluxe packages retain their separate identities", async () => {
  mockSteam(() =>
    Response.json({
      [appId]: {
        success: true,
        data: {
          price_overview: { currency: "USD", final: 1999 },
          package_groups: [
            {
              subs: [
                {
                  packageid: 1001,
                  option_text: "Example Game Deluxe Edition",
                  price_in_cents_with_discount: 5999,
                },
                {
                  packageid: 1002,
                  option_text: "Example Game Digital Deluxe Edition",
                  price_in_cents_with_discount: 6999,
                },
              ],
            },
          ],
        },
      },
    }),
  );
  const { addSteamEditionMatches } = await import("../src/edition-match");
  const results = await addSteamEditionMatches([
    offer,
    {
      ...offer,
      id: "digital-deluxe",
      title: "Example Game Digital Deluxe Edition",
    },
  ]);
  expect(results.map((result) => result.steamLookupStatus)).toEqual([
    "matched",
    "matched",
  ]);
  expect(results.map((result) => result.steamMatch)).toMatchObject([
    { packageId: 1001, quote: { price: 59.99 } },
    { packageId: 1002, quote: { price: 69.99 } },
  ]);
});

test("offers past the per-request lookup cap stay pending instead of failing unasked", async () => {
  const fetch = vi.fn(() => Promise.resolve(Response.json({ items: [] })));
  vi.stubGlobal("fetch", fetch);
  const { addSteamEditionMatches } = await import("../src/edition-match");
  const offers = Array.from({ length: 45 }, (_, index) => ({
    ...offer,
    id: `deal-${index}`,
    title: `Unmatched Game ${index}`,
  }));
  const result = await addSteamEditionMatches(offers);
  expect(
    result.slice(0, 40).every((deal) => deal.steamLookupStatus === "none"),
  ).toBe(true);
  expect(result.slice(40).map((deal) => deal.steamLookupStatus)).toEqual(
    Array(5).fill("pending"),
  );
  expect(result.some((deal) => deal.steamLookupStatus === "failed")).toBe(
    false,
  );
});
