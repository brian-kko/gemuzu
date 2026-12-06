import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../src/price-history", () => ({ recordPriceSnapshots: vi.fn() }));

const start = Date.parse("2026-12-06T12:00:00Z");

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const special = (id: number, final = 999) => ({
  id,
  name: `Steam game ${id}`,
  discounted: final < 1999,
  discount_percent: final < 1999 ? 50 : 0,
  final_price: final,
  original_price: 1999,
  header_image: "https://example.com/sale.jpg",
});

const unavailable = () => new Response(null, { status: 503 });

function providers(
  steam: (url: URL) => Response,
  stores: () => Response = unavailable,
) {
  const fetcher = vi.fn((input: string) => {
    const url = new URL(input);
    return Promise.resolve(
      url.hostname === "www.cheapshark.com" ? stores() : steam(url),
    );
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

test("falls back to US Steam specials with each offer's upstream check time", async () => {
  const fetcher = providers((url) => {
    expect(url.href).toBe(
      "https://store.steampowered.com/api/featuredcategories?cc=us&l=en",
    );
    return Response.json({
      specials: {
        items: [special(42), { ...special(43), id: "invalid" }],
      },
    });
  });
  const { fetchDealsWithStatus, PRICE_REUSE_MS } = await import(
    "../src/steam-discovery"
  );
  const first = await fetchDealsWithStatus();
  expect(first).toEqual({
    coverage: "steam",
    live: true,
    offers: [
      {
        id: "steam-42",
        title: "Steam game 42",
        steamAppId: 42,
        cheapestPrice: 9.99,
        normalPrice: 19.99,
        savingsPercent: 50,
        thumb: "https://example.com/sale.jpg",
        storeId: "1",
        storeName: "Steam",
        steamRedeemable: true,
        source: "steam",
        url: "https://store.steampowered.com/app/42/",
        checkedAt: start,
      },
    ],
  });

  vi.setSystemTime(start + PRICE_REUSE_MS - 1);
  expect(await fetchDealsWithStatus()).toEqual(first);
  expect(fetcher).toHaveBeenCalledTimes(3);
  vi.setSystemTime(start + PRICE_REUSE_MS);
  expect((await fetchDealsWithStatus()).offers[0]?.checkedAt).toBe(
    start + PRICE_REUSE_MS,
  );
  expect(fetcher).toHaveBeenCalledTimes(5);
});

test("Steam title search keeps priced matches, including free offers", async () => {
  providers(
    (url) => {
      expect(url.pathname).toBe("/api/storesearch/");
      expect(Object.fromEntries(url.searchParams)).toEqual({
        term: "Portal & friends",
        cc: "US",
        l: "english",
      });
      return Response.json({
        items: [
          {
            id: 10,
            name: "Portal & friends",
            price: { currency: "USD", initial: 2000, final: 500 },
            tiny_image: "https://example.com/tiny.jpg",
          },
          {
            id: 11,
            name: "Portal & friends demo",
            price: { initial: 0, final: 0 },
          },
          { id: 12, name: "Portal & friends soundtrack" },
        ],
      });
    },
    () => Response.json({ error: "unavailable" }),
  );
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  expect(await fetchDealsWithStatus("  Portal & friends  ")).toMatchObject({
    coverage: "steam",
    live: true,
    offers: [
      {
        steamAppId: 10,
        cheapestPrice: 5,
        normalPrice: 20,
        savingsPercent: 75,
        thumb: "https://example.com/tiny.jpg",
        checkedAt: start,
      },
      { steamAppId: 11, cheapestPrice: 0 },
    ],
  });
});

test("Steam fallback applies the price, sale, store and page filters", async () => {
  providers(() =>
    Response.json({
      specials: {
        items: [special(10), special(11, 1000), special(12, 1999)],
      },
    }),
  );
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  expect(
    await fetchDealsWithStatus(undefined, {
      query: "",
      storeIds: ["1", "25"],
      maxPrice: 9.99,
      onSale: true,
    }),
  ).toMatchObject({ coverage: "steam", offers: [{ steamAppId: 10 }] });
  expect(
    (
      await fetchDealsWithStatus(undefined, { query: "", onSale: true })
    ).offers.map((offer) => offer.steamAppId),
  ).toEqual([10, 11]);
  for (const filters of [{ storeIds: ["25"] }, { page: 1 }])
    expect(
      await fetchDealsWithStatus(undefined, { query: "", ...filters }),
    ).toEqual({ coverage: "steam", live: true, offers: [] });
});

test.each([12, 24, 60])(
  "limits Steam fallback to %i results after sorting",
  async (pageSize) => {
    providers(() =>
      Response.json({
        specials: {
          items: Array.from({ length: 61 }, (_, index) =>
            special(index + 1, 61 - index),
          ),
        },
      }),
    );
    const { fetchDealsWithStatus } = await import("../src/steam-discovery");
    const { offers } = await fetchDealsWithStatus(undefined, {
      query: "",
      pageSize,
      sort: "price",
    });
    expect(offers).toHaveLength(pageSize);
    expect(offers[0]?.cheapestPrice).toBe(0.01);
  },
);

test("a successful empty CheapShark array keeps stores coverage without checking Steam", async () => {
  const fetcher = providers(unavailable, () => Response.json([]));
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  expect(await fetchDealsWithStatus()).toEqual({
    coverage: "stores",
    live: true,
    offers: [],
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("an empty Steam search is authoritative even when the catalog has a match", async () => {
  providers(() => Response.json({ items: [] }));
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  expect(await fetchDealsWithStatus("Cyberpunk")).toEqual({
    coverage: "steam",
    live: true,
    offers: [],
  });
});

test("only uses the saved catalog when neither provider answers", async () => {
  providers(unavailable);
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  expect(await fetchDealsWithStatus("Cyberpunk")).toMatchObject({
    coverage: "saved",
    live: false,
    offers: [{ source: "catalog", steamAppId: 1091500 }],
  });
});

test("retries a successful HTTP response with an invalid provider body", async () => {
  let steamOnline = false;
  providers(() =>
    Response.json(
      steamOnline
        ? { specials: { items: [special(42)] } }
        : { error: "unavailable" },
    ),
  );
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  expect((await fetchDealsWithStatus()).coverage).toBe("saved");
  steamOnline = true;
  expect((await fetchDealsWithStatus()).coverage).toBe("steam");
});
