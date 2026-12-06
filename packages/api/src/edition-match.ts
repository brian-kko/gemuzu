import type { z } from "zod/v4";

import type {
  DealItemSchema,
  SteamDealMatch,
  SteamEditionLookup,
  SteamLookupStatus,
  SteamQuote,
} from "@acme/validators";
import {
  baseTitle,
  editionAliasKey,
  isRiotGame,
  normalizeEditionTitle,
  parseSteamStoreSearch,
  storeNames,
} from "@acme/validators";

import {
  fetchDealStoreNames,
  fetchJson,
  fetchSteamAppPrices,
  packageQuote,
  queueSteamBaseQuotes,
} from "./steam-discovery";

type Deal = z.infer<typeof DealItemSchema>;
type EnhancedDeal = Deal & {
  steamLookupStatus?: SteamLookupStatus;
  steamMatch?: SteamDealMatch;
  steamQuote?: SteamQuote;
};
type SteamMapping =
  | Omit<Extract<SteamDealMatch, { matchedBy: "title" }>, "quote">
  | Omit<Extract<SteamDealMatch, { matchedBy: "edition-package" }>, "quote">;

const matchTtlMs = 86_400_000;
const matchesPerRequest = 40;
const titleCache = new Map<
  string,
  { match: SteamMapping | null; expiresAt: number }
>();
const pendingMatches = new Map<
  string,
  Promise<SteamMapping | null | undefined>
>();
let nextSweepAt = 0;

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
  for (const { steamAppId, title: baseTitle } of baseApps.slice(0, 3)) {
    const prices = await fetchSteamAppPrices(steamAppId);
    // Exact title first; else an alias ("Digital Deluxe" = "Deluxe"), but
    // only when exactly one package has it, so two editions aren't confused.
    const aliases = prices.packages?.filter(
      (sub) => editionAliasKey(sub.title) === editionAliasKey(title),
    );
    const match =
      prices.packages?.find((sub) => sub.title === title) ??
      (aliases?.length === 1 ? aliases[0] : undefined);
    if (match) {
      return {
        steamAppId,
        packageId: match.packageId,
        baseTitle,
        matchedBy: "edition-package",
      };
    }
    if (prices.base.status === "unavailable") complete = false;
  }
  return complete ? null : undefined;
}

function cachedMapping(title: string, now: number) {
  const entry = titleCache.get(title);
  if (entry && entry.expiresAt > now) return entry.match;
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
    return mapping;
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

async function enrichSteamTitle(
  title: string,
  publish: (result: SteamEditionLookup) => void,
) {
  const normalized = normalizeEditionTitle(title);
  if (!normalized) {
    publish({ steamLookupStatus: "none" });
    return;
  }
  const cached = cachedMapping(normalized, Date.now());
  const lookup =
    cached === undefined
      ? queueSteamMatch(normalized)
      : Promise.resolve(cached);
  // A full queue means Steam wasn't asked yet; that's not a failed check.
  if (!lookup) {
    publish({ steamLookupStatus: "pending" });
    return;
  }
  const mapping = await lookup;
  if (!mapping) {
    publish({ steamLookupStatus: mapping === null ? "none" : "failed" });
    return;
  }
  publish({ steamLookupStatus: "matched", steamMatch: mapping });
  const quote =
    mapping.matchedBy === "edition-package"
      ? packageQuote(
          await fetchSteamAppPrices(mapping.steamAppId),
          mapping.packageId,
        )
      : await queueSteamBaseQuotes([mapping.steamAppId]).get(
          mapping.steamAppId,
        );
  if (quote)
    publish({
      steamLookupStatus: "matched",
      steamMatch: { ...mapping, quote },
    });
}

async function waitForLookups(pending: Promise<void>[], deadlineAt: number) {
  if (!pending.length) return;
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
    clearTimeout(timeout);
  }
}

/** A title is enough to recover an identification that outlived the search budget. */
export async function lookupSteamEdition(title: string, budgetMs = 1500) {
  let result: SteamEditionLookup = { steamLookupStatus: "pending" };
  const deadlineAt = performance.now() + budgetMs;
  let accepting = true;
  await waitForLookups(
    [
      enrichSteamTitle(title, (next) => {
        if (accepting && performance.now() < deadlineAt) result = next;
      }),
    ],
    deadlineAt,
  );
  accepting = false;
  return result;
}

export async function addSteamEditionMatches(offers: Deal[], budgetMs = 1500) {
  const enriched: EnhancedDeal[] = offers.map((offer) => ({
    ...offer,
    steamLookupStatus:
      offer.steamAppId != null || offer.storeId === "1" ? "matched" : "pending",
  }));
  const now = Date.now();
  if (now >= nextSweepAt) {
    for (const [key, entry] of titleCache) {
      if (entry.expiresAt <= now) titleCache.delete(key);
    }
    nextSweepAt = now + matchTtlMs;
  }

  const deadlineAt = performance.now() + budgetMs;
  let accepting = true;
  const withinBudget = () => accepting && performance.now() < deadlineAt;
  const pending: Promise<void>[] = [];
  let names: Map<string, string> | undefined;
  if (offers.some(({ storeId }) => storeId && !storeNames[storeId])) {
    pending.push(
      fetchDealStoreNames().then((result) => {
        if (withinBudget()) names = result;
      }),
    );
  }

  const quotes = queueSteamBaseQuotes(
    offers.flatMap(({ steamAppId, storeId }) =>
      steamAppId != null && storeId !== "1" ? [steamAppId] : [],
    ),
  );
  let unmatched = 0;
  for (const [index, offer] of offers.entries()) {
    if (offer.storeId === "1") continue;
    if (offer.steamAppId != null) {
      const quote = quotes.get(offer.steamAppId);
      if (quote)
        pending.push(
          quote.then((steamQuote) => {
            if (withinBudget())
              enriched[index] = {
                ...offer,
                steamLookupStatus: "matched",
                steamQuote,
              };
          }),
        );
    } else if (unmatched++ < matchesPerRequest) {
      pending.push(
        enrichSteamTitle(offer.title, (result) => {
          if (withinBudget()) enriched[index] = { ...offer, ...result };
        }),
      );
    }
    // Past this request's lookup cap Steam was never asked: the offer stays
    // "pending" so the client's per-title follow-up checks it.
  }
  await waitForLookups(pending, deadlineAt);
  accepting = false;
  return enriched.map((offer) => {
    const name = offer.storeId ? names?.get(offer.storeId) : undefined;
    return name ? { ...offer, storeName: name } : offer;
  });
}
