// Run: node --test apps/nextjs/ux/upstream/transport.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";

import { createTransport, upstreamKey } from "./transport.mjs";

const deals = "https://www.cheapshark.com/api/1.0/deals?storeID=1&pageSize=12";

/**
 * @param {string} mode
 * @param {Record<string, import("./transport.mjs").Entry>} [entries]
 * @param {string} [scenario]
 * @param {(url: string) => Response} [live]
 */
function harness(mode, entries = {}, scenario = "healthy", live) {
  /** @type {import("./transport.mjs").Store[]} */
  const saved = [];
  /** @type {import("./transport.mjs").Stats[]} */
  const reports = [];
  let outbound = 0;
  const fetch = createTransport({
    mode,
    scenario,
    realFetch: (input) => {
      outbound += 1;
      return Promise.resolve(
        live ? live(String(input)) : Response.json([{ live: true }]),
      );
    },
    load: () => ({ entries: structuredClone(entries) }),
    save: (store) => saved.push(structuredClone(store)),
    report: (stats) => reports.push(structuredClone(stats)),
  });
  return {
    fetch,
    saved,
    stats: () => {
      const last = reports.at(-1);
      if (!last) throw new Error("No transport report yet");
      return last;
    },
    outbound: () => outbound,
  };
}

test("keys sort query parameters", () => {
  assert.equal(
    upstreamKey(
      "get",
      "https://www.cheapshark.com/api/1.0/deals?pageSize=12&storeID=1",
    ),
    upstreamKey("GET", deals),
  );
});

test("replay serves recordings and never goes out", async () => {
  const key = upstreamKey("GET", deals);
  const { fetch, stats, outbound } = harness("replay", {
    [key]: {
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{ replayed: true }]),
      recordedAt: "2026-12-06T14:00:00.000Z",
    },
  });
  const response = await fetch(
    "https://www.cheapshark.com/api/1.0/deals?pageSize=12&storeID=1",
  );
  assert.deepEqual(await response.json(), [{ replayed: true }]);
  const miss = await fetch(
    "https://store.steampowered.com/api/appdetails?appids=1",
  );
  assert.equal(miss.status, 599);
  assert.equal(outbound(), 0);
  assert.equal(stats().replayed, 1);
  assert.deepEqual(stats().misses, [
    upstreamKey(
      "GET",
      "https://store.steampowered.com/api/appdetails?appids=1",
    ),
  ]);
  assert.equal(stats().recordedFrom, "2026-12-06T14:00:00.000Z");
});

test("image CDNs and localhost pass through", async () => {
  const { fetch, outbound } = harness("replay");
  await fetch(
    "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/header.jpg",
  );
  await fetch("http://localhost:3101/api/trpc");
  assert.equal(outbound(), 2);
});

test("record fetches a missing address once, then replays it", async () => {
  const { fetch, saved, outbound, stats } = harness("record");
  await fetch(deals);
  await fetch(deals);
  assert.equal(outbound(), 1);
  assert.equal(saved.length, 1);
  assert.equal(stats().recorded, 1);
  assert.equal(stats().replayed, 1);
});

test("record refuses to save a 429 or 5xx as data", async () => {
  const { fetch, saved, stats } = harness(
    "record",
    {},
    "healthy",
    () => new Response("slow down", { status: 429 }),
  );
  const response = await fetch(deals);
  assert.equal(response.status, 429);
  assert.equal(saved.length, 0);
  assert.equal(stats().refused.length, 1);
});

test("scenarios override recordings without network", async () => {
  const key = upstreamKey("GET", deals);
  const steam =
    "https://store.steampowered.com/api/featuredcategories?cc=us&l=en";
  const entries = {
    [key]: { status: 200, contentType: "application/json", body: "[]" },
    [upstreamKey("GET", steam)]: {
      status: 200,
      contentType: "application/json",
      body: "{}",
    },
  };
  const limited = harness("replay", entries, "cheapshark-429");
  assert.equal((await limited.fetch(deals)).status, 429);
  assert.equal((await limited.fetch(steam)).status, 200);
  const down = harness("replay", entries, "both-down");
  assert.equal((await down.fetch(deals)).status, 429);
  assert.equal((await down.fetch(steam)).status, 503);
  assert.equal(limited.outbound() + down.outbound(), 0);
});
