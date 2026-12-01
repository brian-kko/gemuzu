import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../src/price-history", () => ({ recordPriceSnapshots: vi.fn() }));

const start = Date.parse("2026-11-19T12:00:00Z");
const minute = 60_000;
const appId = 12345;
const packageId = 67890;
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
    price: 99.99,
    checkedAt: start,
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
    price: 4.99,
    checkedAt: refreshedAt,
  });
  expect(appdetails).toHaveBeenCalledTimes(2);

  available = false;
  vi.setSystemTime(refreshedAt + 6 * minute);
  expect(await addSteamEditionMatches([offer])).toEqual([offer]);

  vi.setSystemTime(start + 23 * 60 * minute);
  expect(await addSteamEditionMatches([offer])).toEqual([refreshed]);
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
    price: 19.99,
    checkedAt: start,
  });

  const refreshedAt = start + 6 * minute;
  vi.setSystemTime(refreshedAt);
  basePrice = 999;
  const [refreshed] = await addSteamEditionMatches([baseOffer]);
  expect(refreshed?.steamMatch).toEqual({
    ...initial?.steamMatch,
    price: 9.99,
    checkedAt: refreshedAt,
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
  expect(unenriched).toEqual([offer]);

  await vi.advanceTimersByTimeAsync(100);
  const [warm] = await addSteamEditionMatches([offer]);
  expect(warm?.steamMatch).toMatchObject({
    packageId,
    price: 4.99,
    checkedAt: start + 1600,
  });
  expect(appdetails).toHaveBeenCalledTimes(1);
  expect(search).toHaveBeenCalledTimes(2);
  expect(unenriched).toEqual([offer]);
});
