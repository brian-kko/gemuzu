import { z } from "zod/v4";

import type { DealItemSchema, SteamMatch } from "@acme/validators";
import {
  baseTitle,
  isRiotGame,
  isSteamMatchFresh,
  normalizeEditionTitle,
  normalizeSteamPackageTitle,
  parseSteamStoreSearch,
  PRICE_CACHE_TTL_MS,
} from "@acme/validators";

import { fetchJson } from "./steam-discovery";

type Deal = z.infer<typeof DealItemSchema>;
type EnhancedDeal = Deal & { steamMatch?: SteamMatch };
type SteamMapping = { steamAppId: number } & (
  | { matchedBy: "title" }
  | { matchedBy: "edition-package"; packageId: number }
);
interface SteamPackage {
  title: string;
  packageId: number;
  price: number;
}
interface SteamAppPrices {
  checkedAt: number;
  basePrice: number | undefined;
  packages: SteamPackage[];
}

const matchTtlMs = 24 * 60 * 60 * 1000;
const matchesPerRequest = 40;
const titleCache = new Map<
  string,
  { match: SteamMapping | null; expiresAt: number }
>();
const priceCache = new Map<number, SteamAppPrices>();
const pendingPrices = new Map<number, Promise<SteamAppPrices | undefined>>();
const pendingMatches = new Map<
  string,
  Promise<SteamMatch | null | undefined>
>();
let nextSweepAt = 0;

const packageSubSchema = z.object({
  packageid: z.number().int().positive(),
  option_text: z.string(),
  price_in_cents_with_discount: z.number().int().nonnegative(),
});
const appDetailsSchema = z.record(
  z.string(),
  z.object({
    success: z.literal(true),
    data: z.object({
      is_free: z.boolean().optional(),
      price_overview: z
        .object({
          currency: z.string(),
          final: z.number().int().nonnegative().optional(),
        })
        .nullish(),
      package_groups: z
        .array(
          z
            .object({ subs: z.array(z.unknown()).catch([]) })
            .catch({ subs: [] }),
        )
        .default([]),
    }),
  }),
);

async function searchSteam(title: string) {
  const response = await fetchJson(
    `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&cc=US&l=english`,
  );
  if (!response || typeof response !== "object") return;
  const hasItems = "items" in response && Array.isArray(response.items);
  const empty = "total" in response && response.total === 0;
  if (hasItems || empty) {
    return parseSteamStoreSearch(response).filter(
      (app) =>
        !isRiotGame(app.steamAppId) &&
        normalizeEditionTitle(app.title) === title,
    );
  }
}

async function readSteamPrices(steamAppId: number) {
  try {
    // This cache owns the upstream timestamp, including on a shared read.
    const response = await fetch(
      `https://store.steampowered.com/api/appdetails?appids=${steamAppId}&cc=us&l=en`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
        headers: { "User-Agent": "GemuzuApp/1.0" },
      },
    );
    if (!response.ok) return;
    const body: unknown = await response.json();
    const checkedAt = Date.now();
    const parsed = appDetailsSchema.safeParse(body);
    const details = parsed.success ? parsed.data[steamAppId]?.data : undefined;
    if (!details) return;

    const packages: SteamPackage[] = [];
    const overview = details.price_overview;
    if (!overview || overview.currency === "USD") {
      for (const { subs } of details.package_groups) {
        for (const sub of subs) {
          const parsed = packageSubSchema.safeParse(sub);
          if (!parsed.success) continue;
          const { packageid, option_text, price_in_cents_with_discount } =
            parsed.data;
          packages.push({
            title: normalizeSteamPackageTitle(option_text),
            packageId: packageid,
            price: price_in_cents_with_discount / 100,
          });
        }
      }
    }
    const final = overview?.currency === "USD" ? overview.final : undefined;
    const prices: SteamAppPrices = {
      checkedAt,
      basePrice: details.is_free ? 0 : final == null ? undefined : final / 100,
      packages,
    };
    priceCache.set(steamAppId, prices);
    return prices;
  } catch {
    // Keep the previous timestamp and price across upstream failures.
  }
}

function isPriceFresh(prices: SteamAppPrices, now: number) {
  return now - prices.checkedAt < PRICE_CACHE_TTL_MS;
}

function fetchSteamPrices(steamAppId: number) {
  const cached = priceCache.get(steamAppId);
  if (cached && isPriceFresh(cached, Date.now()))
    return Promise.resolve(cached);
  const pending = pendingPrices.get(steamAppId);
  if (pending) return pending;

  const request = readSteamPrices(steamAppId).finally(() => {
    pendingPrices.delete(steamAppId);
  });
  pendingPrices.set(steamAppId, request);
  return request;
}

async function findSteamMatch(
  title: string,
): Promise<SteamMapping | null | undefined> {
  const exactApps = await searchSteam(title);
  const exact = exactApps?.[0];
  if (exact) return { steamAppId: exact.steamAppId, matchedBy: "title" };

  const base = baseTitle(title);
  if (!base || base === title) return exactApps ? null : undefined;
  const baseApps = await searchSteam(base);
  if (!baseApps) return;

  // An outage can leave a candidate unchecked. Cache definitive misses only.
  let complete = exactApps !== undefined;
  for (const { steamAppId } of baseApps.slice(0, 3)) {
    const prices = await fetchSteamPrices(steamAppId);
    const match = prices?.packages.find((sub) => sub.title === title);
    if (match) {
      return {
        steamAppId,
        packageId: match.packageId,
        matchedBy: "edition-package",
      };
    }
    if (!prices) complete = false;
  }
  return complete ? null : undefined;
}

function cachedMapping(title: string, now: number) {
  const entry = titleCache.get(title);
  if (entry && entry.expiresAt > now) return entry.match;
}

function makeSteamMatch(mapping: SteamMapping, prices: SteamAppPrices) {
  const price =
    mapping.matchedBy === "title"
      ? prices.basePrice
      : prices.packages.find((sub) => sub.packageId === mapping.packageId)
          ?.price;
  return price == null
    ? null
    : { ...mapping, price, checkedAt: prices.checkedAt };
}

const waiting: (() => void)[] = [];
let active = 0;

async function matchSteamEdition(title: string) {
  // Share six in-flight slots across requests to limit load on Steam.
  if (active < 6) active++;
  else await new Promise<void>((resolve) => waiting.push(resolve));

  try {
    let mapping = cachedMapping(title, Date.now());
    if (mapping === undefined) {
      mapping = await findSteamMatch(title);
      if (mapping !== undefined) {
        titleCache.set(title, {
          match: mapping,
          expiresAt: Date.now() + matchTtlMs,
        });
      }
    }
    if (!mapping) return mapping;
    const prices = await fetchSteamPrices(mapping.steamAppId);
    if (prices) return makeSteamMatch(mapping, prices);
  } catch {
    // Edition enrichment is optional, including after the request returns.
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

function queueSteamMatch(title: string) {
  const existing = pendingMatches.get(title);
  if (existing) return existing;
  // Bound queued background work even when many requests arrive during an outage.
  if (pendingMatches.size >= 3 * matchesPerRequest) return;

  const pending = matchSteamEdition(title).finally(() => {
    pendingMatches.delete(title);
  });
  pendingMatches.set(title, pending);
  return pending;
}

export async function addSteamEditionMatches(offers: Deal[], budgetMs = 1500) {
  const enriched: EnhancedDeal[] = [...offers];
  const unmatched = offers
    .map((offer, index) => ({ offer, index }))
    .filter(({ offer }) => offer.steamAppId == null)
    .slice(0, matchesPerRequest);
  if (!unmatched.length) return enriched;

  const now = Date.now();
  if (now >= nextSweepAt) {
    for (const [key, entry] of titleCache) {
      if (entry.expiresAt <= now) titleCache.delete(key);
    }
    for (const [key, prices] of priceCache) {
      if (now - prices.checkedAt >= matchTtlMs) priceCache.delete(key);
    }
    nextSweepAt = now + matchTtlMs;
  }

  const deadlineAt = performance.now() + budgetMs;
  let acceptingMatches = true;
  const pending: Promise<void>[] = [];
  for (const { offer, index } of unmatched) {
    const title = normalizeEditionTitle(offer.title);
    if (!title) continue;

    const mapping = cachedMapping(title, now);
    if (mapping === null) continue;
    const prices = mapping ? priceCache.get(mapping.steamAppId) : undefined;
    if (mapping && prices) {
      const lastMatch = makeSteamMatch(mapping, prices);
      if (isPriceFresh(prices, now)) {
        if (lastMatch) enriched[index] = { ...offer, steamMatch: lastMatch };
        continue;
      }
      // Omit expired prices while the client could still count them as savings.
      if (lastMatch && !isSteamMatchFresh(lastMatch, now))
        enriched[index] = { ...offer, steamMatch: lastMatch };
    }

    const lookup = queueSteamMatch(title);
    if (lookup) {
      pending.push(
        lookup.then((steamMatch) => {
          if (
            !acceptingMatches ||
            steamMatch === undefined ||
            performance.now() >= deadlineAt
          )
            return;
          enriched[index] = steamMatch ? { ...offer, steamMatch } : offer;
        }),
      );
    }
  }
  if (!pending.length) return enriched;

  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.all(pending),
      new Promise<void>((resolve) => {
        timeout = setTimeout(
          resolve,
          Math.max(0, deadlineAt - performance.now()),
        );
      }),
    ]);
  } finally {
    acceptingMatches = false;
    clearTimeout(timeout);
  }
  return enriched;
}
