import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { recordPriceSnapshots } from "../src/price-history";

vi.mock("../src/price-history", () => ({ recordPriceSnapshots: vi.fn() }));

const start = Date.parse("2026-12-01T12:00:00Z");
const appId = 424243;
const iso = (at: number) => new Date(at).toISOString();

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(start);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function mockProviders({ steamOffer = true, offers = true } = {}) {
  const fetcher = vi.fn((input: string) => {
    const url = new URL(input);
    if (url.hostname === "store.steampowered.com")
      return Promise.resolve(
        Response.json({
          [appId]: {
            success: true,
            data: {
              name: "Example",
              price_overview: { currency: "USD", initial: 9999, final: 9999 },
            },
          },
        }),
      );
    if (url.searchParams.has("steamAppID"))
      return Promise.resolve(
        Response.json(offers ? [{ gameID: "example" }] : []),
      );
    return Promise.resolve(
      Response.json({
        info: { title: "Example", steamAppID: appId },
        cheapestPriceEver: { price: "4.99" },
        deals: [
          {
            storeID: "7",
            dealID: "retailer",
            price: "4.99",
            retailPrice: "99.99",
            savings: "95",
          },
          ...(steamOffer
            ? [
                {
                  storeID: "1",
                  dealID: "steam",
                  price: "99.99",
                  retailPrice: "99.99",
                  savings: "0",
                },
              ]
            : []),
        ],
      }),
    );
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

test("game-price cache hits retain 12:00 upstream reads at 12:03:29", async () => {
  const fetcher = mockProviders();
  const { fetchGamePrices } = await import("../src/steam-discovery");
  const original = await fetchGamePrices(appId);
  vi.setSystemTime(start + 209_000);
  const cached = await fetchGamePrices(appId);
  expect(cached).toMatchObject({
    currentPrice: 4.99,
    steamPrice: 99.99,
    offersCheckedAt: iso(start),
    steamCheckedAt: iso(start),
    verifiedAt: iso(start),
  });
  expect(cached).toEqual(original);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(recordPriceSnapshots).toHaveBeenLastCalledWith(
    appId,
    iso(start),
    expect.any(Array),
  );
});

test("a metadata fallback keeps Steam's older read and snapshots each provider at its observation time", async () => {
  const fetcher = mockProviders({ steamOffer: false });
  const { fetchGameMetadata, fetchGamePrices } = await import(
    "../src/steam-discovery"
  );
  const metadata = fetchGameMetadata(appId);
  await metadata;
  vi.setSystemTime(start + 120_000);
  const first = await fetchGamePrices(appId, metadata);
  vi.setSystemTime(start + 209_000);
  const cached = await fetchGamePrices(appId);
  for (const result of [first, cached])
    expect(result).toMatchObject({
      offersCheckedAt: iso(start + 120_000),
      steamCheckedAt: iso(start),
      verifiedAt: iso(start),
    });
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(recordPriceSnapshots).toHaveBeenCalledWith(appId, iso(start), [
    expect.objectContaining({ storeID: "1", source: "steam" }),
  ]);
  expect(recordPriceSnapshots).toHaveBeenCalledWith(
    appId,
    iso(start + 120_000),
    [expect.objectContaining({ storeID: "7", source: "cheapshark" })],
  );
});

test("Steam-only fallback never stamps a cached metadata price with response time", async () => {
  const fetcher = mockProviders({ offers: false });
  const { fetchGamePrices } = await import("../src/steam-discovery");
  await fetchGamePrices(appId);
  vi.setSystemTime(start + 209_000);
  expect(await fetchGamePrices(appId)).toMatchObject({
    source: "steam",
    offersCheckedAt: iso(start),
    steamCheckedAt: iso(start),
    verifiedAt: iso(start),
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(recordPriceSnapshots).toHaveBeenLastCalledWith(
    appId,
    iso(start),
    expect.any(Array),
  );
});

test("a read with under 90 s of life left is not reused, so an early re-check gets a new one", async () => {
  const fetcher = mockProviders();
  const { fetchGamePrices } = await import("../src/steam-discovery");
  await fetchGamePrices(appId);
  const calls = fetcher.mock.calls.length;
  vi.setSystemTime(start + 211_000);
  const refreshed = await fetchGamePrices(appId);
  expect(fetcher.mock.calls.length).toBeGreaterThan(calls);
  expect(refreshed).toMatchObject({
    offersCheckedAt: iso(start + 211_000),
    verifiedAt: iso(start + 211_000),
  });
});
