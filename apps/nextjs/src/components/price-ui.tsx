"use client";

import type { QueryFunctionContext } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useQueries } from "@tanstack/react-query";

import type { RouterOutputs } from "@acme/api";
import {
  compareToSteam,
  evaluateDealAlert,
  isRiotGame,
  needsBaseGameTargetConfirmation,
  PRICE_CACHE_TTL_MS,
  priceFreshness,
  toCents,
} from "@acme/validators";

import type { BacklogItem } from "./backlog-provider";
import { useTRPC, useTRPCClient } from "~/trpc/react";
import { useBacklog } from "./backlog-provider";
import { money, price, storeName } from "./game-ui";

export type Prices = NonNullable<
  RouterOutputs["backlog"]["getGamePrices"]["prices"]
>;

/**
 * How much to trust a price:
 * - live: compared across stores just now
 * - steam-only: only Steam's own price could be checked
 * - cached: a retained offer or a saved catalog price
 * - unavailable / checking: no usable price yet
 */
export type PriceState =
  | "checking"
  | "live"
  | "steam-only"
  | "cached"
  | "unavailable";
export type AlertState = "ALL_TIME_LOW" | "TARGET_MET" | "WAIT" | null;

const priceClockListeners = new Set<() => void>();
let priceClock: number | undefined;
let priceTime = 0;

function subscribePriceClock(onChange: () => void) {
  priceClockListeners.add(onChange);
  if (priceClock === undefined) {
    priceTime = Date.now();
    priceClock = window.setInterval(() => {
      priceTime = Date.now();
      for (const listener of priceClockListeners) listener();
      // Coarse on purpose: a refetch is scheduled for each price's expiry
      // (see readExpiresIn), so this only ages labels and catches stragglers.
    }, 30_000);
  }
  return () => {
    priceClockListeners.delete(onChange);
    if (priceClockListeners.size === 0) {
      window.clearInterval(priceClock);
      priceClock = undefined;
    }
  };
}

export function usePriceClock() {
  return useSyncExternalStore(
    subscribePriceClock,
    () => priceTime,
    () => 0,
  );
}

// Keep the connection change across route changes and query observers.
let connectionChangedAt = 0;

export const priceRefetchOptions = {
  refetchOnReconnect: "always",
  refetchOnMount: (query: { state: { dataUpdatedAt: number } }) =>
    query.state.dataUpdatedAt <= connectionChangedAt ? "always" : true,
} as const;

function subscribeConnection(onChange: () => void) {
  const onConnectionChange = () => {
    connectionChangedAt = Date.now();
    onChange();
  };
  window.addEventListener("online", onConnectionChange);
  window.addEventListener("offline", onConnectionChange);
  return () => {
    window.removeEventListener("online", onConnectionChange);
    window.removeEventListener("offline", onConnectionChange);
  };
}

export function usePriceConnection() {
  // A successful query can expire while the connection stays online.
  const now = usePriceClock();
  const connection = useSyncExternalStore(
    subscribeConnection,
    () => (navigator.onLine ? connectionChangedAt : -1),
    () => 0,
  );
  return { online: connection >= 0, changedAt: connection, now };
}

export function hasFreshPrices(
  query: { isSuccess: boolean; dataUpdatedAt: number; fetchStatus: string },
  connection: ReturnType<typeof usePriceConnection>,
) {
  return (
    connection.online &&
    query.fetchStatus !== "paused" &&
    query.isSuccess &&
    query.dataUpdatedAt > connection.changedAt &&
    Date.now() - query.dataUpdatedAt < PRICE_CACHE_TTL_MS
  );
}

export function priceState(
  prices: Prices | null | undefined,
  { pending = false, fresh = true, now = Date.now() } = {},
): PriceState {
  if (prices?.currentPrice == null) return pending ? "checking" : "unavailable";
  const reads = priceFreshness(prices, now);
  if (
    !fresh ||
    !reads.live ||
    (prices.deals[0]?.storeID === "1" && !reads.steam)
  )
    return "cached";
  return prices.source === "cheapshark"
    ? "live"
    : prices.source === "steam"
      ? "steam-only"
      : "cached";
}

export function alertFor(
  item: BacklogItem,
  prices: Prices | null | undefined,
  now = Date.now(),
): AlertState {
  if (prices?.currentPrice == null || !priceFreshness(prices, now).live)
    return null;
  if (needsBaseGameTargetConfirmation(item.title, prices.title)) return "WAIT";
  const result = evaluateDealAlert({
    isOwned: item.isOwned,
    currentPrice: toCents(prices.currentPrice),
    targetPrice:
      item.targetPrice === undefined ? null : toCents(item.targetPrice),
    // "Lowest ever" needs live price history; a saved catalog low can't
    // support that claim, though targets still count.
    historicalLow:
      prices.source === "cheapshark" &&
      prices.historicalLowSource === "cheapshark" &&
      prices.historicalLow != null
        ? toCents(prices.historicalLow)
        : -1,
  });
  return result.reason ?? "WAIT";
}

/**
 * Milliseconds until the oldest upstream read behind these prices passes the
 * freshness window. Negative once it has.
 */
export function readExpiresIn(prices: Prices | null | undefined, now: number) {
  if (!prices || prices.source === "catalog") return 0;
  const reads = [prices.offersCheckedAt, prices.steamCheckedAt]
    .filter((at): at is string => at != null)
    .map((at) => Math.min(Date.parse(at), now));
  if (!reads.length || reads.some(Number.isNaN)) return 0;
  return Math.min(...reads) + PRICE_CACHE_TTL_MS - now;
}

interface PriceQueryState {
  state: {
    data?: { prices?: Prices | null } | undefined;
    dataUpdatedAt: number;
    errorUpdatedAt: number;
  };
}

/** Re-check this long before a read expires, so a live price stays live. */
export const PRICE_RECHECK_LEAD_MS = 30_000;

/**
 * Query options that keep any query carrying `prices` live: stale and due for
 * a re-check when the oldest upstream read ages out, not when this tab fetched.
 */
export const priceExpiryOptions = {
  staleTime: (query: PriceQueryState) =>
    Math.max(
      0,
      readExpiresIn(query.state.data?.prices, Date.now()) -
        PRICE_RECHECK_LEAD_MS,
    ),
  refetchInterval: (query: PriceQueryState) => {
    const { data, dataUpdatedAt, errorUpdatedAt } = query.state;
    const prices = data?.prices;
    if (!prices || prices.source === "catalog") return false;
    // The last attempt failed: try again in a minute (Retry stays immediate).
    if (errorUpdatedAt > dataUpdatedAt) return 60_000;
    const now = Date.now();
    const left = readExpiresIn(prices, now);
    // Other stores paused after a rate limit: ask again when the pause ends.
    const paused = otherStoresPausedUntil([prices], now);
    const resume = paused == null ? Infinity : paused - now + 2_000;
    if (left > PRICE_RECHECK_LEAD_MS)
      return Math.min(left - PRICE_RECHECK_LEAD_MS, resume);
    // Inside the re-check window: ask now, unless this answer was itself the
    // re-check and the server still had nothing newer.
    const windowStart = now + left - PRICE_RECHECK_LEAD_MS;
    return dataUpdatedAt < windowStart ? 1_000 : 60_000;
  },
} as const;

/**
 * The same re-check rule for queries whose data carries several upstream read
 * times (Deals offers and Steam quotes): ask again 30 s before the oldest
 * read expires, back off a minute after a failure, and don't loop when the
 * re-check itself returned nothing newer.
 */
export function readsExpiryOptions<T>(reads: (data: T) => number[]) {
  const expiresIn = (data: T | undefined, now: number) => {
    const times = data ? reads(data).filter(Number.isFinite) : [];
    return times.length
      ? Math.min(...times) + PRICE_CACHE_TTL_MS - now
      : Number.POSITIVE_INFINITY;
  };
  return {
    refetchInterval: (query: {
      state: { data?: T; dataUpdatedAt: number; errorUpdatedAt: number };
    }) => {
      const { data, dataUpdatedAt, errorUpdatedAt } = query.state;
      if (errorUpdatedAt > dataUpdatedAt) return 60_000;
      const now = Date.now();
      const left = expiresIn(data, now);
      if (!Number.isFinite(left)) return false as const;
      if (left > PRICE_RECHECK_LEAD_MS) return left - PRICE_RECHECK_LEAD_MS;
      const windowStart = now + left - PRICE_RECHECK_LEAD_MS;
      return dataUpdatedAt < windowStart ? 1_000 : 60_000;
    },
  };
}

/**
 * Re-render price consumers at the moment a shown claim expires, rather than
 * at the next 30 s tick.
 */
export function usePriceDeadline(expiresAt: number | null | undefined) {
  useEffect(() => {
    if (expiresAt == null || !Number.isFinite(expiresAt)) return;
    // A claim can already be past its expiry on real time while the shared
    // clock still lags (it ticks every 30 s): advance it at once.
    const delay = Math.max(0, expiresAt - Date.now());
    if (delay === 0 && priceTime >= expiresAt) return;
    const timer = window.setTimeout(
      () => {
        priceTime = Date.now();
        for (const listener of priceClockListeners) listener();
      },
      delay && delay + 20,
    );
    return () => window.clearTimeout(timer);
  }, [expiresAt]);
}

/** When the first of these prices' live claims expires (epoch ms). */
export function nextPriceExpiry(
  list: (Prices | null | undefined)[],
  now = Date.now(),
) {
  const upcoming = list
    .map((prices) => (prices ? now + readExpiresIn(prices, now) : 0))
    .filter((at) => at > now);
  return upcoming.length ? Math.min(...upcoming) : null;
}

export function useGamePriceOptions() {
  const trpc = useTRPC();
  const client = useTRPCClient();
  return (steamAppId: number, enabled = true) => {
    const input = { steamAppId };
    const options = trpc.backlog.getGamePrices.queryOptions(input, {
      enabled,
      retry: false,
      // Re-check as soon as a price ages out, so an open page stays live
      // instead of quietly falling back to "last checked".
      ...priceExpiryOptions,
      ...priceRefetchOptions,
      refetchInterval: (query) =>
        // A Steam fallback is a successful read with stores still to retry.
        query.state.data?.prices?.source === "steam"
          ? 60_000
          : priceExpiryOptions.refetchInterval(query),
    });
    return {
      ...options,
      queryFn: async ({ client: cache, signal }: QueryFunctionContext) => {
        const result = await client.backlog.getGamePrices.query(input, {
          signal,
        });
        const previous = cache.getQueryData(options.queryKey)?.prices;
        // Keep the prior check time if the provider can't verify today's price.
        if (
          !result.prices ||
          (result.prices.source === "catalog" &&
            previous &&
            previous.source !== "catalog")
        ) {
          throw new Error("Prices didn’t load");
        }
        return result;
      },
    };
  };
}

/** Prices for each wishlist game. Only fresh prices count as alerts. */
export function useWishlistPrices(items: BacklogItem[]) {
  const gamePriceOptions = useGamePriceOptions();
  const connection = usePriceConnection();
  const wishlist = items.filter(
    (item) => !item.isOwned && !isRiotGame(item.steamAppId),
  );
  const queries = useQueries({
    queries: wishlist.map((item) => gamePriceOptions(item.steamAppId)),
  });
  const rows = wishlist.map((item, index) => {
    const query = queries[index];
    const prices = query?.data?.prices ?? undefined;
    const state = priceState(prices, {
      pending: connection.online && query?.fetchStatus === "fetching",
      fresh: query !== undefined && hasFreshPrices(query, connection),
      now: connection.now,
    });
    const coverage: "full" | "steam-only" =
      state === "steam-only" ? "steam-only" : "full";
    const verified = state === "live" || state === "steam-only";
    const alert = verified ? alertFor(item, prices, connection.now) : null;
    // A price that has only aged out is being re-checked, not missing.
    const failed =
      state === "unavailable" ||
      (state === "cached" &&
        (query?.isError === true ||
          prices?.source === "catalog" ||
          !connection.online));
    const targetConfirmed = !needsBaseGameTargetConfirmation(
      item.title,
      prices?.title,
    );
    const free = verified && prices?.currentPrice === 0 && targetConfirmed;
    return {
      item,
      prices,
      state,
      coverage,
      alert,
      free,
      hasTarget: item.targetPrice !== undefined && targetConfirmed,
      buyNow: free || alert === "ALL_TIME_LOW" || alert === "TARGET_MET",
      checkedAt: priceCheckedAt(prices),
      failed,
      retrying: query?.isFetching === true,
      retry: () =>
        query?.refetch({ cancelRefetch: false }) ?? Promise.resolve(),
      /** A current price from a live check: the only kind a verdict can use. */
      fresh: verified,
    };
  });
  usePriceDeadline(
    nextPriceExpiry(
      rows.map((row) => row.prices),
      connection.now,
    ),
  );
  const partial = rows.filter(
    (row) => row.fresh && row.coverage === "steam-only",
  );
  const unchecked = rows.filter((row) => row.failed);
  return {
    rows,
    now: connection.now,
    pending: rows.some((row) => row.state === "checking"),
    offline:
      !connection.online ||
      queries.some((query) => query.fetchStatus === "paused"),
    refreshing: queries.some((query) => query.isFetching),
    /** Most recent check that reached live stores, in ms. */
    checkedAt: Math.max(
      0,
      ...queries.map((query) =>
        query.data?.prices?.source === "cheapshark" ||
        query.data?.prices?.source === "steam"
          ? Date.parse(query.data.prices.offersCheckedAt)
          : 0,
      ),
    ),
    refresh: () => Promise.all(queries.map((query) => query.refetch())),
    retryIncomplete: () =>
      Promise.all([...unchecked, ...partial].map((row) => row.retry())),
    alerts: rows.filter((row) => row.buyNow),
    unchecked,
    partial,
    /** Only store-wide checks can count toward a negative verdict. */
    checked: rows.filter((row) => row.fresh && row.coverage === "full"),
  };
}

export function watchTitle(
  item: BacklogItem,
  prices: Prices | null | undefined,
) {
  return prices?.source !== "catalog" &&
    needsBaseGameTargetConfirmation(item.title, prices?.title)
    ? (prices?.title ?? item.title)
    : item.title;
}

export function LegacyWatchNotice({
  item,
  prices,
}: {
  item: BacklogItem;
  prices: Prices | null | undefined;
}) {
  const { save } = useBacklog();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (
    !prices ||
    prices.source === "catalog" ||
    !needsBaseGameTargetConfirmation(item.title, prices.title)
  )
    return null;
  return (
    <div className="text-muted-foreground space-y-1 text-sm">
      <p>Target set for {item.title} · tracking base game</p>
      <button
        type="button"
        className="quiet-button min-h-11"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(false);
          try {
            await save({ ...item, title: prices.title }, { optimistic: false });
          } catch {
            setError(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Saving…" : "Keep target for base game"}
      </button>
      {error && <p role="status">Couldn’t save. Please try again.</p>}
    </div>
  );
}

export function AlertBadge({
  state,
  alert,
  hasTarget,
  children,
}: {
  state: PriceState;
  alert: AlertState;
  hasTarget: boolean;
  children?: string;
}) {
  const label =
    state === "checking"
      ? "Checking prices…"
      : state === "unavailable"
        ? "Price unavailable"
        : alert === "ALL_TIME_LOW"
          ? "Lowest ever"
          : alert === "TARGET_MET"
            ? "Target met"
            : state === "steam-only"
              ? hasTarget
                ? "Above target on Steam"
                : "Steam price"
              : "Waiting for a drop";
  return (
    <span
      className="watch-state"
      data-alert-state={
        state === "checking" ||
        state === "unavailable" ||
        state === "cached" ||
        (state === "steam-only" && alert !== "TARGET_MET")
          ? "UNKNOWN"
          : (alert ?? "WAIT")
      }
    >
      {children ?? label}
    </span>
  );
}

/** Cheapest offer and how confident we are in it. */
export function bestOffer(prices: Prices | null | undefined) {
  const deal = prices?.deals[0];
  if (!prices || !deal) return null;
  return {
    price: prices.currentPrice,
    store: storeName(deal.storeID),
    url: deal.url,
    stores: new Set(prices.deals.map((value) => value.storeID)).size,
  };
}

/** The headline price may come from Steam's separate, older read. */
export function priceCheckedAt(prices: Prices | null | undefined) {
  if (!prices) return 0;
  if (prices.source === "catalog") return prices.verifiedAt;
  return Date.parse(
    prices.deals[0]?.storeID === "1"
      ? (prices.steamCheckedAt ?? prices.offersCheckedAt)
      : prices.offersCheckedAt,
  );
}

export function lastChecked(at: string | number) {
  const dayOnly = typeof at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(at);
  const date = new Date(at);
  if (!dayOnly && Date.now() - date.getTime() < 60 * 60_000) {
    const minutes = Math.max(
      0,
      Math.floor((Date.now() - date.getTime()) / 60_000),
    );
    return `Last checked ${minutes < 1 ? "just now" : `${minutes} min ago`}`;
  }
  return `Last checked ${date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    ...(dayOnly ? { timeZone: "UTC" } : { hour: "numeric", minute: "2-digit" }),
  })}`;
}

/** Label for the headline price, honest about how it was obtained. */
export function priceLabel(state: PriceState) {
  return state === "steam-only"
    ? "Steam price"
    : state === "cached"
      ? "Last known price"
      : state === "live"
        ? "Best price"
        : "Store price";
}

export const ONLY_STEAM = "Only Steam listed a price";

/** The saving versus Steam, the price most people would otherwise pay. */
export function steamDelta(
  prices: Prices | null | undefined,
  state: PriceState,
  now = Date.now(),
) {
  if (prices?.currentPrice == null || prices.steamPrice == null) return null;
  if (state !== "live" || !priceFreshness(prices, now).comparison) return null;
  const comparison = compareToSteam(prices.currentPrice, prices.steamPrice);
  if (!comparison) return null;
  // One seller is not a comparison: say what was found, as Wishlist does.
  if (
    comparison.kind === "same" &&
    prices.deals.length > 0 &&
    prices.deals.every((deal) => deal.storeID === "1")
  )
    return ONLY_STEAM;
  return comparison.kind === "cheaper"
    ? `${money(comparison.savingCents / 100)} less than Steam`
    : comparison.kind === "same"
      ? "Steam matches the best price"
      : "Steam is cheaper";
}

/** Plain-language distance between the best price and the user's target. */
export function targetGap(
  item: BacklogItem,
  prices: Prices | null | undefined,
  state: PriceState,
  alert: AlertState = null,
) {
  if (prices?.currentPrice == null) return null;
  if (state === "cached") return null;
  if (needsBaseGameTargetConfirmation(item.title, prices.title))
    return "Confirm your target for the base game";
  if (prices.currentPrice === 0) return "Free right now";
  if (item.targetPrice === undefined)
    return alert === "ALL_TIME_LOW"
      ? "At its lowest ever; worth buying"
      : "Set a target to watch for your price";
  const comparison = compareToSteam(prices.currentPrice, item.targetPrice);
  if (!comparison) return null;
  return comparison.kind === "cheaper"
    ? `${money(comparison.savingCents / 100)} under your target, worth buying`
    : comparison.kind === "same"
      ? "At your target, worth buying"
      : `${alert === "ALL_TIME_LOW" ? "Lowest ever · " : ""}${money(comparison.extraCents / 100)} above your target`;
}

const clockTime = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

/**
 * When the other stores will next be asked (epoch ms), if they're paused
 * after a rate limit; the latest among these reads. Null when not paused.
 */
export function otherStoresPausedUntil(
  list: (Prices | { otherStoresRetryAt?: string | null } | null | undefined)[],
  now: number,
) {
  const times = list
    .map((prices) =>
      prices && "otherStoresRetryAt" in prices && prices.otherStoresRetryAt
        ? Date.parse(prices.otherStoresRetryAt)
        : Number.NaN,
    )
    .filter((at) => Number.isFinite(at) && at > now);
  return times.length ? Math.max(...times) : null;
}

/** "next check about 1:05 PM": a time, never a promise that they'll answer. */
/** "1:05 PM" that never wraps between the time and AM/PM. */
const unbrokenTime = (at: number) =>
  clockTime.format(at).replace(/\s/g, "\u00a0");

export const nextCheckLabel = (at: number) =>
  `next check about ${unbrokenTime(at)}`;

/** The same as a sentence: "Next check about 1:05 PM." */
export const nextCheckSentence = (at: number) =>
  `Next check about ${unbrokenTime(at)}.`;

/** Label for a game's historical low, honest about where it came from. */
export function lowLabel(prices: Prices | null | undefined) {
  return prices?.historicalLowSource === "catalog"
    ? "Lowest recorded"
    : "Lowest ever";
}

const savedDay = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** "saved Oct 29" for a low from saved catalog data; after the price. */
export function lowQualifier(prices: Prices | null | undefined) {
  if (prices?.historicalLowSource !== "catalog") return undefined;
  const at = prices.historicalLowAsOf
    ? Date.parse(prices.historicalLowAsOf)
    : Number.NaN;
  // "saved\u00a0Oct\u00a029": the qualifier never breaks across lines.
  return Number.isNaN(at)
    ? "saved"
    : `saved\u00a0${savedDay.format(at).replace(/\s/g, "\u00a0")}`;
}

/**
 * A truthful price track: current best price, the user's target, and the
 * lowest ever (only from live history), placed on a real numeric scale.
 * Renders nothing when there is no current price.
 */
export function PriceTrack({
  current,
  target,
  low,
}: {
  current: number | null | undefined;
  target: number | undefined;
  low: number | null | undefined;
}) {
  // No current price: a target-only track still shows the one fact we have.
  if (current == null && target === undefined) return null;
  const marks = [
    { key: "low", value: low ?? null, label: "Lowest ever" },
    { key: "target", value: target ?? null, label: "Your target" },
    { key: "now", value: current ?? null, label: "Now" },
  ].filter(
    (mark): mark is { key: string; value: number; label: string } =>
      mark.value != null,
  );
  const values = marks.map((mark) => mark.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const position = (value: number) =>
    max === min ? 50 : 6 + ((value - min) / span) * 88;
  const met =
    current != null &&
    target !== undefined &&
    compareToSteam(current, target)?.kind !== "steam-cheaper";
  return (
    <figure className="price-track" data-met={met || undefined}>
      <div className="price-track-rail" aria-hidden="true">
        {/* No price: an unfilled track with only the target tick, so it
            doesn't read as progress toward anything. */}
        {target !== undefined && current != null && (
          <span
            className="price-track-zone"
            style={{ width: `${position(target)}%` }}
          />
        )}
        {marks.map((mark) => (
          <span
            key={mark.key}
            className="price-track-mark"
            data-mark={mark.key}
            style={{ left: `${position(mark.value)}%` }}
          />
        ))}
      </div>
      {/* A lone target tick needs no key: the card names the target above. */}
      {marks.length > 1 && (
        <figcaption className="price-track-legend">
          {marks.map((mark) => (
            <span key={mark.key} data-mark={mark.key}>
              <span className="price-track-key" aria-hidden="true" />
              {mark.label}
              <span className="sr-only"> {price(mark.value)}</span>
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}

/** "just now" / "5 min ago", refreshed by the shared price clock. */
export function useRelativeTime(time: number) {
  const now = usePriceClock();
  const minutes = Math.max(0, Math.floor((now - time) / 60_000));
  return minutes < 1
    ? "just now"
    : minutes < 60
      ? `${minutes} min ago`
      : new Date(time).toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
        });
}

/** When prices were actually read upstream. */
export function PricesChecked({ at }: { at: number }) {
  const when = useRelativeTime(at);
  if (!at) return null;
  return <p className="prices-checked">Prices checked {when} · USD</p>;
}
