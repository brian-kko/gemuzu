import { z } from "zod/v4";

import type {
  GameSearchResult,
  SearchDealsInputSchema,
  SteamQuote,
} from "@acme/validators";
import {
  classifyAndCleanSteamNews,
  cleanSteamText,
  DealItemSchema,
  digestNews,
  isPromotionalNews,
  isRiotGame,
  normalizeSteamPackageTitle,
  parsePatchNotes,
  parseSteamStoreSearch,
  PRICE_CACHE_TTL_MS,
  searchRiotGames,
  storeNames,
  stripNewsIntro,
  summarizePatch,
} from "@acme/validators";

import { catalogVerifiedAt, curatedGames } from "./curated-games";
import { recordPriceSnapshots } from "./price-history";
import { fetchRiotFeed, riotMetadata } from "./riot-discovery";
import {
  admitCheapShark,
  isCheapShark,
  settleCheapShark,
  upstreamUserAgent,
} from "./upstream-breaker";

interface JsonRead {
  value: unknown;
  checkedAt: number;
}
const jsonCache = new Map<string, JsonRead & { expiresAt: number }>();
const pendingJson = new Map<string, Promise<JsonRead | null>>();

// All upstream I/O, including reading JSON, has a deadline and fails closed into
// the next provider. Provider outages must never become failed public tRPC calls.
export async function fetchJson(
  url: string,
  // Background batches give up sooner, so one slow upstream can't stack
  // seconds onto every row; a search the user is waiting on gets longer.
  timeoutMs = 4000,
): Promise<unknown> {
  return (await readJson(url, timeoutMs))?.value ?? null;
}

/**
 * Price reads are reused only while they have this much life left, so a
 * client that re-checks shortly before expiry gets a new upstream read
 * instead of the same aging one.
 */
export const PRICE_REUSE_MS = PRICE_CACHE_TTL_MS - 90_000;

async function readJson(
  url: string,
  timeoutMs = 4000,
  ttlMs = PRICE_CACHE_TTL_MS,
  maxReuseMs = ttlMs,
) {
  const cached = jsonCache.get(url);
  const now = Date.now();
  if (cached && cached.expiresAt > now && now - cached.checkedAt < maxReuseMs)
    return cached;
  jsonCache.delete(url);
  // Share the first request too, before a response is available to cache.
  const pending = pendingJson.get(url);
  if (pending) return pending;

  // While CheapShark is rate limiting us, don't ask again: callers fall back
  // to Steam. After the cool-down, one request probes (upstream-breaker.ts).
  const admitted = isCheapShark(url) ? admitCheapShark() : undefined;
  if (admitted === false) return null;

  const request = (async () => {
    const controller = new AbortController();
    // A cold first connection (DNS + TLS) can take over 3s on some hosts,
    // e.g. WSL; later requests reuse it and take ~150ms.
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let status = 0;
    let retryAfter: string | null = null;
    try {
      const response = await fetch(url, {
        cache: "no-store",
        signal: controller.signal,
        headers: { "User-Agent": upstreamUserAgent() },
      });
      status = response.status;
      retryAfter = response.headers.get("Retry-After");
      if (!response.ok) return null;
      const value: unknown = await response.json();
      const checkedAt = Date.now();
      const read = { expiresAt: checkedAt + ttlMs, checkedAt, value };
      if (ttlMs > 0) jsonCache.set(url, read);
      return read;
    } catch {
      // Do not cache failures, so the next call can recover immediately
      // (rate limits are the exception: see the breaker above).
      if (status >= 200 && status < 300) status = 0;
      return null;
    } finally {
      clearTimeout(timeout);
      if (admitted) settleCheapShark(admitted, status, retryAfter);
    }
  })();
  pendingJson.set(url, request);
  try {
    return await request;
  } finally {
    pendingJson.delete(url);
  }
}

const newsItemSchema = z.object({
  gid: z.string(),
  title: z.string(),
  contents: z.string(),
  url: z.string(),
  date: z.number(),
  tags: z.array(z.string()).optional(),
  feedlabel: z.string().optional(),
  feedname: z.string().optional(),
  feed_type: z.number().optional(),
});
const newsSchema = z.object({
  appnews: z.object({ newsitems: z.array(z.unknown()).default([]) }),
});

/**
 * One Steam news post with its full BBCode body, for the patch-notes reader.
 * Uses the same cached feed request as `fetchSteamFeed`.
 */
export async function fetchSteamPost(steamAppId: number, gid: string) {
  // Riot notes open on Riot's site; there is no Steam post to read.
  if (isRiotGame(steamAppId)) return { available: true as const, post: null };
  const data = newsSchema.safeParse(
    await fetchJson(
      `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${steamAppId}&count=30&maxlength=0&format=json&l=english`,
    ),
  );
  if (!data.success) return { available: false as const, post: null };
  const match = data.data.appnews.newsitems
    .map((item) => newsItemSchema.safeParse(item))
    .find((item) => item.success && item.data.gid === gid);
  return {
    available: true as const,
    post: match?.success ? match.data : null,
  };
}

/** One news post from Steam or Riot, as pages consume it. */
export interface FeedItem {
  id: string;
  steamAppId: number;
  title: string;
  official: boolean;
  url: string;
  publishedAt: Date;
  category: "patch_note" | "event" | "general";
  cleanSummary: string;
  digest: { topics: string[]; line: string | null };
  patchCounts: ReturnType<typeof summarizePatch>["counts"] | null;
  /** Where the post lives; Riot posts open on Riot's site. */
  source: "steam" | "riot";
}

export async function fetchSteamFeed(steamAppId: number): Promise<{
  available: boolean;
  patchNotes: FeedItem[];
  events: FeedItem[];
}> {
  // Riot's games aren't on Steam; their news comes from Riot's own site.
  if (isRiotGame(steamAppId)) return fetchRiotFeed(steamAppId);
  const data = newsSchema.safeParse(
    await fetchJson(
      `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${steamAppId}&count=30&maxlength=0&format=json&l=english`,
    ),
  );
  // Distinguishes "Steam couldn't be reached" from "no recent posts".
  const available = data.success;
  const english = (data.success ? data.data.appnews.newsitems : [])
    .flatMap((item) => {
      const parsed = newsItemSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    })
    .filter((item) => !isPromotionalNews(item))
    .filter(
      (item) =>
        !/[\u0400-\u04FF]/.test(
          item.title +
            item.contents +
            cleanSteamText(item.title + " " + item.contents),
        ),
    )
    .sort((a, b) => b.date - a.date);
  const isOfficial = (item: z.infer<typeof newsItemSchema>) =>
    item.feedname === "steam_community_announcements" || item.feed_type === 1;
  const official = english.filter(isOfficial);
  // Only supplement a sparse official feed, and keep official posts first.
  const selected =
    official.length >= 4
      ? official
      : [
          ...official,
          ...english
            .filter((item) => !isOfficial(item))
            .slice(0, 4 - official.length),
        ];
  const items = selected.map((item) => {
    const news = classifyAndCleanSteamNews(item);
    const patch =
      news.category === "patch_note"
        ? parsePatchNotes(item.contents, item.title)
        : undefined;
    return {
      id: item.gid,
      steamAppId,
      title: cleanSteamText(item.title),
      official: isOfficial(item),
      url: item.url,
      publishedAt: new Date(item.date * 1000),
      ...news,
      cleanSummary: stripNewsIntro(news.cleanSummary),
      // Only the digest and counts travel to the client, not the full notes.
      digest: digestNews(cleanSteamText(item.contents), item.title, patch),
      patchCounts: patch ? summarizePatch(patch).counts : null,
      source: "steam" as const,
    };
  });
  return {
    available,
    patchNotes: items.filter((item) => item.category === "patch_note"),
    events: items.filter((item) => item.category !== "patch_note"),
  };
}

// Empty strings and null are missing prices, never a free offer.
const providerPrice = z
  .union([z.string().trim().min(1), z.number()])
  .pipe(z.coerce.number<string | number>().nonnegative());
const providerAppId = z.union([z.string(), z.number()]).nullish();
const dealSchema = z.object({
  dealID: z.string(),
  title: z.string(),
  salePrice: z.unknown().optional(),
  normalPrice: z.unknown().optional(),
  savings: z.unknown().optional(),
  steamAppID: providerAppId,
  thumb: z.string().default(""),
  storeID: z.string().optional(),
});
const savings = (price: number, normal: number) =>
  normal > 0 ? Math.max(0, (1 - price / normal) * 100) : 0;
const storeUrl = (id: number) => `https://store.steampowered.com/app/${id}/`;
const storeListItem = z.object({
  storeID: z.string(),
  storeName: z.string().trim().min(1),
});

export async function fetchDealStoreNames() {
  const read = await readJson(
    "https://www.cheapshark.com/api/1.0/stores",
    1200,
    86_400_000,
  );
  const names = new Map<string, string>();
  if (Array.isArray(read?.value)) {
    for (const store of read.value) {
      const parsed = storeListItem.safeParse(store);
      if (parsed.success) names.set(parsed.data.storeID, parsed.data.storeName);
    }
  }
  return names;
}
const dealUrl = (id: string) => {
  // CheapShark sometimes supplies an already percent-encoded ID.
  try {
    return `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(decodeURIComponent(id))}`;
  } catch {
    return `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(id)}`;
  }
};

const steamGameSchema = z.object({
  name: z.string(),
  is_free: z.boolean().optional(),
  short_description: z.string().optional(),
  header_image: z.string().optional(),
  developers: z.array(z.string()).optional(),
  genres: z.array(z.object({ description: z.string() })).optional(),
  price_overview: z
    .object({
      currency: z.literal("USD"),
      initial: z.coerce.number().nonnegative(),
      final: z.coerce.number().nonnegative(),
    })
    .nullish()
    .catch(undefined),
});
type SteamGame = z.infer<typeof steamGameSchema> & { checkedAt?: number };

export async function fetchGameMetadata(
  steamAppId: number,
): Promise<SteamGame | null> {
  if (isRiotGame(steamAppId)) return riotMetadata(steamAppId);
  return (await readGameMetadata(steamAppId)).game;
}

async function readGameMetadata(steamAppId: number) {
  const read = await readJson(
    `https://store.steampowered.com/api/appdetails?appids=${steamAppId}&cc=us&l=en&filters=price_overview,basic`,
    4000,
    PRICE_CACHE_TTL_MS,
    PRICE_REUSE_MS,
  );
  const response = z
    .record(
      z.string(),
      z.object({
        success: z.boolean(),
        data: z.unknown().optional(),
      }),
    )
    .safeParse(read?.value);
  const game = response.success ? response.data[String(steamAppId)] : null;
  const parsed = steamGameSchema.safeParse(game?.success ? game.data : null);
  if (parsed.success)
    return {
      game: { ...parsed.data, checkedAt: read?.checkedAt },
      checkedAt: read?.checkedAt,
    };
  const cached = curatedGames.find((item) => item.steamAppId === steamAppId);
  return {
    game: cached ? { name: cached.title, header_image: cached.thumb } : null,
  };
}

export function steamPrice(game: SteamGame | null) {
  if (game?.is_free) return { current: 0, normal: 0 };
  return game?.price_overview
    ? {
        current: game.price_overview.final / 100,
        normal: game.price_overview.initial / 100,
      }
    : null;
}

export async function fetchDeals(
  query?: string,
  options?: z.infer<typeof SearchDealsInputSchema>,
) {
  return (await fetchDealsWithStatus(query, options)).offers;
}

const steamDealIdentity = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1),
  header_image: z.string().optional(),
  large_capsule_image: z.string().optional(),
  tiny_image: z.string().optional(),
});
const steamPriceCents = z.number().int().nonnegative();
const steamSpecialSchema = steamDealIdentity.extend({
  discounted: z.boolean(),
  discount_percent: z.number().nonnegative(),
  original_price: steamPriceCents,
  final_price: steamPriceCents,
});
const steamSearchOfferSchema = steamDealIdentity.extend({
  price: z.object({
    currency: z.literal("USD").optional(),
    initial: steamPriceCents,
    final: steamPriceCents,
  }),
});
const steamOfferList = z.object({ items: z.array(z.unknown()) });
const steamSpecialsList = z.object({ specials: steamOfferList });

async function fetchSteamDeals(
  title: string,
  options: z.infer<typeof SearchDealsInputSchema>,
  pageSize: number,
) {
  const url = title
    ? `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&l=english&cc=US`
    : "https://store.steampowered.com/api/featuredcategories?cc=us&l=en";
  const read = await readJson(url, 4000, PRICE_CACHE_TTL_MS, PRICE_REUSE_MS);
  if (!read) return null;
  const response = title
    ? steamOfferList.safeParse(read.value)
    : steamSpecialsList.safeParse(read.value);
  if (!response.success) {
    if (jsonCache.get(url) === read) jsonCache.delete(url);
    return null;
  }
  const rows =
    "specials" in response.data
      ? response.data.specials.items
      : response.data.items;
  // Check coverage even when the selected store or page excludes Steam.
  if (
    (options?.page ?? 0) > 0 ||
    (options?.storeIds?.length && !options.storeIds.includes("1"))
  )
    return [];

  const offers = rows.flatMap((row) => {
    const item = title
      ? steamSearchOfferSchema.safeParse(row)
      : steamSpecialSchema.safeParse(row);
    if (!item.success) return [];
    const game = item.data;
    const current = "price" in game ? game.price.final : game.final_price;
    const normal = "price" in game ? game.price.initial : game.original_price;
    if (
      (options?.maxPrice !== undefined &&
        current > Math.round(options.maxPrice * 100)) ||
      (options?.onSale &&
        (current >= normal || ("discounted" in game && !game.discounted)))
    )
      return [];
    return [
      DealItemSchema.parse({
        id: `steam-${game.id}`,
        title: game.name,
        cheapestPrice: current / 100,
        normalPrice: normal / 100,
        savingsPercent:
          "discount_percent" in game
            ? game.discount_percent
            : savings(current, normal),
        steamAppId: game.id,
        thumb:
          [game.header_image, game.large_capsule_image, game.tiny_image].find(
            Boolean,
          ) ?? storeHeader(game.id),
        source: "steam",
        storeId: "1",
        storeName: "Steam",
        steamRedeemable: true,
        url: storeUrl(game.id),
        checkedAt: read.checkedAt,
      }),
    ];
  });
  // Steam's featured order isn't a "best deals" order: deepest discount first.
  return offers
    .sort(dealFallbackSort(options?.sort, "discount"))
    .slice(0, pageSize);
}

function dealFallbackSort(
  sort: NonNullable<z.infer<typeof SearchDealsInputSchema>>["sort"],
  bestDeals?: "discount",
) {
  type Offer = z.infer<typeof DealItemSchema>;
  if (sort === "price")
    return (a: Offer, b: Offer) => a.cheapestPrice - b.cheapestPrice;
  if (sort === "savings" || (bestDeals && (sort ?? "deals") === "deals"))
    return (a: Offer, b: Offer) => b.savingsPercent - a.savingsPercent;
  if (sort === "title")
    return (a: Offer, b: Offer) => a.title.localeCompare(b.title);
  return () => 0;
}

export async function fetchDealsWithStatus(
  query?: string,
  options?: z.infer<typeof SearchDealsInputSchema>,
) {
  const title = query?.trim() ?? "";
  const configured = Object.keys(options ?? {}).some((key) => key !== "query");
  let url = title
    ? `https://www.cheapshark.com/api/1.0/deals?title=${encodeURIComponent(title)}&pageSize=12`
    : "https://www.cheapshark.com/api/1.0/deals?storeID=1&upperPrice=50&pageSize=12";
  if (configured) {
    const params = new URLSearchParams({
      pageSize: String(options?.pageSize ?? 60),
      pageNumber: String(options?.page ?? 0),
    });
    if (title) params.set("title", title);
    if (options?.storeIds?.length)
      params.set("storeID", [...options.storeIds].sort().join(","));
    if (options?.maxPrice !== undefined)
      params.set("upperPrice", String(options.maxPrice));
    if (options?.steamOnly) params.set("steamworks", "1");
    if (options?.onSale) params.set("onSale", "1");
    const sorts = {
      deals: "DealRating",
      price: "Price",
      savings: "Savings",
      title: "Title",
      recent: "Recent",
    };
    params.set("sortBy", sorts[options?.sort ?? "deals"]);
    // CheapShark's native Savings/Recent order is already highest/newest first.
    // desc=1 reverses that order, rather than universally meaning descending.
    url = `https://www.cheapshark.com/api/1.0/deals?${params.toString()}`;
  }
  // Reuse a listing only while it has life left, so the client's 30 s early
  // re-check gets a newer read rather than the same aging one.
  const read = await readJson(url, 4000, PRICE_CACHE_TTL_MS, PRICE_REUSE_MS);
  const response = read?.value;
  if (Array.isArray(response)) {
    const rows: unknown[] = response;
    const deals = await Promise.all(
      rows.map(async (row) => {
        const parsed = dealSchema.safeParse(row);
        if (!parsed.success) return null;
        const deal = parsed.data;
        const id = Number(deal.steamAppID);
        const steamAppId = Number.isInteger(id) && id > 0 ? id : null;
        const price = providerPrice.safeParse(deal.salePrice);
        const retail = providerPrice.safeParse(deal.normalPrice);
        const discount = providerPrice.safeParse(deal.savings);
        const fallback =
          !price.success && steamAppId
            ? await readGameMetadata(steamAppId)
            : null;
        const fallbackPrice = steamPrice(fallback?.game ?? null);
        if (
          fallbackPrice &&
          ((options?.storeIds?.length && !options.storeIds.includes("1")) ||
            (options?.maxPrice !== undefined &&
              fallbackPrice.current > options.maxPrice) ||
            (options?.onSale && fallbackPrice.current >= fallbackPrice.normal))
        )
          return null;
        const cheapestPrice = price.success
          ? price.data
          : fallbackPrice?.current;
        if (cheapestPrice == null) return null;
        const normalPrice = retail.success
          ? retail.data
          : (fallbackPrice?.normal ?? cheapestPrice);
        const item = DealItemSchema.safeParse({
          id: deal.dealID,
          title: deal.title,
          cheapestPrice,
          normalPrice,
          savingsPercent:
            price.success && discount.success
              ? discount.data
              : savings(cheapestPrice, normalPrice),
          steamAppId,
          thumb: deal.thumb,
          source: fallbackPrice ? "steam" : "cheapshark",
          storeId: fallbackPrice ? "1" : deal.storeID,
          checkedAt: fallbackPrice ? fallback?.checkedAt : read?.checkedAt,
          url:
            fallbackPrice && steamAppId
              ? storeUrl(steamAppId)
              : dealUrl(deal.dealID),
          steamRedeemable:
            Boolean(fallbackPrice) ||
            deal.storeID === "1" ||
            Boolean(options?.steamOnly),
        });
        return item.success ? item.data : null;
      }),
    );
    return {
      offers: deals.filter((item) => item !== null),
      coverage: "stores" as const,
      live: true,
    };
  }
  // A provider can return an error object with a 200. Let retries reach it.
  if (read && jsonCache.get(url) === read) jsonCache.delete(url);
  const steam = await fetchSteamDeals(
    title,
    options,
    options?.pageSize ?? (configured ? 60 : 12),
  );
  if (steam) return { offers: steam, coverage: "steam" as const, live: true };

  // Preserve search semantics during an outage; do not show unrelated titles.
  const catalog = curatedGames.filter((item) =>
    item.title.toLowerCase().includes(title.toLowerCase()),
  );
  if ((options?.page ?? 0) > 0)
    return { offers: [], coverage: "saved" as const, live: false };
  const fallbackDeals = catalog
    .filter(
      (item) =>
        (!options?.storeIds?.length ||
          options.storeIds.some((id) => id === item.storeID)) &&
        (options?.maxPrice === undefined ||
          item.salePrice <= options.maxPrice) &&
        (!options?.steamOnly || item.storeID === "1") &&
        (!options?.onSale || item.salePrice < item.normalPrice),
    )
    .map((item) =>
      DealItemSchema.parse({
        id: `catalog-${item.steamAppId}`,
        title: item.title,
        cheapestPrice: item.salePrice,
        normalPrice: item.normalPrice,
        savingsPercent: savings(item.salePrice, item.normalPrice),
        steamAppId: item.steamAppId,
        thumb: item.thumb,
        source: "catalog",
        storeId: item.storeID,
        storeName: storeNames[item.storeID],
        url: dealUrl(item.dealID),
        steamRedeemable: item.storeID === "1",
      }),
    );
  return {
    coverage: "saved" as const,
    live: false,
    offers: fallbackDeals.sort(dealFallbackSort(options?.sort, "discount")),
  };
}

const steamQuoteEntry = z.object({
  success: z.literal(true),
  data: z.union([
    z.object({
      is_free: z.boolean().optional(),
      price_overview: z
        .object({
          currency: z.literal("USD").optional(),
          final: z.number().int().nonnegative().optional(),
        })
        .nullish(),
      package_groups: z
        .array(
          z
            .object({ subs: z.array(z.unknown()).catch([]) })
            .catch({ subs: [] }),
        )
        .catch([]),
    }),
    z.tuple([]),
  ]),
});
const steamPackage = z.object({
  packageid: z.number().int().positive(),
  option_text: z.string(),
  price_in_cents_with_discount: z.number().int().nonnegative(),
});

interface SteamAppPrices {
  base: SteamQuote;
  packages?: { title: string; packageId: number; price: number }[];
}

const priceCache = new Map<number, SteamAppPrices>();
const pendingAppPrices = new Map<number, Promise<SteamAppPrices>>();
const pendingBasePrices = new Map<number, Promise<SteamQuote>>();
let nextPriceSweepAt = 0;

function cachedPrices(appId: number) {
  const now = Date.now();
  if (now >= nextPriceSweepAt) {
    for (const [id, prices] of priceCache) {
      if (now - prices.base.checkedAt >= PRICE_CACHE_TTL_MS)
        priceCache.delete(id);
    }
    nextPriceSweepAt = now + PRICE_CACHE_TTL_MS;
  }
  const prices = priceCache.get(appId);
  // Reuse only while the quote has life left, so a client re-checking shortly
  // before expiry gets a new read (as with PRICE_REUSE_MS for CheapShark).
  if (prices && now - prices.base.checkedAt < PRICE_REUSE_MS) return prices;
}

function cachePrices(appId: number, prices: SteamAppPrices) {
  if (prices.base.status === "unavailable") return;
  const previous = cachedPrices(appId);
  if (
    !previous ||
    (prices.packages && prices.base.checkedAt >= previous.base.checkedAt)
  )
    priceCache.set(appId, prices);
}

function unavailable(checkedAt = Date.now()): SteamAppPrices {
  return { base: { status: "unavailable", checkedAt } };
}

async function readSteamApps(ids: number[], includePackages: boolean) {
  const params = includePackages ? "l=en" : "filters=price_overview";
  const read = await readJson(
    `https://store.steampowered.com/api/appdetails?appids=${ids.join(",")}&cc=us&${params}`,
    4000,
    0,
  );
  const body = z.record(z.string(), z.unknown()).safeParse(read?.value);
  const checkedAt = read?.checkedAt ?? Date.now();
  return new Map(
    ids.map((id): [number, SteamAppPrices] => {
      const raw = body.success ? body.data[id] : undefined;
      // Steam answered but has no store page for this app (delisted or not
      // sold in the region): that's "not sold", not a failure to retry.
      if (
        raw &&
        typeof raw === "object" &&
        "success" in raw &&
        raw.success === false
      )
        return [id, { base: { status: "no-price", checkedAt } }];
      const entry = steamQuoteEntry.safeParse(raw);
      if (!entry.success) return [id, unavailable(checkedAt)];
      const data = Array.isArray(entry.data.data) ? undefined : entry.data.data;
      const final = data?.is_free ? 0 : data?.price_overview?.final;
      const base: SteamQuote =
        final == null
          ? { status: "no-price", checkedAt }
          : { status: "ok", price: final / 100, checkedAt };
      const packages = includePackages
        ? (data?.package_groups.flatMap(({ subs }) =>
            subs.flatMap((sub) => {
              const parsed = steamPackage.safeParse(sub);
              if (!parsed.success) return [];
              const { packageid, option_text, price_in_cents_with_discount } =
                parsed.data;
              return [
                {
                  title: normalizeSteamPackageTitle(option_text),
                  packageId: packageid,
                  price: price_in_cents_with_discount / 100,
                },
              ];
            }),
          ) ?? [])
        : undefined;
      return [id, { base, packages }];
    }),
  );
}

const waitingForAppPrices: (() => void)[] = [];
let activeAppPrices = 0;

export function fetchSteamAppPrices(appId: number) {
  const cached = cachedPrices(appId);
  if (cached?.packages) return Promise.resolve(cached);
  const pending = pendingAppPrices.get(appId);
  if (pending) return pending;
  if (pendingAppPrices.size >= 120) return Promise.resolve(unavailable());

  const request = (async () => {
    // Package lookups and free-game checks share the same upstream slots.
    if (activeAppPrices < 6) activeAppPrices++;
    else
      await new Promise<void>((resolve) => waitingForAppPrices.push(resolve));
    try {
      const prices =
        (await readSteamApps([appId], true)).get(appId) ?? unavailable();
      cachePrices(appId, prices);
      return prices;
    } finally {
      pendingAppPrices.delete(appId);
      const next = waitingForAppPrices.shift();
      if (next) next();
      else activeAppPrices--;
    }
  })();
  pendingAppPrices.set(appId, request);
  return request;
}

export function packageQuote(
  prices: SteamAppPrices,
  packageId: number,
): SteamQuote {
  const { base } = prices;
  if (base.status === "unavailable") return base;
  const price = prices.packages?.find(
    (entry) => entry.packageId === packageId,
  )?.price;
  return price == null
    ? { status: "no-price", checkedAt: base.checkedAt }
    : { status: "ok", price, checkedAt: base.checkedAt };
}

/** Batch base-game quotes while sharing the per-app cache with edition checks. */
export function queueSteamBaseQuotes(steamAppIds: number[]) {
  const quotes = new Map<number, Promise<SteamQuote>>();
  const missing: number[] = [];
  for (const id of new Set(steamAppIds)) {
    if (isRiotGame(id)) continue;
    const cached = cachedPrices(id);
    const appRequest = pendingAppPrices.get(id);
    const request =
      appRequest?.then(({ base }) => base) ?? pendingBasePrices.get(id);
    if (cached) quotes.set(id, Promise.resolve(cached.base));
    else if (request) quotes.set(id, request);
    else missing.push(id);
  }
  if (missing.length) {
    const batch = readSteamApps(missing, false);
    for (const id of missing) {
      const request = batch
        .then(async (results) => {
          const result = results.get(id) ?? unavailable();
          // The filtered endpoint omits is_free when it has no price overview.
          if (result.base.status === "no-price")
            return (await fetchSteamAppPrices(id)).base;
          cachePrices(id, result);
          return result.base;
        })
        .finally(() => pendingBasePrices.delete(id));
      pendingBasePrices.set(id, request);
      quotes.set(id, request);
    }
  }
  return quotes;
}

export async function fetchSteamPrices(
  steamAppIds: number[],
  packageId?: number,
) {
  const quotes =
    packageId == null
      ? queueSteamBaseQuotes(steamAppIds)
      : steamAppIds
          .filter((id) => !isRiotGame(id))
          .map(
            (id) =>
              [
                id,
                fetchSteamAppPrices(id).then((prices) =>
                  packageQuote(prices, packageId),
                ),
              ] as const,
          );
  return Object.fromEntries(
    await Promise.all(
      [...quotes].map(async ([id, quote]) => [id, await quote] as const),
    ),
  );
}

const priceDealSchema = z.object({
  storeID: z.string(),
  dealID: z.string(),
  price: providerPrice,
  retailPrice: providerPrice,
  savings: providerPrice,
});
const gamePricesSchema = z.object({
  info: z.object({
    title: z.string(),
    steamAppID: providerAppId,
    thumb: z.string().optional(),
  }),
  cheapestPriceEver: z
    .object({
      price: providerPrice,
      date: z
        .number()
        .int()
        .positive()
        .max(253_402_300_799) // Last second with a four-digit ISO year.
        .transform((seconds) => new Date(seconds * 1000).toISOString())
        .optional()
        .catch(undefined),
    })
    .nullish()
    .catch(undefined),
  deals: z.array(z.unknown()).default([]),
});

async function fetchPriceFallback(
  steamAppId: number,
  metadata?: Promise<SteamGame | null>,
) {
  const game = await (metadata ?? fetchGameMetadata(steamAppId));
  const live = game?.checkedAt == null ? null : steamPrice(game);
  const cached = curatedGames.find((item) => item.steamAppId === steamAppId);
  if (!live && !cached) return null;
  const currentPrice = live?.current ?? cached?.salePrice;
  const retailPrice = live?.normal ?? cached?.normalPrice;
  const title = game?.name ?? cached?.title;
  if (currentPrice == null || retailPrice == null || !title) return null;
  const checkedAt =
    live && game?.checkedAt != null
      ? new Date(game.checkedAt).toISOString()
      : catalogVerifiedAt;
  return {
    title,
    currentPrice,
    steamPrice: live?.current ?? null,
    // Steam has no historical API. Preserve that distinction for non-catalog
    // games. The catalog low keeps its own value: it's dated (saved Oct 29),
    // so a lower price seen today must not inherit that date.
    historicalLow: cached ? cached.historicalLow : null,
    historicalLowSource: cached ? ("catalog" as const) : null,
    historicalLowAsOf: cached ? catalogVerifiedAt : null,
    historicalLowDate: null,
    source: live ? ("steam" as const) : ("catalog" as const),
    verifiedAt: checkedAt,
    offersCheckedAt: checkedAt,
    steamCheckedAt: live ? checkedAt : null,
    deals: [
      {
        storeID: live ? "1" : (cached?.storeID ?? "1"),
        dealID: live ? `steam-${steamAppId}` : (cached?.dealID ?? ""),
        price: currentPrice,
        retailPrice,
        savings: savings(currentPrice, retailPrice),
        url: live ? storeUrl(steamAppId) : dealUrl(cached?.dealID ?? ""),
      },
    ],
  };
}

const hour = 60 * 60 * 1000;
/** Steam AppID → CheapShark gameID (null: CheapShark has no such game). */
const cheapSharkIds = new Map<
  number,
  { gameID: string | null; expiresAt: number }
>();
const identityMatchesSchema = z.array(z.object({ gameID: z.string() }));
/** Cold identity lookups in flight at once; the rest wait their turn. */
const MAX_IDENTITY_LOOKUPS = 4;
let identityLookups = 0;
const identityQueue: (() => void)[] = [];

async function withIdentitySlot<T>(task: () => Promise<T>) {
  if (identityLookups >= MAX_IDENTITY_LOOKUPS)
    await new Promise<void>((resolve) => identityQueue.push(resolve));
  identityLookups += 1;
  try {
    return await task();
  } finally {
    identityLookups -= 1;
    identityQueue.shift()?.();
  }
}

/**
 * The CheapShark game for a Steam app. A match is kept for a day and "no
 * such game" for an hour; a failed lookup (network, status, rate limit,
 * invalid JSON) isn't remembered, so it doesn't read as "no match".
 */
async function cheapSharkGameId(steamAppId: number) {
  const known = cheapSharkIds.get(steamAppId);
  if (known && known.expiresAt > Date.now()) return known.gameID;
  return withIdentitySlot(async () => {
    const again = cheapSharkIds.get(steamAppId);
    if (again && again.expiresAt > Date.now()) return again.gameID;
    const read = await readJson(
      `https://www.cheapshark.com/api/1.0/games?steamAppID=${steamAppId}`,
      4000,
      0,
    );
    const matches = identityMatchesSchema.safeParse(read?.value);
    if (!read || !matches.success) return null;
    const gameID = matches.data[0]?.gameID ?? null;
    cheapSharkIds.set(steamAppId, {
      gameID,
      expiresAt: read.checkedAt + (gameID ? 24 * hour : hour),
    });
    return gameID;
  });
}

const gameUrl = (gameID: string) =>
  `https://www.cheapshark.com/api/1.0/games?id=${encodeURIComponent(gameID)}`;
/** CheapShark's multiple-game lookup takes at most 25 ids. */
const MAX_BATCH_IDS = 25;
const batchWaiters = new Map<string, ((read: JsonRead | null) => void)[]>();
let batchScheduled = false;

/**
 * One game's prices. Misses requested in the same event-loop turn go out
 * together as `games?ids=…` (up to 25), and each member is cached under its
 * own `games?id=` key with the batch's read time, so reuse and freshness work
 * exactly as for a single lookup.
 */
function readGamePrices(gameID: string): Promise<JsonRead | null> {
  const url = gameUrl(gameID);
  const cached = jsonCache.get(url);
  const now = Date.now();
  if (
    cached &&
    cached.expiresAt > now &&
    now - cached.checkedAt < PRICE_REUSE_MS
  )
    return Promise.resolve(cached);
  return new Promise((resolve) => {
    const waiting = batchWaiters.get(gameID);
    if (waiting) waiting.push(resolve);
    else batchWaiters.set(gameID, [resolve]);
    if (batchScheduled) return;
    batchScheduled = true;
    // setImmediate, not setTimeout: it isn't faked by tests' timers and it
    // still collects every lookup started in this turn.
    setImmediate(() => {
      batchScheduled = false;
      const pending = [...batchWaiters];
      batchWaiters.clear();
      for (let index = 0; index < pending.length; index += MAX_BATCH_IDS)
        void flushGamePrices(pending.slice(index, index + MAX_BATCH_IDS));
    });
  });
}

async function flushGamePrices(
  batch: [string, ((read: JsonRead | null) => void)[]][],
) {
  const settle = (gameID: string, read: JsonRead | null) => {
    for (const resolve of batch.find(([id]) => id === gameID)?.[1] ?? [])
      resolve(read);
  };
  const [first] = batch;
  if (batch.length === 1 && first) {
    settle(
      first[0],
      await readJson(
        gameUrl(first[0]),
        4000,
        PRICE_CACHE_TTL_MS,
        PRICE_REUSE_MS,
      ),
    );
    return;
  }
  const ids = batch.map(([gameID]) => gameID);
  const read = await readJson(
    `https://www.cheapshark.com/api/1.0/games?ids=${ids.map(encodeURIComponent).join(",")}`,
    4000,
    0,
  );
  const members =
    read?.value && typeof read.value === "object"
      ? (read.value as Record<string, unknown>)
      : undefined;
  for (const gameID of ids) {
    const value = members?.[gameID];
    if (!read || value == null) {
      settle(gameID, null);
      continue;
    }
    const member = {
      value,
      checkedAt: read.checkedAt,
      expiresAt: read.checkedAt + PRICE_CACHE_TTL_MS,
    };
    jsonCache.set(gameUrl(gameID), member);
    settle(gameID, member);
  }
}

async function fetchCheapSharkPriceData(steamAppId: number) {
  const gameID = await cheapSharkGameId(steamAppId);
  const read = gameID ? await readGamePrices(gameID) : null;
  const parsed = gamePricesSchema.safeParse(read?.value);
  return parsed.success && read
    ? { ...parsed.data, checkedAt: read.checkedAt }
    : null;
}

export async function fetchCheapSharkAllTimeLow(steamAppId: number) {
  const data = await fetchCheapSharkPriceData(steamAppId);
  const low = data?.cheapestPriceEver;
  return data && low?.date
    ? {
        price: low.price,
        date: low.date,
        source: "cheapshark" as const,
        // A reused read can be minutes old: the claim ages from here.
        checkedAt: new Date(data.checkedAt).toISOString(),
      }
    : null;
}

export async function fetchGamePrices(
  steamAppId: number,
  metadata?: Promise<SteamGame | null>,
) {
  // Free in the Riot Client and sold by no PC store: nothing to compare.
  if (isRiotGame(steamAppId)) return null;
  const data = await fetchCheapSharkPriceData(steamAppId);
  if (data) {
    const deals = data.deals
      .flatMap((row) => {
        const deal = priceDealSchema.safeParse(row);
        return deal.success
          ? [{ ...deal.data, url: dealUrl(deal.data.dealID) }]
          : [];
      })
      .sort((a, b) => a.price - b.price);
    const currentPrice = deals[0]?.price;
    if (currentPrice != null) {
      // Steam is the baseline users compare against. When CheapShark has no
      // Steam offer, fetch Steam's own price and compete it with the others.
      const steamDeal = deals.find((deal) => deal.storeID === "1");
      const steamGame = steamDeal
        ? null
        : await (metadata ?? fetchGameMetadata(steamAppId));
      const steamLive =
        steamGame?.checkedAt == null ? null : steamPrice(steamGame);
      if (steamLive) {
        deals.push({
          storeID: "1",
          dealID: `steam-${steamAppId}`,
          price: steamLive.current,
          retailPrice: steamLive.normal,
          savings: savings(steamLive.current, steamLive.normal),
          url: storeUrl(steamAppId),
        });
        deals.sort((a, b) => a.price - b.price);
      }
      const steam = steamDeal?.price ?? steamLive?.current ?? null;
      const best = deals[0]?.price ?? currentPrice;
      const recordedLow = data.cheapestPriceEver?.price;
      const catalogLow = curatedGames.find(
        (item) => item.steamAppId === steamAppId,
      )?.historicalLow;
      const offersCheckedAt = new Date(data.checkedAt).toISOString();
      const steamCheckedAt = steamDeal
        ? offersCheckedAt
        : steamLive && steamGame?.checkedAt != null
          ? new Date(steamGame.checkedAt).toISOString()
          : null;
      const verifiedAt =
        steamCheckedAt && steamCheckedAt < offersCheckedAt
          ? steamCheckedAt
          : offersCheckedAt;
      // Each provider's observations retain their own read time on cache hits.
      void recordPriceSnapshots(
        steamAppId,
        offersCheckedAt,
        deals
          .filter((deal) => !(steamLive && deal.storeID === "1"))
          .map((deal) => ({ ...deal, source: "cheapshark" })),
      );
      if (steamLive && steamCheckedAt)
        void recordPriceSnapshots(
          steamAppId,
          steamCheckedAt,
          deals
            .filter((deal) => deal.storeID === "1")
            .map((deal) => ({ ...deal, source: "steam" })),
        );
      return {
        title: data.info.title,
        currentPrice: best,
        historicalLow:
          // A dated catalog low keeps its own value (see fetchPriceFallback).
          recordedLow ?? catalogLow ?? null,
        // Where "lowest ever" comes from: the live price history, or a saved
        // catalog snapshot that may be out of date.
        historicalLowSource:
          recordedLow != null
            ? ("cheapshark" as const)
            : catalogLow != null
              ? ("catalog" as const)
              : null,
        historicalLowAsOf:
          recordedLow == null && catalogLow != null ? catalogVerifiedAt : null,
        historicalLowDate: data.cheapestPriceEver?.date ?? null,
        deals,
        steamPrice: steam,
        source: "cheapshark" as const,
        offersCheckedAt,
        steamCheckedAt,
        verifiedAt,
      };
    }
  }
  const fallback = await fetchPriceFallback(steamAppId, metadata);
  if (fallback?.source === "steam")
    void recordPriceSnapshots(
      steamAppId,
      fallback.verifiedAt,
      fallback.deals.map((deal) => ({ ...deal, source: "steam" })),
    );
  return fallback;
}

const storeHeader = (id: number) =>
  `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`;

// Public title search for adding any game, not just games currently on sale.
// When Steam is unreachable, saved catalog titles are offered without prices.
export async function searchGames(query: string): Promise<{
  source: "steam" | "catalog";
  results: GameSearchResult[];
}> {
  const result = await searchSteamGames(query);
  // Riot's PC games aren't on Steam; offer them first when the search fits.
  const riot = searchRiotGames(query).map(
    (game): GameSearchResult => ({
      steamAppId: game.id,
      title: game.title,
      image: `/api/art/${game.id}/header`,
      price: 0,
      developer: "Riot Games",
      releaseYear: game.releaseYear,
      source: "riot",
    }),
  );
  return { ...result, results: [...riot, ...result.results] };
}

async function searchSteamGames(query: string): Promise<{
  source: "steam" | "catalog";
  results: GameSearchResult[];
}> {
  const response = await fetchJson(
    `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(query)}&l=english&cc=US`,
    6000,
  );
  if (response !== null) {
    const results = parseSteamStoreSearch(response).slice(0, 10);
    // Steam's search lists soundtracks, tools and videos as "apps". Ask Steam
    // what each result is; keep games and DLC. Lookups that fail keep the row.
    // The same lookup also returns developer and release year, which tell
    // same-named games apart ("Deadlock" by Valve vs. "DEADLOCK" by others).
    const details = await Promise.all(
      results.map((game) => fetchAppBasics(game.steamAppId)),
    );
    return {
      source: "steam",
      results: results
        .map((game, index) => ({
          ...game,
          // Free-to-play games have no Steam price at all; say "Free".
          price: game.price ?? (details[index]?.isFree ? 0 : null),
          developer: details[index]?.developer,
          releaseYear: details[index]?.releaseYear,
        }))
        .filter((_, index) => {
          const kind = details[index]?.type;
          return kind == null || kind === "game" || kind === "dlc";
        }),
    };
  }
  const needle = query.toLowerCase();
  return {
    source: "catalog",
    results: curatedGames
      .filter((game) => game.title.toLowerCase().includes(needle))
      .map((game) => ({
        steamAppId: game.steamAppId,
        title: game.title,
        image: storeHeader(game.steamAppId),
        price: null,
      })),
  };
}

const appBasicsSchema = z.record(
  z.string(),
  z.object({
    success: z.boolean(),
    data: z
      .object({
        type: z.string(),
        is_free: z.boolean().optional(),
        developers: z.array(z.string()).optional(),
        release_date: z.object({ date: z.string() }).optional(),
      })
      .optional(),
  }),
);

/** Steam's own type ("game", "dlc", "music", …), developer and release year. */
async function fetchAppBasics(steamAppId: number) {
  const parsed = appBasicsSchema.safeParse(
    await fetchJson(
      `https://store.steampowered.com/api/appdetails?appids=${steamAppId}&filters=basic,developers,release_date`,
    ),
  );
  const entry = parsed.success ? parsed.data[String(steamAppId)] : undefined;
  if (!entry?.success || !entry.data) return null;
  const year = /\b(19|20)\d{2}\b/.exec(
    entry.data.release_date?.date ?? "",
  )?.[0];
  return {
    type: entry.data.type,
    isFree: entry.data.is_free === true,
    developer: entry.data.developers?.[0],
    releaseYear: year ? Number(year) : undefined,
  };
}

// Merges official posts across the user's games, newest first.
export async function fetchCollectionFeed(
  steamAppIds: number[],
  limit: number,
) {
  const ids = [...new Set(steamAppIds)];
  const feeds = await Promise.all(ids.map((id) => fetchSteamFeed(id)));
  const newest = <T extends { publishedAt: Date; official: boolean }>(
    items: T[],
  ) =>
    items
      .filter((item) => item.official)
      .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
      .slice(0, limit);
  // Limited per category, so busy announcement feeds can't crowd out patches.
  return {
    unavailable: ids.filter((_, index) => !feeds[index]?.available),
    items: [
      ...newest(feeds.flatMap((feed) => feed.patchNotes)),
      ...newest(feeds.flatMap((feed) => feed.events)),
    ].sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()),
  };
}
