"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";

import type { SteamQuote } from "@acme/validators";
import { cn } from "@acme/ui";
import {
  CLOCK_SKEW_TOLERANCE_MS,
  normalizeEditionTitle,
  SearchDealsInputSchema,
  storeNames,
} from "@acme/validators";

import type { ComparedDeal, DealPlacement } from "~/components/deal-cards";
import type { Deal } from "~/components/deal-comparison";
import { AddGameButton } from "~/components/add-game";
import { useBacklog } from "~/components/backlog-provider";
import {
  biggestSaving,
  DealCards,
  formatDealDate,
  groupDeals,
  offerAnchor,
  placeDeals,
  rankDeals,
} from "~/components/deal-cards";
import {
  attachedSteamQuote,
  checkedAgo,
  dealComparison,
  hasSteamComparison,
  isSavedDeal,
  steamIdentity,
  steamQuoteMaxAge,
} from "~/components/deal-comparison";
import { EmptyArt } from "~/components/empty-art";
import { GameArt, PageHeading, plural, price } from "~/components/game-ui";
import { PriceRadar } from "~/components/price-radar";
import {
  bestOffer,
  hasFreshPrices,
  nextCheckLabel,
  nextCheckSentence,
  ONLY_STEAM,
  otherStoresPausedUntil,
  priceRefetchOptions,
  readsExpiryOptions,
  steamDelta,
  targetGap,
  usePriceConnection,
  useWishlistPrices,
} from "~/components/price-ui";
import { useTRPC, useTRPCClient } from "~/trpc/react";

interface Filters {
  query: string;
  storeIds: string[];
  maxPrice?: number;
  steamOnly: boolean;
  minDiscount: number;
  hideOwned: boolean;
  sort: "deals" | "price" | "savings" | "title" | "recent";
  pageSize: number;
}
const defaults: Filters = {
  query: "",
  storeIds: [],
  maxPrice: undefined,
  steamOnly: false,
  minDiscount: 0,
  hideOwned: true,
  sort: "deals",
  pageSize: 24,
};
function readFilters(): Filters {
  const params = new URLSearchParams(window.location.search);
  const input = SearchDealsInputSchema.safeParse({
    query: params.get("q") ?? "",
    storeIds: (params.get("stores") ?? "")
      .split(",")
      .filter((id) => id in storeNames),
    maxPrice: params.has("price") ? Number(params.get("price")) : undefined,
    steamOnly: params.get("steam") === "1",
    sort: params.get("sort") ?? "deals",
    pageSize: Number(params.get("size") ?? 24),
  });
  return input.success
    ? ({
        ...defaults,
        ...input.data,
        minDiscount: [0, 25, 50, 75].includes(Number(params.get("discount")))
          ? Number(params.get("discount"))
          : 0,
        hideOwned: params.get("owned") !== "show",
      } as Filters)
    : defaults;
}
function writeFilters(value: Filters) {
  const params = new URLSearchParams();
  if (value.query) params.set("q", value.query);
  if (value.storeIds.length)
    params.set("stores", [...value.storeIds].sort().join(","));
  if (value.maxPrice !== undefined) params.set("price", String(value.maxPrice));
  if (value.steamOnly) params.set("steam", "1");
  if (!value.hideOwned) params.set("owned", "show");
  if (value.minDiscount) params.set("discount", String(value.minDiscount));
  if (value.sort !== "deals") params.set("sort", value.sort);
  if (value.pageSize !== 24) params.set("size", String(value.pageSize));
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${params.size ? `?${params}` : ""}`,
  );
}

interface DealsPage {
  offers: Deal[];
  coverage?: string;
  otherStoresRetryAt?: string | null;
}
/** Deals re-check 30 s before their oldest live offer or quote read expires. */
const readsExpiry = readsExpiryOptions((data: DealsPage) =>
  data.coverage === "saved"
    ? []
    : data.offers.flatMap((offer) =>
        [offer.checkedAt, offer.steamQuote?.checkedAt].filter(
          (at): at is number => at != null,
        ),
      ),
);
/**
 * …and when the banner says "Next check about 1:05 PM", that check runs,
 * even with no offers to age out (a search with no Steam results).
 */
const dealsExpiryOptions = {
  refetchInterval: (
    query: Parameters<typeof readsExpiry.refetchInterval>[0],
  ) => {
    const base = readsExpiry.refetchInterval(query);
    const pause = Date.parse(query.state.data?.otherStoresRetryAt ?? "");
    const resume = pause - Date.now();
    if (!Number.isFinite(resume) || resume <= 0) return base;
    const atResume = resume + 2_000;
    return base === false ? atResume : Math.min(base, atResume);
  },
};
const steamQuotesExpiryOptions = readsExpiryOptions(
  (data: Record<string, SteamQuote | undefined>) =>
    Object.values(data).flatMap((quote) => (quote ? [quote.checkedAt] : [])),
);

const STILL_QUEUED = "Steam edition check is still queued";

/**
 * `storesOut`: the page's banner already says other stores are unreachable,
 * so the strip doesn't repeat it or offer a second retry.
 */
function WishlistOnSale({ storesOut }: { storesOut: boolean }) {
  const { items } = useBacklog();
  const {
    rows,
    now,
    alerts,
    pending,
    offline,
    unchecked,
    checked,
    partial,
    refreshing,
    retryIncomplete,
  } = useWishlistPrices(items);
  const pausedUntil = otherStoresPausedUntil(
    partial.map((row) => row.prices),
    now,
  );
  // Only games worth buying now; the full list lives on the wishlist.
  const live = alerts.slice(0, 3);
  const checking = "Checking your wishlist prices…";
  const noHits = checked.length
    ? checked.length < rows.length
      ? `No target hits among ${checked.length} of ${rows.length} games checked.`
      : "Nothing on your wishlist is at a price worth buying yet. Games show here when they hit your target or their lowest price."
    : refreshing
      ? checking
      : "No current wishlist prices to compare yet.";
  const steamScope = checked.length
    ? ` for ${plural(partial.length, "game")}`
    : "";
  if (!rows.length)
    return (
      <aside className="wishlist-strip empty">
        <p>Wishlist games to see their best price across stores here.</p>
        <AddGameButton secondary label="Add a game" />
      </aside>
    );
  // The strip keeps its place while prices load, so the results below it
  // never jump when the first alert arrives.
  return (
    <section
      data-reveal
      className={cn("wishlist-strip", !live.length && "waiting")}
      aria-labelledby="wishlist-strip-title"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="wishlist-strip-title">Worth buying from your wishlist</h2>
        <Link className="text-link" href="/wishlist">
          Wishlist
        </Link>
      </div>
      {!live.length ? (
        <p className="strip-meta" role="status">
          {pending
            ? checking
            : offline
              ? "Wishlist prices refresh when you’re back online."
              : unchecked.length === rows.length
                ? "Wishlist prices couldn’t be checked right now."
                : partial.length
                  ? storesOut
                    ? `${checked.length ? `${noHits} ` : ""}Nothing on your wishlist is at your target at Steam.`
                    : `${checked.length ? `${noHits} ` : ""}Only Steam could be checked${steamScope}; other stores didn't respond.`
                  : noHits}
          {!pending &&
            !offline &&
            !(storesOut && partial.length > 0) &&
            pausedUntil != null &&
            partial.length > 0 && <> · {nextCheckLabel(pausedUntil)}</>}
          {!pending &&
            !offline &&
            !(storesOut && partial.length > 0) &&
            !(pausedUntil != null && partial.length > 0) &&
            (unchecked.length > 0 || partial.length > 0) && (
              <>
                {partial.length ? <span aria-hidden="true"> · </span> : " "}
                <button
                  type="button"
                  className="text-link wishlist-check-retry"
                  aria-label={
                    partial.length ? undefined : "Retry failed wishlist checks"
                  }
                  disabled={refreshing}
                  onClick={() => void retryIncomplete()}
                >
                  {partial.length ? "Try again" : "Retry"}
                </button>
              </>
            )}
        </p>
      ) : (
        <ul>
          {live.map(({ item, prices, state, alert }) => {
            const offer = bestOffer(prices);
            const delta = steamDelta(prices, state, now);
            const reason =
              state === "steam-only" &&
              alert === "TARGET_MET" &&
              offer?.price !== 0
                ? "Target met at Steam"
                : targetGap(item, prices, state, alert)
                    ?.replace("under your target, worth buying", "under target")
                    .replace("At your target, worth buying", "At target");

            return (
              <li key={item.steamAppId}>
                <GameArt appId={item.steamAppId} title={item.title} />
                <div className="min-w-0">
                  <Link
                    className="strip-title"
                    href={`/game/${item.steamAppId}`}
                  >
                    {item.title}
                  </Link>
                  <p className="strip-meta">
                    {reason ??
                      (delta === "Steam matches the best price" ||
                      delta === ONLY_STEAM
                        ? null
                        : delta)}
                  </p>
                </div>
                {offer && (
                  <a
                    className="strip-price"
                    href={offer.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {price(offer.price)}
                    <span>at {offer.store} ↗</span>
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * The filter pickers behave like menus: opening one closes the other, and a
 * click outside (or Escape) closes them, so two panels never overlap.
 */
function usePickerMenus() {
  useEffect(() => {
    const pickers = () => [
      ...document.querySelectorAll<HTMLDetailsElement>(
        "details.popover-picker",
      ),
    ];
    const onToggle = (event: Event) => {
      const opened = event.target;
      if (!(opened instanceof HTMLDetailsElement) || !opened.open) return;
      for (const other of pickers()) if (other !== opened) other.open = false;
    };
    const onPointerDown = (event: PointerEvent) => {
      for (const picker of pickers())
        if (picker.open && !picker.contains(event.target as Node))
          picker.open = false;
    };
    // "toggle" doesn't bubble, so listen in the capture phase.
    document.addEventListener("toggle", onToggle, true);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("toggle", onToggle, true);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);
}

const closeOnEscape = (event: React.KeyboardEvent<HTMLDetailsElement>) => {
  if (event.key !== "Escape") return;
  event.currentTarget.open = false;
  event.currentTarget.querySelector("summary")?.focus();
};

export default function DealsPage() {
  usePickerMenus();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  const { items, isLoading } = useBacklog();
  const connection = usePriceConnection();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 30_000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const [filters, setFilters] = useState(defaults);
  // Owned games hidden by "Hide games I already own", snapshotted so a game
  // marked owned during this visit stays put until the filters change.
  const [hiddenOwned, setHiddenOwned] = useState<Set<number> | null>(null);
  const ownedNow = () =>
    new Set(
      items.filter((item) => item.isOwned).map((item) => item.steamAppId),
    );
  useEffect(() => {
    if (!isLoading && hiddenOwned === null) setHiddenOwned(ownedNow());
  });
  const [search, setSearch] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const restore = () => {
      const value = readFilters();
      setFilters(value);
      setSearch(value.query);
      setReady(true);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  // Batches of offers loaded so far; filters apply across all of them.
  const [batches, setBatches] = useState(1);
  const [displayBatches, setDisplayBatches] = useState(1);
  function change(patch: Partial<Filters>) {
    const value = { ...filters, ...patch };
    setFilters(value);
    setBatches(1);
    setDisplayBatches(1);
    setHiddenOwned(ownedNow());
    writeFilters(value);
  }
  const bestDeals = filters.sort === "deals";
  const widePool = bestDeals && !filters.query && !filters.storeIds.length;
  const requestSize = widePool ? 60 : filters.pageSize;
  const dealInput = (page: number, storeIds = filters.storeIds) =>
    SearchDealsInputSchema.parse({
      query: filters.query,
      storeIds,
      maxPrice: filters.maxPrice,
      steamOnly: filters.steamOnly,
      sort: filters.sort,
      page,
      pageSize: requestSize,
    });
  const pages = useQueries({
    queries: Array.from({ length: batches }, (_, page) =>
      trpc.backlog.searchDeals.queryOptions(dealInput(page), {
        enabled: ready,
        ...priceRefetchOptions,
        ...dealsExpiryOptions,
      }),
    ),
  });
  const first = pages[0];
  const last = pages[pages.length - 1];
  const coverage =
    first?.data?.coverage ?? (first?.data?.live === false ? "saved" : "stores");
  const cached = coverage === "saved";
  const steamFallback = coverage === "steam";
  // While other stores are paused after a rate limit, say when we'll ask.
  const dealsPausedUntil = steamFallback
    ? otherStoresPausedUntil([first?.data], now)
    : null;
  const skipStoreFilter =
    steamFallback &&
    filters.storeIds.length > 0 &&
    !filters.storeIds.includes("1");
  // Keep the selected stores in the URL while showing the available provider.
  const unfilteredSteam = useQuery(
    trpc.backlog.searchDeals.queryOptions(dealInput(0, []), {
      enabled: ready && skipStoreFilter,
      ...priceRefetchOptions,
    }),
  );
  const resultPages =
    coverage === "stores"
      ? pages.filter(
          (page, index) =>
            index === 0 || (page.data?.live && page.data.coverage !== "steam"),
        )
      : skipStoreFilter && unfilteredSteam.data?.coverage === "steam"
        ? [unfilteredSteam]
        : first
          ? [first]
          : [];
  const fetching =
    (coverage === "stores" ? pages : resultPages).some(
      (page) => page.isFetching,
    ) ||
    (skipStoreFilter && unfilteredSteam.isFetching);
  const loaded = resultPages.flatMap((page) =>
    (page.data?.offers ?? []).map((offer) =>
      hasFreshPrices(page, connection) &&
      (!steamFallback ||
        (offer.checkedAt != null &&
          now - offer.checkedAt < steamQuoteMaxAge &&
          offer.checkedAt - now <= CLOCK_SKEW_TOLERANCE_MS))
        ? offer
        : {
            ...offer,
            lastCheckedAt:
              (offer.source === "catalog"
                ? page.data?.snapshotAt
                : offer.checkedAt) ?? page.dataUpdatedAt,
          },
    ),
  );
  const offline = !connection.online || first?.fetchStatus === "paused";
  const deals = {
    isPending:
      !offline &&
      ((first?.isPending ?? true) ||
        (skipStoreFilter && unfilteredSteam.isPending)),
    isError:
      (first?.isError ?? false) || (skipStoreFilter && unfilteredSteam.isError),
    refetch: () => {
      void first?.refetch();
      if (skipStoreFilter) void unfilteredSteam.refetch();
    },
  };
  // A later batch fails visibly (error or unreachable stores), with a retry.
  const failedBatch =
    coverage === "stores"
      ? pages.findIndex(
          (page, index) =>
            index > 0 &&
            (page.isError ||
              page.data?.live === false ||
              page.data?.coverage === "steam"),
        )
      : -1;
  const morePages =
    failedBatch < 0 &&
    coverage === "stores" &&
    !fetching &&
    (last?.data?.offers.length ?? 0) >= requestSize &&
    batches < 10;
  const owned = hiddenOwned ?? new Set<number>();
  const matchingOffers = loaded.filter(
    (deal) =>
      (steamFallback ||
        !filters.storeIds.length ||
        filters.storeIds.includes(deal.storeId ?? "")) &&
      (filters.maxPrice === undefined ||
        deal.cheapestPrice <= filters.maxPrice) &&
      (!filters.steamOnly ||
        deal.steamRedeemable === true ||
        deal.storeId === "1") &&
      deal.savingsPercent >= filters.minDiscount,
  );
  const filtered = matchingOffers
    .filter(
      (deal) =>
        !filters.hideOwned || !deal.steamAppId || !owned.has(deal.steamAppId),
    )
    .sort((a, b) =>
      filters.sort === "price"
        ? a.cheapestPrice - b.cheapestPrice
        : filters.sort === "savings"
          ? b.savingsPercent - a.savingsPercent
          : filters.sort === "title"
            ? a.title.localeCompare(b.title)
            : 0,
    );
  const active =
    (!steamFallback && filters.storeIds.length > 0) ||
    filters.maxPrice !== undefined ||
    filters.steamOnly ||
    filters.minDiscount > 0;
  const lookupByTitle = new Map<string, "pending" | "failed">();
  for (const deal of filtered) {
    if (isSavedDeal(deal) || steamIdentity(deal)) continue;
    const status = deal.steamLookupStatus;
    if (status !== "pending" && status !== "failed") continue;
    const title = normalizeEditionTitle(deal.title);
    // One pending offer should still trigger recovery when another store failed.
    if (lookupByTitle.get(title) !== "pending")
      lookupByTitle.set(title, status);
  }
  const lookupTitles = [...lookupByTitle];
  const editionChecks = useQueries({
    queries: lookupTitles.map(([title, status]) => ({
      ...trpc.backlog.getSteamEditionMatch.queryOptions({ title }),
      queryFn: async ({ signal }) => {
        const result = await client.backlog.getSteamEditionMatch.query(
          { title },
          { signal },
        );
        if (result.steamLookupStatus === "pending")
          throw new Error(STILL_QUEUED);
        if (result.steamLookupStatus === "failed")
          throw new Error("Steam edition check failed");
        return result;
      },
      enabled: status === "pending" && connection.online,
      retry: 2,
      retryDelay: (attempt: number) => (attempt === 0 ? 1500 : 4000),
      retryOnMount: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
    })),
  });
  const editionsByTitle = new Map(
    lookupTitles.map(([title], index) => [title, editionChecks[index]]),
  );
  const candidates = groupDeals(
    filtered.map((deal) => {
      if (steamIdentity(deal)) return deal;
      const check = editionsByTitle.get(normalizeEditionTitle(deal.title));
      if (!check) return deal;
      return {
        ...deal,
        ...(check.isFetching
          ? { steamLookupStatus: "pending" as const }
          : check.isError
            ? {
                steamLookupStatus: "failed" as const,
                // Still queued at Steam is not a failure: say so.
                steamLookupStalled: check.error.message === STILL_QUEUED,
              }
            : check.data),
      };
    }),
  );
  // Only request quotes the server could not finish within its reveal budget.
  const missed = new Map(
    candidates.flatMap(({ deal }) => {
      const identity = steamIdentity(deal);
      return identity &&
        deal.storeId !== "1" &&
        !isSavedDeal(deal) &&
        !attachedSteamQuote(deal)
        ? [[identity.key, identity] as const]
        : [];
    }),
  );
  const baseIds = [...missed.values()]
    .filter(({ packageId }) => packageId == null)
    .map(({ appId }) => appId)
    .sort((a, b) => a - b);
  const steamBatches = [
    ...Array.from({ length: Math.ceil(baseIds.length / 60) }, (_, index) => ({
      steamAppIds: baseIds.slice(index * 60, (index + 1) * 60),
      packageId: undefined,
    })),
    ...[...missed.values()].flatMap(({ appId, packageId }) =>
      packageId == null ? [] : [{ steamAppIds: [appId], packageId }],
    ),
  ];
  const steamChecks = useQueries({
    queries: steamBatches.map((input) =>
      trpc.backlog.getSteamPrices.queryOptions(input, {
        retry: false,
        staleTime: steamQuoteMaxAge,
        ...priceRefetchOptions,
        ...steamQuotesExpiryOptions,
      }),
    ),
  });
  const lateQuotes = new Map<string, SteamQuote>();
  const lateUnavailable = new Set<string>();
  steamChecks.forEach((check, index) => {
    const batch = steamBatches[index];
    if (!batch) return;
    for (const id of batch.steamAppIds) {
      const key =
        batch.packageId == null ? `app-${id}` : `sub-${batch.packageId}`;
      const quote = check.data?.[id];
      if (quote && !check.isError) lateQuotes.set(key, quote);
      else if (check.isError || (check.isSuccess && !quote))
        lateUnavailable.add(key);
    }
  });

  const [retries, setRetries] = useState<{
    filters: Filters;
    quotes: Record<string, SteamQuote | "checking" | "unavailable">;
  }>();
  const retryQuotes = retries?.filters === filters ? retries.quotes : {};
  function retrySteam({
    appId,
    packageId,
    key,
  }: NonNullable<ReturnType<typeof steamIdentity>>) {
    function update(quote: SteamQuote | "checking" | "unavailable") {
      setRetries((current) =>
        quote !== "checking" && current?.filters !== filters
          ? current
          : {
              filters,
              quotes: {
                ...(current?.filters === filters ? current.quotes : {}),
                [key]: quote,
              },
            },
      );
    }
    update("checking");
    void queryClient
      .fetchQuery(
        trpc.backlog.getSteamPrices.queryOptions(
          { steamAppIds: [appId], packageId },
          { retry: false, staleTime: 0 },
        ),
      )
      .then(
        (prices) => update(prices[appId] ?? "unavailable"),
        () => update("unavailable"),
      );
  }

  const comparedDeals = candidates.map(
    (group): ComparedDeal & { quote?: SteamQuote } => {
      const identity = steamIdentity(group.deal);
      const retry = identity ? retryQuotes[identity.key] : undefined;
      const automatic =
        attachedSteamQuote(group.deal) ??
        (identity ? lateQuotes.get(identity.key) : undefined);
      const quote =
        typeof retry === "object" &&
        (!automatic || retry.checkedAt >= automatic.checkedAt)
          ? retry
          : automatic;
      const comparison = dealComparison(group.deal, quote, now);
      const status = isSavedDeal(group.deal)
        ? null
        : typeof retry === "string"
          ? retry
          : identity && lateUnavailable.has(identity.key) && !quote
            ? "unavailable"
            : null;
      return {
        ...group,
        comparison: status
          ? { kind: status, winner: comparison.winner }
          : comparison,
        quote,
        retrySteam: connection.online
          ? identity
            ? () => retrySteam(identity)
            : editionsByTitle.has(normalizeEditionTitle(group.deal.title))
              ? () => {
                  void editionsByTitle
                    .get(normalizeEditionTitle(group.deal.title))
                    ?.refetch();
                }
              : undefined
          : undefined,
      };
    },
  );
  // Withdraw a saving the moment either of its reads expires, not at the
  // next 30 s tick.
  const nextExpiry = Math.min(
    ...comparedDeals.flatMap(({ comparison, deal, quote }) => {
      if (steamFallback && !isSavedDeal(deal) && deal.checkedAt != null)
        return [deal.checkedAt + steamQuoteMaxAge];
      if (!hasSteamComparison(comparison) || !quote) return [];
      const at =
        Math.min(deal.checkedAt ?? quote.checkedAt, quote.checkedAt) +
        steamQuoteMaxAge;
      return at > now ? [at] : [];
    }),
  );
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, nextExpiry - Date.now()) + 20,
    );
    return () => window.clearTimeout(timer);
  }, [nextExpiry]);
  const comparing =
    steamChecks.some((check) => check.isFetching) ||
    editionChecks.some((check) => check.isFetching);
  const resultsReady =
    ready && !deals.isPending && !isLoading && candidates.length > 0;
  const [graceExpiredFor, setGraceExpiredFor] = useState<Filters>();
  useEffect(() => {
    if (!resultsReady || !comparing) return;
    const timer = window.setTimeout(() => setGraceExpiredFor(filters), 1500);
    return () => window.clearTimeout(timer);
  }, [resultsReady, comparing, filters]);
  const [interactedFor, setInteractedFor] = useState<Filters>();
  useEffect(() => {
    const interact = () => setInteractedFor(filters);
    const events = ["scroll", "pointerdown", "keydown"] as const;
    for (const event of events)
      window.addEventListener(event, interact, {
        capture: true,
        passive: true,
        once: true,
      });
    return () => {
      for (const event of events)
        window.removeEventListener(event, interact, true);
    };
  }, [filters]);
  const [reveal, setReveal] = useState<{
    filters: Filters;
    coverage: typeof coverage;
    placements: DealPlacement[];
    latePending: boolean;
    rowMoves: number;
  }>();
  const current =
    reveal?.filters === filters && reveal.coverage === coverage
      ? reveal
      : undefined;
  const held = current?.placements ?? [];
  const heldKeys = new Set<string>();
  // A late identity can rename or merge groups; keep the first visible slot.
  const migrated = held.flatMap((placement) => {
    const match = comparedDeals.some(({ key }) => key === placement.key)
      ? undefined
      : comparedDeals.find(({ deal }) => deal.id === placement.offerId);
    const next = match ? { ...placement, key: match.key } : placement;
    if (heldKeys.has(next.key)) return [];
    heldKeys.add(next.key);
    return [next];
  });
  const previous =
    migrated.length !== held.length ||
    migrated.some((placement, index) => placement !== held[index])
      ? migrated
      : held;
  const awaitingSteam =
    resultsReady &&
    !previous.length &&
    bestDeals &&
    comparing &&
    graceExpiredFor !== filters &&
    !comparedDeals.some(({ comparison }) => hasSteamComparison(comparison));

  const limit = widePool
    ? filters.pageSize * displayBatches
    : candidates.length;
  const byKey = new Map(comparedDeals.map((group) => [group.key, group]));
  const visibleKeys = new Set(previous.map(({ key }) => key));
  const ranked = bestDeals ? rankDeals(comparedDeals) : comparedDeals;
  const room = Math.max(
    0,
    limit - previous.filter(({ key }) => byKey.has(key)).length,
  );
  const newGroups = ranked
    .filter(({ key }) => !visibleKeys.has(key))
    .slice(0, room);
  let placements = newGroups.length
    ? placeDeals(newGroups, bestDeals, previous)
    : previous;
  if (bestDeals && previous.length && newGroups.length) {
    // Insert newly loaded comparisons before the unchecked tail of the ledger.
    const firstUncompared = previous.findIndex(({ key, slot }) => {
      const group = byKey.get(key);
      return slot === "row" && group && !hasSteamComparison(group.comparison);
    });
    if (firstUncompared !== -1) {
      const newCompared = newGroups.filter(({ comparison }) =>
        hasSteamComparison(comparison),
      ).length;
      const firstNew = previous.length;
      placements = [
        ...previous.slice(0, firstUncompared),
        ...placements.slice(firstNew, firstNew + newCompared),
        ...previous.slice(firstUncompared),
        ...placements.slice(firstNew + newCompared),
      ];
    }
  }
  const lateSettled = current?.latePending && !comparing;
  let rowMoves = current?.rowMoves ?? 0;
  if (bestDeals && lateSettled && interactedFor !== filters) {
    const rowKeys = new Set(
      placements.filter(({ slot }) => slot === "row").map(({ key }) => key),
    );
    const sortedRows = ranked.filter(({ key }) => rowKeys.has(key));
    let row = 0;
    const next = placements.map((placement) => {
      const rankedRow =
        placement.slot === "row" && byKey.has(placement.key)
          ? sortedRows[row++]
          : undefined;
      return rankedRow
        ? { ...placement, key: rankedRow.key, offerId: rankedRow.deal.id }
        : placement;
    });
    if (next.some(({ key }, index) => key !== placements[index]?.key)) {
      placements = next;
      rowMoves++;
    }
  }
  // The first reveal fixes the billboard and cards. Only the ledger can move.
  if (resultsReady && !awaitingSteam && (placements !== held || lateSettled))
    setReveal({
      filters,
      coverage,
      placements,
      latePending: current ? current.latePending && !lateSettled : comparing,
      rowMoves,
    });

  const groups = placements.flatMap(({ key, slot }) => {
    const group = byKey.get(key);
    return group ? [{ ...group, slot }] : [];
  });
  const moreLoaded = groups.length < candidates.length;
  const more = moreLoaded || morePages;
  const steamRedeemable = loaded.filter((deal) => deal.steamRedeemable).length;
  const loadMore = () => {
    setDisplayBatches((value) => value + 1);
    if (
      morePages &&
      (!widePool || candidates.length < filters.pageSize * (displayBatches + 1))
    )
      setBatches((value) => value + 1);
  };
  const biggest = biggestSaving(groups);
  const compared = groups.filter(({ comparison }) =>
    hasSteamComparison(comparison),
  ).length;
  const beatSteam = groups.filter(
    ({ comparison }) => comparison.kind === "cheaper",
  ).length;
  const steamSales = groups.filter(
    ({ comparison }) => comparison.kind === "steam-offer",
  ).length;
  const hidden = loaded.length - matchingOffers.length;
  const hiddenOwnedCount = filters.hideOwned
    ? new Set(
        matchingOffers
          .map((deal) => deal.steamAppId)
          .filter((id) => id != null && owned.has(id)),
      ).size
    : 0;
  // Offers behind the games shown (after filters and hidden owned games).
  const visibleOffers = matchingOffers.filter(
    (deal) =>
      !filters.hideOwned ||
      deal.steamAppId == null ||
      !owned.has(deal.steamAppId),
  ).length;
  const moreActive =
    (filters.maxPrice !== undefined && filters.maxPrice !== 14.99) ||
    (filters.minDiscount > 0 && filters.minDiscount !== 50) ||
    !filters.hideOwned;
  const reset = () => change({ ...defaults, query: filters.query });
  const savedDate = formatDealDate(first?.data?.snapshotAt);
  const steamPricesSaved = steamFallback && loaded.some(isSavedDeal);
  const ties = groups.filter(
    ({ comparison }) => comparison.kind === "same",
  ).length;
  const steamCheaper = compared - beatSteam - ties;
  const comparisonCoverage = `${compared} of ${groups.length} compared`;
  const showRadar =
    !offline &&
    coverage === "stores" &&
    !deals.isError &&
    !awaitingSteam &&
    beatSteam + ties > 0;
  const reserveRadar =
    !offline &&
    coverage === "stores" &&
    !deals.isError &&
    (deals.isPending || awaitingSteam || comparing);
  const upstreamTimes = groups.flatMap(({ deal, quote }) =>
    isSavedDeal(deal)
      ? []
      : [deal.checkedAt, quote?.checkedAt].filter((time) => time != null),
  );
  const checkedAt = upstreamTimes.length
    ? Math.min(...upstreamTimes)
    : undefined;
  const deepestCuts =
    steamFallback || cached
      ? [...groups]
          .filter(({ deal }) => deal.savingsPercent >= 1 && deal.steamAppId)
          .sort((a, b) => b.deal.savingsPercent - a.deal.savingsPercent)
          .slice(0, 3)
      : [];
  return (
    <main className="page-shell deals-page">
      <PageHeading
        title="Deals"
        stat={
          cached && !offline ? (
            <span className="deals-stat-coverage">
              {savedDate ? `Saved ${savedDate}` : "Saved offers"} · stores not
              responding
            </span>
          ) : steamFallback && !offline ? (
            <span className="deals-stat-coverage">
              {/* The status block names the list; this says what's missing. */}
              {steamPricesSaved
                ? "Saved Steam prices · other stores unreachable"
                : "Other stores unreachable"}
            </span>
          ) : groups.length &&
            !offline &&
            !cached &&
            !deals.isError &&
            !awaitingSteam ? (
            <span className="deals-stat-coverage">
              <strong>{beatSteam}</strong> beat Steam · {comparisonCoverage}
            </span>
          ) : null
        }
        visual={
          showRadar ? (
            <PriceRadar
              groups={groups}
              beatSteam={beatSteam}
              comparisonCoverage={comparisonCoverage}
              steamSales={steamSales}
              ties={ties}
              steamCheaper={steamCheaper}
              cantCompare={groups.length - compared - steamSales}
              biggest={biggest}
            />
          ) : cached && !offline ? (
            <div className="deals-fallback-status">
              <p className="deals-fallback-label">Saved offers</p>
              <p>
                {plural(groups.length, "game")} ·{" "}
                {savedDate ? `saved ${savedDate}` : "saved earlier"}
              </p>
              {deepestCuts.length > 0 && (
                <ul
                  className="deals-fallback-cuts"
                  data-caption={`Biggest saved discounts${savedDate ? ` · ${savedDate}` : ""}`}
                  aria-label="Biggest saved discounts"
                >
                  {deepestCuts.map(({ deal }) => (
                    <li key={deal.id}>
                      <a href={`#${offerAnchor(deal)}`}>
                        <GameArt appId={deal.steamAppId} title={deal.title} />
                        <span className="deals-fallback-cut">
                          {deal.cheapestPrice === 0
                            ? "Free"
                            : `−${Math.round(deal.savingsPercent)}% saved`}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : steamFallback && !offline && groups.length > 0 ? (
            // The radar has nothing to compare; say what this page is now.
            <div className="deals-fallback-status">
              {/* A title search returns full-price matches too, so it's
                  "Steam prices" and "search results", not sales. The toolbar
                  has the check time; once is enough. */}
              <p className="deals-fallback-label">
                {filters.query ? "Steam prices" : "Steam sales"}
              </p>
              <p>
                {filters.query
                  ? plural(groups.length, "search result")
                  : `${plural(groups.length, "game")} on sale`}
              </p>
              <p>
                Other stores ·{" "}
                {dealsPausedUntil
                  ? nextCheckLabel(dealsPausedUntil)
                  : "not responding"}
              </p>
              {!filters.query && deepestCuts.length > 0 && (
                // The deepest cuts, as a visual anchor in the radar's space.
                <ul
                  className="deals-fallback-cuts"
                  data-caption="Deepest Steam cuts"
                  aria-label="Deepest Steam cuts"
                >
                  {deepestCuts.map(({ deal }) => (
                    <li key={deal.id}>
                      <a href={`#${offerAnchor(deal)}`}>
                        <GameArt appId={deal.steamAppId} title={deal.title} />
                        <span className="deals-fallback-cut">
                          −{Math.round(deal.savingsPercent)}%
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : reserveRadar ? (
            <div className="deals-radar-space" aria-hidden="true" />
          ) : undefined
        }
      >
        Compare PC game prices across Steam and other stores.
      </PageHeading>
      <section
        data-reveal
        aria-label="Search and filter deals"
        className="deal-toolbar"
      >
        <form
          className="deal-search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            change({ query: search.trim() });
          }}
        >
          <label className="sr-only" htmlFor="deal-search">
            Search game deals
          </label>
          <input
            className="form-control min-w-0 flex-1"
            id="deal-search"
            type="search"
            data-testid="deal-search-input"
            placeholder="Search deals by title…"
            maxLength={200}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              if (!event.target.value && filters.query) change({ query: "" });
            }}
          />
          <button className="action" type="submit">
            Search
          </button>
        </form>
        <div className="filter-row">
          <div
            role="group"
            aria-label="Quick filters"
            className="chip-scroller deal-preset-scroller"
          >
            <button
              className="filter-pill"
              aria-pressed={!active}
              onClick={reset}
            >
              All deals
            </button>
            <button
              className="filter-pill"
              aria-pressed={filters.maxPrice === 14.99}
              onClick={() =>
                change({
                  maxPrice: filters.maxPrice === 14.99 ? undefined : 14.99,
                })
              }
            >
              Under $15
            </button>
            <button
              className="filter-pill"
              aria-pressed={filters.minDiscount === 50}
              onClick={() =>
                change({ minDiscount: filters.minDiscount === 50 ? 0 : 50 })
              }
            >
              50%+ off
            </button>
            <button
              className="filter-pill"
              aria-pressed={filters.steamOnly}
              onClick={() => change({ steamOnly: !filters.steamOnly })}
            >
              Activates on Steam
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {steamFallback ? (
              // As narrow as the Stores picker it replaces, so the toolbar
              // keeps its rows when the page falls back to Steam.
              <p className="store-picker-static">
                Stores
                {/* As wide as "Stores · All": a longer label wrapped the
                    toolbar onto another row at 768px. */}
                <span className="picker-value">Steam</span>
                <span className="sr-only">
                  {" "}
                  only, until other stores respond
                </span>
              </p>
            ) : (
              <details
                className="popover-picker store-picker"
                onKeyDown={closeOnEscape}
              >
                <summary>
                  Stores
                  <span className="picker-value">
                    {filters.storeIds.length
                      ? `${filters.storeIds.length} selected`
                      : "All"}
                  </span>
                </summary>
                <fieldset>
                  <legend className="sr-only">Buy from</legend>
                  <div className="flex justify-between gap-4">
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => change({ storeIds: [] })}
                    >
                      All stores
                    </button>
                    <button
                      type="button"
                      className="text-link"
                      onClick={(event) => {
                        const picker = event.currentTarget.closest("details");
                        if (picker) {
                          picker.open = false;
                          picker.querySelector("summary")?.focus();
                        }
                      }}
                    >
                      Done
                    </button>
                  </div>
                  {Object.entries(storeNames).map(([id, name]) => (
                    <label key={id}>
                      <input
                        type="checkbox"
                        aria-label={`${name} store`}
                        checked={filters.storeIds.includes(id)}
                        onChange={(event) =>
                          change({
                            storeIds: event.target.checked
                              ? [...filters.storeIds, id]
                              : filters.storeIds.filter(
                                  (value) => value !== id,
                                ),
                          })
                        }
                      />
                      {name}
                    </label>
                  ))}
                </fieldset>
              </details>
            )}
            <details
              className="popover-picker more-filters"
              onKeyDown={closeOnEscape}
            >
              <summary>
                More filters
                {moreActive && <span className="picker-value">On</span>}
              </summary>
              <fieldset>
                <legend className="sr-only">More filters</legend>
                <label className="field-label">
                  Maximum price
                  <select
                    className="form-control mt-2 w-full"
                    value={filters.maxPrice ?? ""}
                    onChange={(event) =>
                      change({
                        maxPrice:
                          event.target.value === ""
                            ? undefined
                            : Number(event.target.value),
                      })
                    }
                  >
                    {[
                      ["", "Any price"],
                      ["0", "Free"],
                      ["5", "$5"],
                      ["10", "$10"],
                      ["14.99", "$15"],
                      ["20", "$20"],
                      ["30", "$30"],
                      ["50", "$50"],
                      ["100", "$100"],
                    ].map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field-label">
                  Minimum discount
                  <select
                    className="form-control mt-2 w-full"
                    value={filters.minDiscount}
                    onChange={(event) =>
                      change({ minDiscount: Number(event.target.value) })
                    }
                  >
                    {[0, 25, 50, 75].map((value) => (
                      <option key={value} value={value}>
                        {value ? `${value}% off` : "Any discount"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={filters.hideOwned}
                    onChange={(event) =>
                      change({ hideOwned: event.target.checked })
                    }
                  />
                  Hide games I already own
                </label>
              </fieldset>
            </details>
            {active && (
              <button className="quiet-button" onClick={reset}>
                Reset filters
              </button>
            )}
          </div>
        </div>
      </section>
      <WishlistOnSale storesOut={steamFallback || cached} />
      <section data-reveal className="space-y-5" aria-busy={fetching}>
        <div className="section-heading">
          <div>
            <h2>
              {filters.query ? `Results for “${filters.query}”` : "Top deals"}
            </h2>
            <p className="result-count" aria-live="polite">
              {offline
                ? "Waiting for a connection"
                : deals.isPending
                  ? "Finding offers…"
                  : `${plural(groups.length, "game")}${
                      // "from N offers" only when several stores' offers are
                      // grouped; one offer per game (e.g. Steam-only) is noise.
                      visibleOffers > groups.length
                        ? ` from ${plural(visibleOffers, "offer")}`
                        : ""
                    }${hidden ? ` · ${hidden} hidden by your filters` : ""}`}
              {!offline && !deals.isPending && hiddenOwnedCount > 0 && (
                <>
                  {" · "}
                  {hiddenOwnedCount} you own{" "}
                  {hiddenOwnedCount === 1 ? "is" : "are"} hidden{" · "}
                  <button
                    type="button"
                    className="text-link deals-inline-action"
                    onClick={() => change({ hideOwned: false })}
                  >
                    Show
                  </button>
                </>
              )}
            </p>
            <p
              className={cn(
                "prices-checked",
                groups.length === 0 && "invisible",
              )}
            >
              {checkedAt == null
                ? "Prices in USD"
                : `Prices ${checkedAgo(checkedAt, now)} · USD`}
            </p>
          </div>
          <div className="deal-sort flex flex-wrap items-center gap-3">
            <label className="inline-select">
              Sort
              <select
                className="form-control"
                aria-label="Sort deals"
                value={filters.sort}
                onChange={(event) =>
                  change({ sort: event.target.value as Filters["sort"] })
                }
              >
                {[
                  ["deals", "Best deals"],
                  ["price", "Lowest price"],
                  ["savings", "Biggest discount"],
                  ["title", "Title A–Z"],
                  ["recent", "Newest offers"],
                ].map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-select">
              Show
              <select
                className="form-control"
                aria-label="Offers per page"
                value={filters.pageSize}
                onChange={(event) =>
                  change({ pageSize: Number(event.target.value) })
                }
              >
                {[12, 24, 60].map((size) => (
                  <option key={size} value={size}>
                    {size} at a time
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {offline ? (
          <div className="offline-panel" role="note">
            <p>
              <strong>Deals need a connection.</strong> Your library and
              wishlist still work offline; deals load as soon as you reconnect.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link className="action secondary" href="/wishlist">
                Open wishlist
              </Link>
              <Link className="action secondary" href="/library">
                Open library
              </Link>
            </div>
          </div>
        ) : steamFallback || cached ? (
          <p className="source-notice" role="note">
            {steamFallback
              ? `${
                  dealsPausedUntil
                    ? "Other stores are rate-limiting us."
                    : "Other stores are unreachable."
                } ${
                  steamPricesSaved
                    ? "Check Steam for today's price."
                    : filters.query
                      ? "Showing Steam search results."
                      : "Showing Steam's current sales."
                }`
              : savedDate && loaded.length
                ? `Live store prices didn't load. These offers were saved ${savedDate}; check the store for today's price.`
                : "Live store prices didn't load."}{" "}
            {dealsPausedUntil ? (
              // A retry can't reach them before then; say when we'll ask.
              // At ≥900px the status block above already says it.
              <span className="deals-banner-next">
                {nextCheckSentence(dealsPausedUntil)}
              </span>
            ) : (
              <button
                type="button"
                className="text-link deals-inline-action"
                onClick={deals.refetch}
              >
                Try again
              </button>
            )}
          </p>
        ) : deals.isError && groups.length > 0 ? (
          <p className="source-notice" role="alert">
            Couldn’t refresh store prices.{" "}
            <button className="text-link" onClick={deals.refetch}>
              Try again
            </button>
          </p>
        ) : null}
        {offline && !groups.length ? null : !ready ||
          isLoading ||
          deals.isPending ||
          awaitingSteam ? (
          <p role="status">
            {awaitingSteam ? "Comparing with Steam…" : "Loading deals…"}
          </p>
        ) : deals.isError && !groups.length ? (
          <p role="alert">
            Couldn’t load deals.{" "}
            <button className="text-link" onClick={deals.refetch}>
              Try again
            </button>
          </p>
        ) : filtered.length ? (
          <DealCards
            groups={groups}
            coverage={coverage}
            savedDate={savedDate}
            now={now}
            rowMoves={rowMoves}
            groupUncompared={bestDeals && !offline && coverage === "stores"}
            biggest={biggest}
            steamOnlyAction={
              !filters.steamOnly &&
              !offline &&
              coverage === "stores" &&
              steamRedeemable > 0
                ? {
                    count: steamRedeemable,
                    onClick: () => change({ steamOnly: true }),
                  }
                : undefined
            }
          />
        ) : (cached && !loaded.length) ||
          (skipStoreFilter &&
            unfilteredSteam.data?.coverage !== "steam") ? null : (
          <div className="empty-state space-y-3">
            <EmptyArt name="deals" />
            <p>
              {loaded.length
                ? "None of the offers loaded so far match your filters."
                : steamFallback
                  ? "No Steam offers match your filters."
                  : filters.query
                    ? `No store has a deal on “${filters.query}”${active ? " with these filters" : ""} right now.`
                    : "No offers found."}
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              {filters.query && (
                // Not on sale isn't the same as not existing: track it anyway.
                <AddGameButton
                  secondary
                  label="Find it on Steam to track"
                  initialQuery={filters.query}
                />
              )}
              {more && (
                <button className="text-link" onClick={loadMore}>
                  Search more offers
                </button>
              )}
              {active && (
                <button className="text-link" onClick={reset}>
                  Reset filters
                </button>
              )}
            </div>
          </div>
        )}
        {failedBatch > 0 && (
          <p role="alert" className="text-center">
            Couldn’t load more deals.{" "}
            <button
              className="text-link"
              onClick={() => void pages[failedBatch]?.refetch()}
            >
              Try again
            </button>
          </p>
        )}
        {!offline &&
          (more || (fetching && batches > 1)) &&
          filtered.length > 0 && (
            <div className="load-more">
              <button
                className="action secondary"
                disabled={fetching}
                onClick={loadMore}
              >
                {fetching ? "Loading…" : "Load more deals"}
              </button>
            </div>
          )}
      </section>
    </main>
  );
}
