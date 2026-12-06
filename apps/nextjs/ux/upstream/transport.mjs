/**
 * UX audit upstream transport: a Node preload for the audit's own server only
 * (`NODE_OPTIONS=--import <this file>`, set in playwright.ux.config.ts). It is
 * never imported by the app, so production can't pick it up.
 *
 * It wraps the server's outbound `fetch` for upstream APIs (CheapShark, Steam
 * store/news, Riot news). Image CDNs pass through untouched.
 *
 * UX_UPSTREAM:
 *   replay (default for ux:audit): serve recorded responses only. A request
 *     with no recording gets a 599 and is listed in the report; the audit
 *     fails on any miss. No upstream request leaves the machine.
 *   record (ux:record): serve what's recorded, fetch each missing address
 *     live once and save it. A 429 or 5xx is never saved as data.
 *   live: no interception (today's behaviour).
 * UX_UPSTREAM_SCENARIO: healthy (default) | cheapshark-429 | both-down.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const fixturesFile = join(here, "fixtures", "upstream.json");
export const statsFile = join(here, "..", "report", "upstream.json");

/** @param {string} host */
const passThroughHost = (host) =>
  ["localhost", "127.0.0.1", "[::1]", "::1"].includes(host) ||
  host.endsWith("steamstatic.com") ||
  host.endsWith("akamaihd.net");

/** @param {string} host */
const cheapSharkHost = (host) => host === "www.cheapshark.com";
/** @param {string} host */
const steamHost = (host) =>
  host === "store.steampowered.com" || host === "api.steampowered.com";

/**
 * Method + URL with sorted query parameters.
 * @param {string} method
 * @param {string} href
 */
export function upstreamKey(method, href) {
  const url = new URL(href);
  url.searchParams.sort();
  url.hash = "";
  return `${method.toUpperCase()} ${url.href}`;
}

/**
 * What a scenario says about a host, before any recording is consulted.
 * @param {string} scenario
 * @param {string} host
 */
export function scenarioResponse(scenario, host) {
  if (scenario === "cheapshark-429" || scenario === "both-down") {
    if (cheapSharkHost(host))
      return new Response("Rate limited (audit scenario)", { status: 429 });
  }
  if (scenario === "both-down" && steamHost(host))
    return new Response("Unavailable (audit scenario)", { status: 503 });
  return undefined;
}

/**
 * @typedef {{ status: number, contentType: string | null, body: string, recordedAt?: string }} Entry
 * @typedef {{ entries: Record<string, Entry> }} Store
 * @typedef {{ mode: string, scenario: string, recordedFrom: string | null, recordedTo: string | null, replayed: number, recorded: number, outbound: number, misses: string[], refused: string[] }} Stats
 * @param {{
 *   mode: string,
 *   scenario?: string,
 *   realFetch: typeof fetch,
 *   load?: () => Store,
 *   save?: (store: Store) => void,
 *   report?: (stats: Stats) => void,
 * }} options
 * @returns {typeof fetch}
 */
export function createTransport({
  mode,
  scenario = "healthy",
  realFetch,
  load = () =>
    existsSync(fixturesFile)
      ? /** @type {Store} */ (JSON.parse(readFileSync(fixturesFile, "utf8")))
      : { entries: {} },
  save = (store) => {
    mkdirSync(dirname(fixturesFile), { recursive: true });
    writeFileSync(fixturesFile, JSON.stringify(store, null, 1));
  },
  report = (stats) => {
    mkdirSync(dirname(statsFile), { recursive: true });
    writeFileSync(statsFile, JSON.stringify(stats, null, 1));
  },
}) {
  const store = load();
  store.entries ??= {};
  /** @type {Stats} */
  const stats = {
    mode,
    scenario,
    recordedFrom: null,
    recordedTo: null,
    replayed: 0,
    recorded: 0,
    outbound: 0,
    misses: [],
    refused: [],
  };
  const dates = () => {
    const times = Object.values(store.entries)
      .map((entry) => entry.recordedAt)
      .filter(Boolean)
      .sort();
    stats.recordedFrom = times[0] ?? null;
    stats.recordedTo = times.at(-1) ?? null;
  };
  dates();
  report(stats);

  /** @type {typeof fetch} */
  return async function upstreamFetch(input, init) {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (passThroughHost(url.hostname)) return realFetch(input, init);
    const synthetic = scenarioResponse(scenario, url.hostname);
    if (synthetic) return synthetic;
    const key = upstreamKey(request.method, request.url);
    const hit = store.entries[key];
    if (hit) {
      stats.replayed += 1;
      report(stats);
      return new Response(hit.body, {
        status: hit.status,
        headers: hit.contentType ? { "content-type": hit.contentType } : {},
      });
    }
    if (mode !== "record") {
      if (!stats.misses.includes(key)) stats.misses.push(key);
      report(stats);
      return new Response("No recorded response (UX audit replay)", {
        status: 599,
      });
    }
    stats.outbound += 1;
    const response = await realFetch(input, init);
    if (response.status === 429 || response.status >= 500) {
      stats.refused.push(`${response.status} ${key}`);
      report(stats);
      return response;
    }
    const body = await response.clone().text();
    store.entries[key] = {
      status: response.status,
      contentType: response.headers.get("content-type"),
      body,
      recordedAt: new Date().toISOString(),
    };
    stats.recorded += 1;
    dates();
    save(store);
    report(stats);
    return response;
  };
}

const mode = process.env.UX_UPSTREAM ?? "live";
if (mode === "replay" || mode === "record") {
  globalThis.fetch = createTransport({
    mode,
    scenario: process.env.UX_UPSTREAM_SCENARIO ?? "healthy",
    realFetch: globalThis.fetch.bind(globalThis),
  });
  console.info(
    `[ux upstream] ${mode} (${process.env.UX_UPSTREAM_SCENARIO ?? "healthy"})`,
  );
}
