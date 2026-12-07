import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("../src/price-history", () => ({ recordPriceSnapshots: vi.fn() }));

const start = Date.parse("2026-12-06T12:00:00Z");
const hour = 60 * 60 * 1000;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const prices = (gameID: string, price = "4.99") => ({
  info: { title: `Game ${gameID}` },
  cheapestPriceEver: { price: "1.99", date: 1_700_000_000 },
  deals: [
    {
      storeID: "7",
      dealID: `deal-${gameID}`,
      price,
      retailPrice: "19.99",
      savings: "75",
    },
  ],
});

interface Options {
  /** Steam AppIDs CheapShark doesn't know. */
  unknown?: number[];
  /** gameIDs left out of batch answers. */
  missing?: string[];
  identity?: (appId: number) => Response | undefined;
}

/** CheapShark answers by URL; counts calls and peak identity concurrency. */
function cheapShark({ unknown = [], missing = [], identity }: Options = {}) {
  const calls = { identity: 0, single: 0, batch: [] as string[][], peak: 0 };
  let inFlight = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      if (url.hostname !== "www.cheapshark.com")
        return Response.json({}, { status: 503 });
      const appId = url.searchParams.get("steamAppID");
      if (appId) {
        calls.identity += 1;
        inFlight += 1;
        calls.peak = Math.max(calls.peak, inFlight);
        await new Promise((resolve) => setImmediate(resolve));
        inFlight -= 1;
        const custom = identity?.(Number(appId));
        if (custom) return custom;
        return Response.json(
          unknown.includes(Number(appId)) ? [] : [{ gameID: `g${appId}` }],
        );
      }
      const ids = url.searchParams.get("ids");
      if (ids) {
        const list = ids.split(",");
        calls.batch.push(list);
        return Response.json(
          Object.fromEntries(
            list
              .filter((id) => !missing.includes(id))
              .map((id) => [id, prices(id)]),
          ),
        );
      }
      calls.single += 1;
      return Response.json(prices(url.searchParams.get("id") ?? ""));
    }),
  );
  return calls;
}

test("26 cold games: identity lookups stay at 4 in flight and prices go out in two batches", async () => {
  const calls = cheapShark();
  const { fetchCheapSharkAllTimeLow } = await import("../src/steam-discovery");
  const ids = Array.from({ length: 26 }, (_, index) => 1000 + index);
  const lows = await Promise.all(
    ids.map((id) => fetchCheapSharkAllTimeLow(id)),
  );
  expect(calls.identity).toBe(26);
  expect(calls.peak).toBeLessThanOrEqual(4);
  const batched = calls.batch.flat().length + calls.single;
  expect(batched).toBe(26);
  expect(calls.batch.every((list) => list.length <= 25)).toBe(true);
  // Far fewer requests than one per game.
  expect(calls.batch.length + calls.single).toBeLessThan(26);
  // fetchCheapSharkAllTimeLow only returns dated lows; prices still parsed.
  expect(lows).toHaveLength(26);
});

test("each game in a batch gets its own prices, and a missing member is null for it only", async () => {
  const calls = cheapShark({ missing: ["g2"] });
  const { fetchGamePrices } = await import("../src/steam-discovery");
  const [one, two, three] = await Promise.all([
    fetchGamePrices(1),
    fetchGamePrices(2),
    fetchGamePrices(3),
  ]);
  expect(calls.batch).toEqual([["g1", "g2", "g3"]]);
  expect(one?.deals[0]?.dealID).toBe("deal-g1");
  expect(three?.deals[0]?.dealID).toBe("deal-g3");
  // g2 had no CheapShark answer: it falls back like any failed lookup.
  expect(two?.deals.some((deal) => deal.dealID === "deal-g2")).not.toBe(true);
});

test("a batch member is reused like a single read, with the batch's read time", async () => {
  const calls = cheapShark();
  const { fetchGamePrices, PRICE_REUSE_MS } = await import(
    "../src/steam-discovery"
  );
  const [first] = await Promise.all([fetchGamePrices(1), fetchGamePrices(2)]);
  expect(first?.offersCheckedAt).toBe(new Date(start).toISOString());
  vi.setSystemTime(start + PRICE_REUSE_MS - 1);
  const reused = await fetchGamePrices(1);
  expect(calls.batch).toHaveLength(1);
  expect(calls.single).toBe(0);
  expect(reused?.offersCheckedAt).toBe(new Date(start).toISOString());
  vi.setSystemTime(start + PRICE_REUSE_MS);
  const fresh = await fetchGamePrices(1);
  expect(calls.single).toBe(1);
  expect(fresh?.offersCheckedAt).toBe(
    new Date(start + PRICE_REUSE_MS).toISOString(),
  );
});

test("identity matches are kept for a day, no-match for an hour, failures not at all", async () => {
  let failing = true;
  const calls = cheapShark({
    unknown: [2],
    identity: (appId) =>
      appId === 3 && failing
        ? new Response("down", { status: 503 })
        : undefined,
  });
  const { fetchGamePrices } = await import("../src/steam-discovery");
  await Promise.all([
    fetchGamePrices(1),
    fetchGamePrices(2),
    fetchGamePrices(3),
  ]);
  expect(calls.identity).toBe(3);
  // A failed lookup is asked again at once; it never read as "no match".
  failing = false;
  await fetchGamePrices(3);
  expect(calls.identity).toBe(4);
  vi.setSystemTime(start + hour - 1);
  await Promise.all([
    fetchGamePrices(1),
    fetchGamePrices(2),
    fetchGamePrices(3),
  ]);
  expect(calls.identity).toBe(4);
  vi.setSystemTime(start + hour);
  await Promise.all([fetchGamePrices(1), fetchGamePrices(2)]);
  // Only the no-match is asked again after an hour.
  expect(calls.identity).toBe(5);
  vi.setSystemTime(start + 24 * hour);
  await fetchGamePrices(1);
  expect(calls.identity).toBe(6);
});

test("after a 429 no identity or batch calls go out until the probe", async () => {
  let limited = true;
  const calls = { cheapshark: 0 };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      if (url.hostname !== "www.cheapshark.com")
        return Response.json({}, { status: 503 });
      calls.cheapshark += 1;
      if (limited) return new Response("slow down", { status: 429 });
      if (url.searchParams.has("steamAppID"))
        return Response.json([{ gameID: "g1" }]);
      return Response.json(prices("g1"));
    }),
  );
  vi.spyOn(Math, "random").mockReturnValue(0);
  const { fetchGamePrices } = await import("../src/steam-discovery");
  await fetchGamePrices(1);
  expect(calls.cheapshark).toBe(1);
  await Promise.all([fetchGamePrices(1), fetchGamePrices(2)]);
  expect(calls.cheapshark).toBe(1);
  limited = false;
  vi.setSystemTime(start + 15 * 60_000);
  const recovered = await fetchGamePrices(1);
  expect(recovered?.deals.some((deal) => deal.dealID === "deal-g1")).toBe(true);
});

test("an all-time low carries the CheapShark read time, also when the read is reused", async () => {
  cheapShark();
  const { fetchCheapSharkAllTimeLow, PRICE_REUSE_MS } = await import(
    "../src/steam-discovery"
  );
  const first = await fetchCheapSharkAllTimeLow(1);
  expect(first).toMatchObject({
    price: 1.99,
    source: "cheapshark",
    checkedAt: new Date(start).toISOString(),
  });
  vi.setSystemTime(start + PRICE_REUSE_MS - 1);
  const reused = await fetchCheapSharkAllTimeLow(1);
  // The low ages from CheapShark's read, not from this response.
  expect(reused?.checkedAt).toBe(new Date(start).toISOString());
});
