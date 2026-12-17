"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { cn } from "@acme/ui";
import { isRiotGame, purchaseStoreFromDeal, toCents } from "@acme/validators";

import type { BacklogItem } from "~/components/backlog-provider";
import type { Prices } from "~/components/price-ui";
import { AddGameButton } from "~/components/add-game";
import { useBacklog } from "~/components/backlog-provider";
import { EmptyArt } from "~/components/empty-art";
import {
  GameArt,
  GameLink,
  OwnPrompt,
  PageHeading,
  plural,
  price,
  PriceField,
  RemoveGameButton,
  SampleTag,
} from "~/components/game-ui";
import { GuestBanner } from "~/components/guest-banner";
import { useWishlistPriceChart } from "~/components/price-chart";
import {
  AlertBadge,
  bestOffer,
  lastChecked,
  LegacyWatchNotice,
  lowQualifier,
  nextCheckLabel,
  ONLY_STEAM,
  otherStoresPausedUntil,
  priceLabel,
  PriceTrack,
  steamDelta,
  targetGap,
  useRelativeTime,
  useWishlistPrices,
  watchTitle,
} from "~/components/price-ui";
import { TargetCells } from "~/components/target-cells";
import { recordEdit, useLatestEdit } from "~/components/target-edits";

const historicalLowMonth = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function WatchCard({
  row: {
    item,
    prices,
    state,
    alert,
    free,
    hasTarget,
    buyNow,
    checkedAt,
    retry,
    retrying,
  },
  now,
  pagePricesUnavailable,
  pageCoverage,
  offline,
  pausedUntil,
  observedLow,
  onOwned,
  moveBusy,
}: {
  row: ReturnType<typeof useWishlistPrices>["rows"][number];
  now: number;
  pagePricesUnavailable: boolean;
  /**
   * The page already states this card's coverage (every card is Steam-only,
   * or none could be checked): the card doesn't repeat it or its retry.
   */
  pageCoverage: boolean;
  offline: boolean;
  /** Other stores are paused after a rate limit until then (epoch ms). */
  pausedUntil: number | null;
  observedLow?: ReturnType<typeof useWishlistPriceChart>["observedLow"];
  onOwned: (item: BacklogItem, prices: Prices | undefined) => void;
  /** Another move is in flight; one at a time keeps the panel coherent. */
  moveBusy: boolean;
}) {
  const pending = state === "checking";
  const delta = steamDelta(prices, state, now);
  const [editing, setEditing] = useState(false);
  const { save } = useBacklog();
  // A save result shows until either editor (this card or the price watch)
  // completes another save for the game (see target-edits).
  const [message, setMessage] = useState<{ text: string; edit: number }>();
  const latestEdit = useLatestEdit(item.steamAppId);
  const [saving, setSaving] = useState(false);
  const offer = bestOffer(prices);
  const verified = state === "live" || state === "steam-only";
  const showHistory = pending || verified;
  // Only when the other stores were actually checked (live) and had nothing.
  const onlySteam =
    delta === ONLY_STEAM ||
    (state === "live" && offer?.stores === 1 && offer.store === "Steam");
  const source =
    state === "cached" && prices
      ? lastChecked(checkedAt)
      : onlySteam
        ? ONLY_STEAM
        : offer
          ? state === "steam-only"
            ? pageCoverage
              ? `at ${offer.store}`
              : `at ${offer.store} · Other stores couldn’t be checked`
            : `at ${offer.store} · ${plural(offer.stores, "store")} compared`
          : null;
  const cardRetry = (
    <button
      type="button"
      className="text-link pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center pointer-coarse:py-0"
      aria-label={`Try again for ${watchTitle(item, prices)}`}
      disabled={retrying}
      onClick={() => void retry()}
    >
      Try again
    </button>
  );
  const savedTarget = item.targetPrice !== undefined ? "Target saved" : null;
  const steamTargetVerdict = state === "steam-only" && hasTarget && !free;
  const decision =
    state === "unavailable"
      ? pagePricesUnavailable
        ? (savedTarget ?? "No target set")
        : ["No price for this game", savedTarget].filter(Boolean).join(" · ")
      : targetGap(item, prices, state, alert);
  async function update(change: Partial<BacklogItem>, done: string) {
    setSaving(true);
    try {
      await save({
        steamAppId: item.steamAppId,
        title: item.title,
        isOwned: false,
        ...change,
      });
      setMessage({
        text: done,
        // A target it commits settles a matching draft in the price watch.
        edit: recordEdit(
          item.steamAppId,
          "targetPrice" in change
            ? {
                cents:
                  change.targetPrice === undefined
                    ? undefined
                    : toCents(change.targetPrice),
              }
            : undefined,
        ),
      });
      return true;
    } catch {
      setMessage({
        text: "Couldn’t save. Please try again.",
        edit: recordEdit(item.steamAppId),
      });
      return false;
    } finally {
      setSaving(false);
    }
  }
  return (
    <article
      className="game-card watch-card"
      aria-busy={pending || saving}
      data-price-watch
      data-free={free || undefined}
    >
      <GameArt appId={item.steamAppId} title={item.title} />
      <div className="card-body">
        <div className="watch-heading">
          <div className="card-heading">
            <h2 className="card-title">
              <Link href={`/game/${item.steamAppId}`}>
                {watchTitle(item, prices)}
              </Link>
            </h2>
            <SampleTag item={item} />
          </div>
          <LegacyWatchNotice item={item} prices={prices} />
        </div>
        <div className="watch-price-group">
          <div
            className="watch-current"
            // No price to show: one line across the row, no empty cells.
            data-missing={(!offer && !pending) || undefined}
          >
            <span className="sr-only">{priceLabel(state)}</span>
            <p className="watch-current-price">
              {pending ? (
                <span
                  className="watch-skeleton watch-skeleton-price"
                  aria-hidden="true"
                />
              ) : offer ? (
                price(offer.price)
              ) : (
                // A dash alone reads as a broken card.
                <span className="watch-price-missing">
                  {offline
                    ? "Offline · price unavailable"
                    : "Price unavailable"}
                </span>
              )}
            </p>
            <p className="watch-source" role="status">
              {pending ? (
                <span className="w-full">
                  <span className="sr-only">Checking prices…</span>
                  <span
                    className="watch-skeleton watch-skeleton-store"
                    aria-hidden="true"
                  />
                  <span
                    className="watch-skeleton watch-skeleton-freshness"
                    aria-hidden="true"
                  />
                </span>
              ) : offline && !offer ? null : !offer &&
                state === "unavailable" ? (
                // The page says it once when no game could be checked; a
                // single failed game gets its own next step.
                pageCoverage ? null : (
                  <span>Stores didn’t respond · {cardRetry}</span>
                )
              ) : state === "steam-only" && !pageCoverage ? (
                <span>
                  {source} ·{" "}
                  {pausedUntil ? nextCheckLabel(pausedUntil) : cardRetry}
                </span>
              ) : (
                source
              )}
            </p>
          </div>
          <p
            className="watch-steam-comparison"
            hidden={onlySteam || state === "steam-only" || (!offer && !pending)}
          >
            {pending ? (
              <span
                className="watch-skeleton watch-skeleton-comparison"
                aria-hidden="true"
              />
            ) : state === "live" && offer && !onlySteam ? (
              (delta ?? "No live Steam comparison")
            ) : null}
          </p>
        </div>
        {(pending || decision) && (
          <p className="gap-line watch-decision">
            <AlertBadge state={state} alert={alert} hasTarget={hasTarget}>
              {steamTargetVerdict ? undefined : (decision ?? undefined)}
            </AlertBadge>
          </p>
        )}
        <dl className="price-pair watch-secondary">
          <div data-field="target" hidden={free}>
            <dt>Your target</dt>
            <dd
              className="watch-secondary-value"
              title={
                item.targetPrice === undefined
                  ? "No target: flagged at its lowest ever price"
                  : undefined
              }
            >
              <span>
                {item.targetPrice === undefined
                  ? "None"
                  : price(item.targetPrice)}
              </span>
            </dd>
            <dd className="watch-target-action">
              <button
                type="button"
                className="quiet-button target-edit"
                aria-expanded={editing}
                aria-label={`Edit target price for ${item.title}`}
                onClick={() => setEditing((value) => !value)}
              >
                {editing
                  ? "Done"
                  : item.targetPrice === undefined
                    ? "Set target"
                    : "Edit target"}
              </button>
            </dd>
          </div>
          {showHistory && (
            <div>
              <dt>
                {/* Neutral while loading: it may settle as recorded or seen. */}
                {pending
                  ? "Lowest"
                  : prices?.historicalLowSource === "catalog"
                    ? "Lowest recorded"
                    : prices?.historicalLow == null && observedLow
                      ? "Lowest seen"
                      : "Lowest ever"}
              </dt>
              <dd className="watch-secondary-value">
                {pending ? (
                  <span
                    className="watch-skeleton watch-skeleton-value"
                    aria-hidden="true"
                  />
                ) : prices?.historicalLow == null ? (
                  observedLow ? (
                    <>
                      {price(observedLow.price)}
                      <span className="watch-history-note">
                        {" "}
                        · since {observedLow.since}
                      </span>
                    </>
                  ) : (
                    "Not known yet"
                  )
                ) : (
                  <>
                    {price(prices.historicalLow)}
                    {prices.historicalLowSource === "cheapshark" &&
                      prices.historicalLowDate && (
                        <span className="watch-history-note">
                          {" "}
                          ·{" "}
                          {historicalLowMonth.format(
                            Date.parse(prices.historicalLowDate),
                          )}
                        </span>
                      )}
                    {prices.historicalLowSource === "catalog" && (
                      // Dated, as on game detail: "· saved Oct 29", never a
                      // bare "· saved" that reads like "you saved".
                      <span className="watch-history-note">
                        {" "}
                        · {lowQualifier(prices)}
                      </span>
                    )}
                  </>
                )}
              </dd>
            </div>
          )}
        </dl>
        {/* Always mounted: a failed check leaves it empty rather than pulling
            the actions up under the reader's pointer. */}
        <div className="watch-track-slot">
          {!offer && !pending ? (
            // No price: the target-only track keeps the reserved space
            // meaningful, and nothing moves when prices return.
            <PriceTrack
              current={null}
              target={free ? undefined : item.targetPrice}
              low={null}
            />
          ) : !showHistory ? null : pending ? (
            <div className="watch-track-placeholder" aria-hidden="true">
              <span className="watch-skeleton watch-skeleton-rail" />
              <span className="watch-skeleton watch-skeleton-legend" />
            </div>
          ) : offer?.price != null ? (
            <PriceTrack
              current={offer.price}
              target={free ? undefined : item.targetPrice}
              low={
                prices?.historicalLowSource === "cheapshark"
                  ? prices.historicalLow
                  : null
              }
            />
          ) : null}
        </div>
        {editing && !free && (
          <PriceField
            label="Target price"
            ariaLabel={`Target price for ${item.title}`}
            value={item.targetPrice}
            hint="Leave blank to be flagged only at its lowest ever price."
            onSave={async (targetPrice) => {
              await update(
                { targetPrice },
                targetPrice === undefined ? "Target cleared." : "Target saved.",
              );
            }}
          />
        )}
        <div className="card-actions watch-actions">
          {offer && !pending ? (
            <a
              className={
                buyNow ? "action watch-buy" : "action watch-buy secondary"
              }
              href={offer.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="watch-buy-label">
                {state === "cached"
                  ? "Check price at"
                  : offer.price === 0
                    ? "Get it free at"
                    : "Buy at"}{" "}
                {offer.store}
              </span>
              <span aria-hidden="true">↗</span>
            </a>
          ) : (
            pending && (
              <span className="watch-buy-placeholder" aria-hidden="true">
                Checking stores…
              </span>
            )
          )}
          <button
            className={cn(
              "action secondary",
              !offer && !pending && "col-span-full",
            )}
            disabled={saving || moveBusy}
            data-own-button={item.steamAppId}
            onClick={() => onOwned(item, verified ? prices : undefined)}
          >
            I own this
          </button>
        </div>
        <div className="card-links">
          <GameLink steamAppId={item.steamAppId} />
          <RemoveGameButton steamAppId={item.steamAppId} title={item.title} />
        </div>
        <p role="status" className="save-feedback">
          {message?.edit === latestEdit ? message.text : ""}
        </p>
      </div>
    </article>
  );
}

function FollowCard({
  item,
  moveBusy,
  onOwned,
}: {
  item: BacklogItem;
  moveBusy: boolean;
  onOwned: () => void;
}) {
  return (
    <article className="game-card watch-card">
      <GameArt appId={item.steamAppId} title={item.title} />
      <div className="card-body">
        <div className="watch-heading">
          <div className="card-heading">
            <h2 className="card-title">
              <Link href={`/game/${item.steamAppId}`}>{item.title}</Link>
            </h2>
            <SampleTag item={item} />
          </div>
          <p className="text-muted-foreground text-sm">Following updates</p>
        </div>
        <p className="text-sm">Free to play · Riot Client</p>
        <div className="card-actions">
          <button
            className="action secondary"
            disabled={moveBusy}
            data-own-button={item.steamAppId}
            onClick={onOwned}
          >
            Add to library
          </button>
        </div>
        <div className="card-links">
          <GameLink steamAppId={item.steamAppId} />
          <RemoveGameButton steamAppId={item.steamAppId} title={item.title} />
        </div>
      </div>
    </article>
  );
}

export default function WishlistPage() {
  const { items, isLoading, error } = useBacklog();
  const following = items.filter(
    (item) => !item.isOwned && isRiotGame(item.steamAppId),
  );
  const {
    rows,
    now,
    alerts,
    pending,
    offline,
    unchecked,
    checked,
    partial,
    checkedAt,
    refresh,
    retryIncomplete,
    refreshing,
  } = useWishlistPrices(items);
  const gauge = useWishlistPriceChart(rows, pending, offline);
  const targetsMet = alerts.filter((row) => row.alert === "TARGET_MET").length;
  const wishlist = [
    ...rows,
    ...following.map((item) => ({ item, prices: undefined })),
  ];
  const hasPriceWatches = rows.length > 0;
  const pricesUnavailable = !pending && unchecked.length === rows.length;
  const steamTargetsMet = partial.filter(
    (row) => row.alert === "TARGET_MET",
  ).length;
  const steamTargetsMissed =
    partial.length > 0 && partial.every((row) => row.hasTarget && !row.buyNow);
  const steamVerdict = steamTargetsMissed
    ? `${
        rows.length === 1
          ? "Your target wasn’t met"
          : rows.length === 2 && partial.length === 2
            ? "Neither target was met"
            : `${plural(partial.length, "target")} ${partial.length === 1 ? "wasn’t" : "weren’t"} met`
      } at Steam`
    : partial.length === rows.length
      ? "Only Steam could be checked."
      : "Only Steam could be checked for some games.";
  const lone = unchecked.length === 1 && partial.length === 0 && unchecked[0];
  const noHits =
    checked.length === rows.length
      ? "Nothing has hit your targets yet."
      : lone
        ? `No target hits among ${checked.length} of ${rows.length} games checked; ${watchTitle(lone.item, lone.prices)} couldn’t be checked.`
        : `No target hits among ${checked.length} of ${rows.length} games checked.`;
  const steamSummary = `Only Steam answered for ${partial.length} of ${rows.length} ${rows.length === 1 ? "game" : "games"}${
    steamTargetsMissed
      ? partial.length === 1
        ? "; it isn’t at your target there."
        : "; none is at your target there."
      : "."
  }`;
  const showPartial = !pending && partial.length > 0;
  const pageSteamOnly = showPartial && partial.length === rows.length;
  const pausedUntil = otherStoresPausedUntil(
    partial.map((row) => row.prices),
    now,
  );
  const retryButton = (
    <button
      type="button"
      className="text-link"
      disabled={refreshing}
      onClick={() =>
        void (unchecked.length || partial.length
          ? retryIncomplete()
          : refresh())
      }
    >
      {refreshing
        ? "Checking…"
        : pricesUnavailable || unchecked.length || partial.length
          ? "Try again"
          : "Check prices now"}
    </button>
  );
  const hideLivePrices = offline || pricesUnavailable;
  const pageRetry = pausedUntil ? (
    <span className="text-muted-foreground">{nextCheckLabel(pausedUntil)}</span>
  ) : (
    retryButton
  );
  const checkedAgo = useRelativeTime(checkedAt);
  const { save, isSample } = useBacklog();
  // Moving a game to the library is owned by the page, not the card (which
  // disappears once owned): the panel stays mounted through saving, failure,
  // retry, purchase details and Undo, and takes keyboard focus.
  const [moved, setMoved] = useState<{
    item: BacklogItem;
    prices: Prices | undefined;
    wasSample: boolean;
    status: "saving" | "done" | "error" | "undoing" | "undo-error";
  } | null>(null);
  const panel = useRef<HTMLElement>(null);
  // Always mounted (cards or empty state), so focus has a stable home.
  const results = useRef<HTMLDivElement>(null);
  // Each move/undo gets an id; stale completions are ignored.
  const transaction = useRef(0);
  const [detailsSaving, setDetailsSaving] = useState(false);
  const moveBusy =
    moved?.status === "saving" || moved?.status === "undoing" || detailsSaving;
  // Where focus should go once the next render has happened: a returned
  // card's button (which may render a moment later) or the results region.
  const focusTarget = useRef<{ appId?: number; until: number } | null>(null);
  useEffect(() => {
    const target = focusTarget.current;
    if (!target) return;
    const button =
      target.appId == null
        ? null
        : document.querySelector<HTMLElement>(
            `[data-own-button="${target.appId}"]`,
          );
    if (button) {
      button.focus();
      focusTarget.current = null;
    } else if (target.appId == null || Date.now() > target.until) {
      // No card to return to (e.g. hidden by search): use the region.
      results.current?.focus();
      focusTarget.current = null;
    }
  });
  function dismiss() {
    transaction.current += 1;
    focusTarget.current = { until: 0 };
    setMoved(null);
  }
  useEffect(() => {
    if (moved) panel.current?.focus();
  }, [moved?.item.steamAppId]); // eslint-disable-line react-hooks/exhaustive-deps
  async function moveToLibrary(item: BacklogItem, prices: Prices | undefined) {
    const next = {
      item,
      prices,
      wasSample: isSample(item.steamAppId),
    };
    const id = ++transaction.current;
    setMoved({ ...next, status: "saving" });
    try {
      await save({
        steamAppId: item.steamAppId,
        title: item.title,
        isOwned: true,
      });
      if (transaction.current === id) setMoved({ ...next, status: "done" });
    } catch {
      if (transaction.current === id) setMoved({ ...next, status: "error" });
    }
  }
  async function undoMove() {
    if (!moved) return;
    const id = ++transaction.current;
    const steamAppId = moved.item.steamAppId;
    setMoved({ ...moved, status: "undoing" });
    try {
      // Restore the wishlist entry; a sample's invented target stays dropped.
      await save({
        steamAppId: moved.item.steamAppId,
        title: moved.item.title,
        isOwned: false,
        ...(moved.wasSample ? {} : { targetPrice: moved.item.targetPrice }),
      });
      if (transaction.current !== id) return;
      // Focus the returned card's library action once it renders, or the
      // results region if a search keeps that card hidden.
      focusTarget.current = { appId: steamAppId, until: Date.now() + 1000 };
      setMoved(null);
      // If the card never renders (and nothing re-renders), still land focus.
      window.setTimeout(() => {
        if (focusTarget.current?.appId !== steamAppId) return;
        focusTarget.current = null;
        results.current?.focus();
      }, 1000);
    } catch {
      if (transaction.current === id)
        setMoved({ ...moved, status: "undo-error" });
    }
  }
  const [search, setSearch] = useState("");
  const searchField = useRef<HTMLInputElement>(null);
  const [sort, setSort] = useState("title");
  const [priceOrder, setPriceOrder] = useState(new Map<number, number>());
  const currentCents = ({ prices }: (typeof wishlist)[number]) =>
    prices?.currentPrice == null ? Infinity : toCents(prices.currentPrice);
  const distance = (row: (typeof wishlist)[number]) =>
    currentCents(row) -
    toCents(row.item.targetPrice ?? row.prices?.historicalLow ?? 0);
  const rank = (row: (typeof wishlist)[number]) => {
    if (!("state" in row)) return 3;
    return alerts.includes(row) ? 0 : row.state === "unavailable" ? 2 : 1;
  };
  function changeSort(value: string) {
    setSort(value);
    if (value === "title") return;

    // Snapshot the requested order so subsequent price checks fill the same cards.
    const sorted = [...wishlist].sort((a, b) => {
      const difference =
        value === "price"
          ? currentCents(a) - currentCents(b)
          : rank(a) - rank(b) || distance(a) - distance(b);
      return difference || a.item.title.localeCompare(b.item.title);
    });
    setPriceOrder(
      new Map(sorted.map(({ item }, index) => [item.steamAppId, index])),
    );
  }
  const position = (item: BacklogItem) =>
    sort === "title" ? 0 : (priceOrder.get(item.steamAppId) ?? wishlist.length);
  const visible = wishlist
    .filter(({ item }) =>
      item.title.toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        position(a.item) - position(b.item) ||
        a.item.title.localeCompare(b.item.title),
    );
  const alertCount = plural(alerts.length, "price alert");
  // The count features the next alert in the price watch (the first, or the
  // one after the game on show), so a player can always get back to it.
  const alertIds = alerts.map((row) => row.item.steamAppId);
  const nextAlertId =
    alertIds[
      (alertIds.indexOf(gauge.game?.steamAppId ?? -1) + 1) % alertIds.length
    ];
  const nextAlertTitle = gauge.games.find(
    (game) => game.steamAppId === nextAlertId,
  )?.title;
  const mastheadVerdict = offline
    ? "Prices refresh when you reconnect"
    : pending
      ? null
      : pricesUnavailable
        ? "Prices unavailable"
        : steamTargetsMet && steamTargetsMet === alerts.length
          ? steamTargetsMet === 1
            ? "Target met at Steam"
            : `${steamTargetsMet} targets met at Steam`
          : partial.length
            ? alerts.length
              ? alertCount
              : steamVerdict
            : !alerts.length && !checked.some((row) => row.hasTarget)
              ? null
              : unchecked.length
                ? `${targetsMet === alerts.length ? `${targetsMet} at your price` : alertCount} · ${unchecked.length} unchecked`
                : targetsMet === alerts.length
                  ? `${targetsMet} of ${checked.length} at your price`
                  : alertCount;
  return (
    <main className="page-shell wishlist-page">
      <PageHeading
        title="Wishlist"
        stat={
          hasPriceWatches ? (
            <span className="block max-sm:min-h-[2lh] md:max-lg:min-h-[2lh]">
              {mastheadVerdict &&
              !offline &&
              nextAlertId !== undefined &&
              nextAlertTitle ? (
                <button
                  type="button"
                  className="text-link"
                  aria-label={`${mastheadVerdict}: show ${nextAlertTitle} in the price watch`}
                  onClick={() => gauge.selectGame(nextAlertId)}
                >
                  {mastheadVerdict}
                </button>
              ) : (
                (mastheadVerdict ?? "\u00a0")
              )}
            </span>
          ) : null
        }
        visual={
          hasPriceWatches && (
            <TargetCells
              {...gauge}
              pending={pending && !offline}
              unavailable={pricesUnavailable || offline}
              offline={offline}
              // The summary row owns the page's one retry.
              showRetry={false}
              onRetry={() => void refresh()}
              onSaveTarget={async (steamAppId, targetPrice) => {
                const game = gauge.games.find(
                  (game) => game.steamAppId === steamAppId,
                );
                if (!game)
                  throw new Error("Game is no longer on the Wishlist.");
                await save({
                  steamAppId,
                  title: game.title,
                  isOwned: false,
                  targetPrice,
                });
              }}
            />
          )
        }
      >
        {following.length && !hasPriceWatches
          ? "Follow updates for Riot games you’ve saved."
          : "Set the price you’re willing to pay. Each time you open Gemuzu it compares stores and flags games at your target or their lowest price ever."}
      </PageHeading>
      <GuestBanner compact />
      {hasPriceWatches && offline && (
        <div className="summary-row">
          <p className="summary-line" aria-live="polite">
            You’re offline. Reconnect to check prices.
          </p>
        </div>
      )}
      {hasPriceWatches && !offline && (
        <div className="summary-row">
          <p className="summary-line" aria-live="polite">
            {pricesUnavailable
              ? "Couldn’t reach the stores just now."
              : pending
                ? "Checking prices across stores…"
                : alerts.length
                  ? `${plural(alerts.length, "game")} worth buying now.`
                  : checked.length
                    ? noHits
                    : partial.length
                      ? null
                      : refreshing
                        ? "Checking prices across stores…"
                        : "No current prices to compare yet."}
            {showPartial && (
              <>
                {(alerts.length > 0 || checked.length > 0) && " "}
                {/* Every card is Steam-only: the masthead has the verdict,
                    so this line only says what's missing and what's next. */}
                {pageSteamOnly
                  ? "Other stores couldn’t be checked"
                  : steamSummary}
                <span className="checked-at whitespace-nowrap">
                  {" · "}
                  {pageRetry}
                </span>
              </>
            )}
          </p>
          {!showPartial && (
            <p className="checked-at">
              {!pricesUnavailable &&
                checkedAt > 0 &&
                `Prices checked ${checkedAgo} · `}
              {retryButton}
            </p>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {moved && (
        <aside
          ref={panel}
          tabIndex={-1}
          className="moved-panel"
          aria-label="Moved to library"
          aria-busy={moved.status === "saving" || moved.status === "undoing"}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status">
              {moved.status === "saving" ? (
                <>
                  Moving <strong>{moved.item.title}</strong> to your library…
                </>
              ) : moved.status === "error" ? (
                <>
                  Couldn’t move <strong>{moved.item.title}</strong> to your
                  library.
                </>
              ) : moved.status === "undoing" ? (
                <>
                  Moving <strong>{moved.item.title}</strong> back to your
                  wishlist…
                </>
              ) : (
                <>
                  <strong>{moved.item.title}</strong> moved to your library.
                </>
              )}
            </p>
            <div className="flex gap-4">
              {moved.status === "error" ? (
                <button
                  className="text-link"
                  onClick={() => void moveToLibrary(moved.item, moved.prices)}
                >
                  Try again
                </button>
              ) : (
                <button
                  className="text-link"
                  disabled={
                    detailsSaving ||
                    (moved.status !== "done" && moved.status !== "undo-error")
                  }
                  onClick={() => void undoMove()}
                >
                  Undo
                </button>
              )}
              <button
                className="text-link"
                disabled={moveBusy}
                onClick={dismiss}
              >
                {moved.status === "error" ? "Dismiss" : "Done"}
              </button>
            </div>
          </div>
          {moved.status === "undo-error" && (
            <p role="alert" className="field-error">
              Couldn’t undo. Please try again.
            </p>
          )}
          {!isRiotGame(moved.item.steamAppId) &&
            (moved.status === "done" || moved.status === "undo-error") && (
              <OwnPrompt
                steamAppId={moved.item.steamAppId}
                title={moved.item.title}
                onPendingChange={setDetailsSaving}
                paid={moved.prices?.currentPrice}
                store={
                  moved.prices?.deals[0]
                    ? purchaseStoreFromDeal(moved.prices.deals[0].storeID)
                    : undefined
                }
              />
            )}
        </aside>
      )}
      {wishlist.length > 0 && (
        <div className="collection-search">
          <input
            type="search"
            ref={searchField}
            name="wishlist-search"
            autoComplete="off"
            spellCheck={false}
            aria-label="Find in your wishlist"
            disabled={isLoading}
            className="form-control w-full"
            placeholder="Find in your wishlist…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {hasPriceWatches && (
            <select
              className="form-control"
              aria-label="Sort wishlist"
              value={sort}
              disabled={isLoading}
              onChange={(event) => changeSort(event.target.value)}
            >
              <option value="title">Title A–Z</option>
              <option value="alerts" disabled={pending}>
                Best to buy first
              </option>
              <option value="price" disabled={pending}>
                Lowest price
              </option>
            </select>
          )}
        </div>
      )}
      <div
        ref={results}
        tabIndex={-1}
        role="region"
        aria-label="Wishlist results"
        className="outline-none"
      >
        {isLoading ? (
          <p role="status">Loading your wishlist…</p>
        ) : visible.length ? (
          <section aria-label="Saved games" className="card-grid">
            {visible.map((row) =>
              "state" in row ? (
                <WatchCard
                  key={row.item.steamAppId}
                  row={row}
                  now={now}
                  pagePricesUnavailable={hideLivePrices}
                  pageCoverage={
                    offline ||
                    (row.state === "steam-only" && pageSteamOnly) ||
                    (row.state === "unavailable" && pricesUnavailable)
                  }
                  offline={offline}
                  pausedUntil={pausedUntil}
                  observedLow={
                    gauge.game?.steamAppId === row.item.steamAppId
                      ? gauge.observedLow
                      : undefined
                  }
                  moveBusy={moveBusy}
                  onOwned={(owned, ownedPrices) =>
                    void moveToLibrary(owned, ownedPrices)
                  }
                />
              ) : (
                <FollowCard
                  key={row.item.steamAppId}
                  item={row.item}
                  moveBusy={moveBusy}
                  onOwned={() => void moveToLibrary(row.item, undefined)}
                />
              ),
            )}
          </section>
        ) : wishlist.length ? (
          <div className="empty-state">
            <p role="status">No games match your search.</p>
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setSearch("");
                searchField.current?.focus();
              }}
            >
              Show all games
            </button>
          </div>
        ) : (
          <div className="empty-state space-y-4">
            <EmptyArt name="wishlist" />
            <p>
              Your wishlist is empty. Add a game to compare its price across
              stores and get flagged when it drops.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <AddGameButton />
              <Link className="action secondary" href="/deals">
                Browse deals
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
