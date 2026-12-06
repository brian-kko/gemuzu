import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../src/price-history", () => ({ recordPriceSnapshots: vi.fn() }));

const start = Date.parse("2026-12-06T12:00:00Z");
const minute = 60_000;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const deal = {
  dealID: "d1",
  title: "Store game",
  salePrice: "4.99",
  normalPrice: "19.99",
  savings: "75",
  steamAppID: null,
  storeID: "7",
  thumb: "https://example.com/t.jpg",
};

const specials = {
  specials: {
    items: [
      {
        id: 10,
        name: "Steam game",
        discounted: true,
        discount_percent: 50,
        final_price: 999,
        original_price: 1999,
        header_image: "https://example.com/sale.jpg",
      },
    ],
  },
};

/** Counts CheapShark calls; `cheapshark` decides each answer. */
function upstream(cheapshark: () => Response) {
  const calls = { cheapshark: 0, steam: 0, agents: [] as string[] };
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string, init?: RequestInit) => {
      const url = new URL(input);
      calls.agents.push(
        new Headers(init?.headers).get("User-Agent") ?? "(none)",
      );
      if (url.hostname === "www.cheapshark.com") {
        calls.cheapshark += 1;
        return Promise.resolve(cheapshark());
      }
      calls.steam += 1;
      return Promise.resolve(Response.json(specials));
    }),
  );
  return calls;
}

const limited = (retryAfter?: string) =>
  new Response("Too many requests", {
    status: 429,
    headers: retryAfter ? { "Retry-After": retryAfter } : {},
  });

test("one 429 pauses every CheapShark endpoint while Steam keeps answering", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const calls = upstream(() => limited());
  const { fetchDealsWithStatus, fetchJson } = await import(
    "../src/steam-discovery"
  );
  expect(await fetchDealsWithStatus()).toMatchObject({ coverage: "steam" });
  expect(calls.cheapshark).toBe(1);
  // Other searches, game lookups and the store list don't ask again.
  await fetchDealsWithStatus("other");
  await fetchJson("https://www.cheapshark.com/api/1.0/games?id=1");
  await fetchJson("https://www.cheapshark.com/api/1.0/stores");
  expect(calls.cheapshark).toBe(1);
  expect(calls.steam).toBeGreaterThan(0);
  // Still paused just before 15 minutes.
  vi.setSystemTime(start + 15 * minute - 1);
  await fetchDealsWithStatus("later");
  expect(calls.cheapshark).toBe(1);
});

test("Retry-After in seconds or as a date sets the pause", async () => {
  const { parseRetryAfter } = await import("../src/upstream-breaker");
  expect(parseRetryAfter("120", start)).toBe(120_000);
  expect(parseRetryAfter(new Date(start + 90_000).toUTCString(), start)).toBe(
    90_000,
  );
  expect(parseRetryAfter("soon", start)).toBeUndefined();
  expect(parseRetryAfter(null, start)).toBeUndefined();

  const calls = upstream(() => limited("120"));
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  await fetchDealsWithStatus();
  vi.setSystemTime(start + 119_000);
  await fetchDealsWithStatus("a");
  expect(calls.cheapshark).toBe(1);
  vi.setSystemTime(start + 120_000);
  await fetchDealsWithStatus("b");
  expect(calls.cheapshark).toBe(2);
});

test("after the pause exactly one probe goes out, and only it can resume requests", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  let answer: () => Response = () => limited();
  const calls = upstream(() => answer());
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  const { cheapSharkBreakerState } = await import("../src/upstream-breaker");
  await fetchDealsWithStatus();
  vi.setSystemTime(start + 15 * minute);
  // Concurrent requests at expiry: one probe, the rest use Steam at once.
  let release: (response: Response) => void = () => undefined;
  answer = () => limited();
  const probeAnswer = new Promise<Response>((resolve) => (release = resolve));
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string) => {
      if (new URL(input).hostname === "www.cheapshark.com") {
        calls.cheapshark += 1;
        return probeAnswer;
      }
      return Promise.resolve(Response.json(specials));
    }),
  );
  const probe = fetchDealsWithStatus("probe");
  const others = await Promise.all([
    fetchDealsWithStatus(),
    fetchDealsWithStatus(undefined, { pageSize: 24 }),
  ]);
  expect(others.every((result) => result.coverage === "steam")).toBe(true);
  expect(calls.cheapshark).toBe(2);
  release(Response.json([deal]));
  expect(await probe).toMatchObject({ coverage: "stores" });
  expect(cheapSharkBreakerState()).toMatchObject({ openUntil: 0, failures: 0 });
});

test("a failed probe doubles the pause, and a late success from before the 429 doesn't resume", async () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  const { admitCheapShark, settleCheapShark, cheapSharkBreakerState } =
    await import("../src/upstream-breaker");
  const early = admitCheapShark(start);
  expect(early).toBe("open");
  const second = admitCheapShark(start);
  settleCheapShark("open", 429, null, start);
  // The request sent before the 429 answers late with 200.
  settleCheapShark(early as "open", 200, null, start + 1000);
  expect(cheapSharkBreakerState().openUntil).toBe(start + 15 * minute);
  expect(second).toBe("open");
  expect(admitCheapShark(start + 15 * minute)).toBe("probe");
  settleCheapShark("probe", 429, null, start + 15 * minute);
  expect(cheapSharkBreakerState().openUntil).toBe(
    start + 15 * minute + 30 * minute,
  );
  expect(admitCheapShark(start + 45 * minute)).toBe("probe");
  settleCheapShark("probe", 0, null, start + 45 * minute);
  expect(cheapSharkBreakerState().openUntil).toBe(
    start + 45 * minute + 60 * minute,
  );
});

test("errors other than 429 don't open the breaker", async () => {
  const calls = upstream(() => new Response("oops", { status: 503 }));
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  await fetchDealsWithStatus();
  await fetchDealsWithStatus("again");
  expect(calls.cheapshark).toBe(2);
});

test("requests identify Gemuzu with the configured contact, or the repo URL", async () => {
  vi.stubEnv("CHEAPSHARK_CONTACT", "api@example.com");
  const calls = upstream(() => Response.json([deal]));
  const { fetchDealsWithStatus } = await import("../src/steam-discovery");
  await fetchDealsWithStatus();
  expect(calls.agents).toContain("GemuzuApp/1.0 (api@example.com)");
  vi.stubEnv("CHEAPSHARK_CONTACT", "");
  const { upstreamUserAgent } = await import("../src/upstream-breaker");
  expect(upstreamUserAgent()).toBe(
    "GemuzuApp/1.0 (+https://github.com/brian-kko/gemuzu)",
  );
});

test("a lower price seen today doesn't take the saved catalog low's date", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string) => {
      const url = new URL(input);
      if (url.hostname === "www.cheapshark.com")
        return Promise.resolve(new Response("busy", { status: 503 }));
      return Promise.resolve(
        Response.json({
          "1091500": {
            success: true,
            data: {
              name: "Cyberpunk 2077",
              price_overview: { currency: "USD", initial: 5999, final: 999 },
            },
          },
        }),
      );
    }),
  );
  const { fetchGamePrices } = await import("../src/steam-discovery");
  const { curatedGames, catalogVerifiedAt } = await import(
    "../src/curated-games"
  );
  const saved = curatedGames.find((game) => game.steamAppId === 1091500);
  const prices = await fetchGamePrices(1091500);
  expect(prices).toMatchObject({
    currentPrice: 9.99,
    historicalLow: saved?.historicalLow,
    historicalLowSource: "catalog",
    historicalLowAsOf: catalogVerifiedAt,
  });
  expect(saved?.historicalLow).toBeGreaterThan(9.99);
});

test("an unconfigured history is empty; a failed configured read is an error", async () => {
  const { getObservedPriceHistory } = await vi.importActual<
    typeof import("../src/price-history")
  >("../src/price-history");
  await expect(getObservedPriceHistory(undefined, 1, 30)).resolves.toEqual({
    points: [],
    observedSince: null,
  });
  const failing = {
    selectDistinctOn: () => {
      throw new Error("connection refused");
    },
    select: () => {
      throw new Error("connection refused");
    },
  } as unknown as Parameters<typeof getObservedPriceHistory>[0];
  await expect(getObservedPriceHistory(failing, 1, 30)).rejects.toThrow(
    "Price history unavailable",
  );
  vi.stubEnv("PRICE_HISTORY", "off");
  await expect(getObservedPriceHistory(failing, 1, 30)).resolves.toEqual({
    points: [],
    observedSince: null,
  });
});
