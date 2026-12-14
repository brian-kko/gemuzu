"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";

import { cn } from "@acme/ui";
import { storeNames, toCents } from "@acme/validators";

import type { BacklogItem } from "~/components/backlog-provider";
import { AddGameButton } from "~/components/add-game";
import { useBacklog } from "~/components/backlog-provider";
import { canLaunch, followedGames } from "~/components/collection";
import { EmptyArt } from "~/components/empty-art";
import {
  CoverArt,
  GameArt,
  LaunchLink,
  libraryHero,
  PageHeading,
  plural,
  price,
} from "~/components/game-ui";
import { GuestBanner } from "~/components/guest-banner";
import { useNewsSeen } from "~/components/news-seen";
import {
  AlertBadge,
  bestOffer,
  lastChecked,
  LegacyWatchNotice,
  nextCheckLabel,
  otherStoresPausedUntil,
  steamDelta,
  targetGap,
  useWishlistPrices,
  watchTitle,
} from "~/components/price-ui";
import {
  FeedGaps,
  NewsCards,
  ownPosts,
  useCollectionFeed,
} from "./_components/backlog-feed";

const subscribeHydration = () => () => undefined;
const clientHydrated = () => true;
const serverHydrated = () => false;

function PriceWatch({
  rows,
  now,
  pending,
}: Pick<ReturnType<typeof useWishlistPrices>, "rows" | "now" | "pending">) {
  // Rows are ranked by price, so the list stays hidden (space kept) until the
  // first check settles instead of reordering in view; 3 s caps a hung check.
  const [settleExpired, setSettleExpired] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettleExpired(true), 3000);
    return () => window.clearTimeout(timer);
  }, []);
  const settling = pending && !settleExpired;
  const rank = (row: (typeof rows)[number]) =>
    row.buyNow
      ? 0
      : row.state === "checking" || row.state === "unavailable"
        ? 2
        : 1;
  const sorted = [...rows].sort((a, b) => rank(a) - rank(b)).slice(0, 4);
  if (!rows.length)
    return (
      <div className="empty-state space-y-4">
        <EmptyArt name="home" />
        <p>
          Wishlist a game and set the price you’d pay. Gemuzu compares{" "}
          {Object.keys(storeNames).length} stores and flags it when it’s worth
          buying.
        </p>
        <AddGameButton secondary label="Add a game to watch" />
      </div>
    );
  return (
    <ul
      className={cn("watch-list", settling && "invisible")}
      aria-busy={settling || undefined}
    >
      {sorted.map((row) => {
        const { item, prices, state, alert, free, hasTarget, checkedAt } = row;
        const offer = bestOffer(prices);
        const delta = steamDelta(prices, state, now);
        const gap = targetGap(item, prices, state, alert);
        const status = free
          ? "Free right now"
          : state === "cached" && prices
            ? lastChecked(checkedAt)
            : alert === "ALL_TIME_LOW"
              ? (gap ?? undefined)
              : undefined;
        const meta = [
          status ||
          (state === "steam-only" && hasTarget && alert !== "TARGET_MET")
            ? null
            : gap,
          delta,
        ].filter((part) => part != null);
        return (
          <li key={item.steamAppId} className="watch-row">
            <GameArt appId={item.steamAppId} title={item.title} />
            <div className="min-w-0 space-y-1">
              <h3>
                <Link href={`/game/${item.steamAppId}`}>
                  {watchTitle(item, prices)}
                </Link>
              </h3>
              <LegacyWatchNotice item={item} prices={prices} />
              <AlertBadge state={state} alert={alert} hasTarget={hasTarget}>
                {status}
              </AlertBadge>
              {meta.length > 0 && (
                <p className="watch-row-meta">
                  {meta.map((part) => (
                    <span key={part} className="meta-part">
                      {part}
                    </span>
                  ))}
                </p>
              )}
            </div>
            <div className="watch-row-price">
              {offer ? (
                <>
                  <a href={offer.url} target="_blank" rel="noopener noreferrer">
                    <strong>{price(offer.price)}</strong>
                    <span className="sr-only">
                      {" "}
                      at {offer.store} (opens store)
                    </span>
                  </a>
                  <span>
                    {state === "steam-only" ? "on Steam" : `at ${offer.store}`}
                  </span>
                </>
              ) : (
                <span>—</span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function WhatChanged() {
  const { items } = useBacklog();
  const [since] = useState(() => Date.now() - 30 * 24 * 60 * 60 * 1000);
  const seen = useNewsSeen();
  const games = followedGames(items).slice(0, 24);
  const feed = useCollectionFeed(games.map((game) => game.steamAppId));
  const titles = new Map(games.map((game) => [game.steamAppId, game.title]));
  if (!games.length)
    return (
      <p className="empty-state">
        Patch notes and events from your games will show up here.
      </p>
    );
  if (feed.isPending)
    return (
      <p role="status" className="filter-help">
        {feed.fetchStatus === "paused"
          ? "You’re offline. News will load when you reconnect."
          : "Loading Steam news…"}
      </p>
    );
  if (feed.isError || feed.data.unavailable.length === games.length)
    return (
      <p role="alert">
        Steam news is unavailable right now.{" "}
        <button className="text-link" onClick={() => void feed.refetch()}>
          Try again
        </button>
      </p>
    );
  // Patch notes and events only, newest per game, so one busy game can't
  // fill the preview. General announcements stay on Updates.
  const perGame = new Set<number>();
  const owned = new Set(
    games.filter((game) => game.isOwned).map((game) => game.steamAppId),
  );
  const recent = ownPosts(feed.data.items, titles).filter(
    (item) => item.publishedAt.getTime() > since,
  );
  // Wishlist patches stay on Updates; count them so "nothing new" is honest.
  const wishlistPatches = recent.filter(
    (item) => !owned.has(item.steamAppId) && item.category === "patch_note",
  ).length;
  const posts = recent
    // Patches for games you own, events for any of your games.
    .filter((item) =>
      owned.has(item.steamAppId)
        ? item.category !== "general"
        : item.category === "event",
    )
    .filter((item) => {
      if (perGame.has(item.steamAppId)) return false;
      perGame.add(item.steamAppId);
      return true;
    })
    .slice(0, 4);
  // Patches and events this preview leaves out (wishlist patches, more posts
  // per game), so "nothing else" is only said when it's true.
  const shown = new Set(posts);
  const more = recent.filter(
    (item) => item.category !== "general" && !shown.has(item),
  );
  const morePatches = more.filter(
    (item) => item.category === "patch_note",
  ).length;
  const moreLabel =
    morePatches === more.length
      ? plural(more.length, "more patch note")
      : morePatches === 0
        ? plural(more.length, "more event")
        : plural(more.length, "more update");
  return (
    <div className="space-y-3">
      <FeedGaps
        unavailable={feed.data.unavailable}
        titles={titles}
        retry={() => void feed.refetch()}
      />
      {posts.length ? (
        <>
          <NewsCards compact items={posts} titles={titles} newSince={seen} />
          {more.length > 0 ? (
            <p className="filter-help">
              <Link className="text-link" href="/updates">
                {moreLabel} on Updates
              </Link>
            </p>
          ) : (
            posts.length < 4 && (
              <p className="filter-help">
                Nothing else in the last 30 days.{" "}
                <Link className="text-link" href="/updates">
                  All updates
                </Link>
              </p>
            )
          )}
        </>
      ) : (
        <p className="empty-inline">
          {owned.size
            ? "No patches for games you own in the last 30 days."
            : "Nothing new from your games in the last 30 days."}
          {wishlistPatches > 0 && (
            <Link className="text-link" href="/updates">
              {plural(wishlistPatches, "patch note")} for wishlist games
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

const statusLabel = {
  playing: "Playing",
  backlog: "Unplayed",
  completed: "Completed",
} as const;

/** Play or mark-as-playing for one queued game. */
function QueueActions({ game }: { game: BacklogItem }) {
  const { save } = useBacklog();
  const [error, setError] = useState(false);
  const playing = game.completionStatus === "playing";
  return (
    <div className="cover-actions">
      {playing && canLaunch(game) ? (
        <LaunchLink steamAppId={game.steamAppId} title={game.title}>
          Play
        </LaunchLink>
      ) : null}
      {!playing && (
        <button
          className="action secondary compact"
          onClick={() =>
            void save({
              steamAppId: game.steamAppId,
              title: game.title,
              isOwned: true,
              completionStatus: "playing",
            }).catch(() => setError(true))
          }
        >
          Mark as playing
        </button>
      )}
      {error && (
        <p role="alert" className="field-error">
          Couldn’t update. Try again.
        </p>
      )}
    </div>
  );
}

/**
 * Play next as a spotlight: the chosen game large, with its own hero art and
 * logo, and a numbered list to switch between the rest (opacity crossfade).
 */
function PlayNext() {
  const { items, isLoading } = useBacklog();
  const queue = followedGames(items.filter((item) => item.isOwned))
    .filter((item) => item.completionStatus !== "completed")
    .slice(0, 5);
  const [chosen, setChosen] = useState<number | null>(null);
  const featured = queue.find((game) => game.steamAppId === chosen) ?? queue[0];
  const featuredLink = useRef<HTMLAnchorElement>(null);
  const featuredId = featured?.steamAppId;
  useEffect(() => {
    // Selection removes its button from the queue, so focus follows the game.
    if (chosen === featuredId) featuredLink.current?.focus();
  }, [chosen, featuredId]);
  if (isLoading) return <p role="status">Loading your library…</p>;
  if (!featured)
    return (
      <div className="empty-state space-y-4">
        <p>
          Nothing in progress. Add the games you own and pick one to play next.
        </p>
        <AddGameButton secondary />
      </div>
    );
  const upNext = queue.filter((game) => game.steamAppId !== featuredId);
  return (
    <div className="spotlight">
      <article
        key={featured.steamAppId}
        className="queue-card spotlight-feature"
        data-status={featured.completionStatus ?? "backlog"}
      >
        <div className="spotlight-art" aria-hidden="true">
          {/* The dashboard's largest element: optimized, sized and fetched first. */}
          <Image
            src={libraryHero(featured.steamAppId)}
            alt=""
            fill
            sizes="(min-width: 1024px) 560px, 100vw"
            priority
          />
        </div>
        <div className="spotlight-body">
          <p className="spotlight-status">
            <span>{statusLabel[featured.completionStatus ?? "backlog"]}</span>
          </p>
          <h3 className="queue-title">
            <Link ref={featuredLink} href={`/game/${featured.steamAppId}`}>
              {featured.title}
            </Link>
          </h3>
          <QueueActions game={featured} />
        </div>
      </article>
      <ol className="spotlight-list" aria-label="Up next">
        {upNext.map((game, index) => (
          <li
            key={game.steamAppId}
            className="spotlight-pick queue-card"
            data-status={game.completionStatus ?? "backlog"}
          >
            <button
              type="button"
              aria-label={`Feature ${game.title} in Play next`}
              onClick={() => setChosen(game.steamAppId)}
            >
              <span className="spotlight-index" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="spotlight-thumb" aria-hidden="true">
                <CoverArt appId={game.steamAppId} title={game.title} />
              </span>
              <span className="spotlight-name">
                {game.title}
                <span className="spotlight-meta">
                  {statusLabel[game.completionStatus ?? "backlog"]}
                </span>
              </span>
            </button>
          </li>
        ))}
        {queue.length < 3 && (
          <li className="spotlight-pick spotlight-add">
            <AddGameButton secondary label="Line up your next game" />
          </li>
        )}
      </ol>
    </div>
  );
}

/** "3 owned · 2 on your wishlist", then the backlog balance: a bar of what
 * you own by status, with its counts as links (the bar alone never carries
 * the numbers). Beside the heading, where the card deck used to be. */
function CollectionCounts({ items }: { items: BacklogItem[] }) {
  if (!items.length) return null;
  const owned = items.filter((item) => item.isOwned);
  const playing = owned.filter(
    (item) => item.completionStatus === "playing",
  ).length;
  const finished = owned.filter(
    (item) => item.completionStatus === "completed",
  ).length;
  const unplayed = owned.length - playing - finished;
  const wished = items.length - owned.length;
  const balance = [
    { status: "completed", count: finished, label: "completed" },
    { status: "playing", count: playing, label: "playing" },
    { status: "backlog", count: unplayed, label: "unplayed" },
  ] as const;
  return (
    <div className="collection-counts">
      <p className="collection-counts-line">
        <Link href="/library">
          <strong>{owned.length}</strong> owned
        </Link>
        <Link href="/wishlist">
          <strong>{wished}</strong> on your wishlist
        </Link>
      </p>
      {owned.length > 0 && (
        <>
          <div>
            <p className="backlog-balance-heading">
              <span>Backlog</span>
              <span className="backlog-cleared">
                {Math.round((finished / owned.length) * 100)}% cleared
              </span>
            </p>
            {/* The bar fills on load. Legend links highlight their segments. */}
            <div className="backlog-balance" aria-hidden="true">
              {balance
                .filter(({ count }) => count > 0)
                .map(({ status, count }, index) => (
                  <span
                    key={status}
                    data-status={status}
                    style={{ flexGrow: count, "--seg": index } as CSSProperties}
                  />
                ))}
            </div>
          </div>
          <p className="backlog-legend">
            {balance.map(({ status, count, label }) => (
              <Link
                key={status}
                href={`/library?status=${status}`}
                data-status={status}
              >
                <span className="backlog-key" data-status={status} />
                <strong>{count}</strong> {label}
              </Link>
            ))}
          </p>
        </>
      )}
    </div>
  );
}

/** Keep empty purchase totals distinct from recorded zero-dollar purchases. */
function homeSpend(items: BacklogItem[]) {
  const paid = items.filter((item) => item.amountPaid != null);
  const cents = paid.reduce(
    (sum, item) => sum + toCents(item.amountPaid ?? 0),
    0,
  );
  return {
    value: paid.length ? price(cents / 100) : "—",
    coverage: !paid.length
      ? "No purchase price recorded"
      : paid.length < items.length
        ? `${paid.length} of ${items.length} prices recorded`
        : null,
  };
}

function HomeSummary({
  items,
  prices,
}: {
  items: BacklogItem[];
  prices: ReturnType<typeof useWishlistPrices>;
}) {
  const owned = items.filter((item) => item.isOwned);
  const unplayed = owned.filter(
    (item) => (item.completionStatus ?? "backlog") === "backlog",
  );
  const total = homeSpend(owned);
  const unplayedSpend = homeSpend(unplayed);
  const steamOnly = prices.partial.length > 0 && !prices.checked.length;
  const paused =
    otherStoresPausedUntil(
      prices.partial.map((row) => row.prices),
      prices.now,
    ) != null;
  const alertNote = prices.partial.length
    ? steamOnly
      ? // Paused after a rate limit isn't "didn't respond"; the time is in
        // the Price watch footer. "0 at Steam" already names Steam.
        `${prices.alerts.length ? "at Steam · " : ""}${
          paused ? "other stores paused" : "other stores didn't respond"
        }`
      : `${plural(prices.partial.length, "game")} checked on Steam only`
    : prices.unchecked.length
      ? `${plural(prices.unchecked.length, "game")} couldn’t be checked`
      : owned.length
        ? "free, at target or lowest ever"
        : null;
  // Prompt for a target only when one can be set: a priced wishlist game
  // without one, or no wishlist yet. Riot games can't take a target.
  const suggestTarget =
    !owned.length &&
    !prices.pending &&
    !prices.alerts.length &&
    (prices.rows.length
      ? !prices.rows.some(({ item }) => item.targetPrice !== undefined)
      : !items.some((item) => !item.isOwned));
  return (
    <section aria-label="At a glance">
      <dl className="metrics-rail">
        <div className="metric-card">
          <dt>Price alerts</dt>
          {suggestTarget ? (
            <dd className="metric-note essential">
              <Link href="/wishlist" className="home-alert-prompt">
                Set a target on a wishlist game
              </Link>
            </dd>
          ) : (
            <dd>
              <Link href="/wishlist">
                {prices.pending
                  ? "…"
                  : !prices.alerts.length && steamOnly
                    ? // A lone 0 from a Steam-only check reads as "no deals
                      // anywhere".
                      "0 at Steam"
                    : prices.alerts.length}
              </Link>
            </dd>
          )}
          {alertNote && (
            <dd
              className={cn(
                "metric-note",
                (prices.partial.length > 0 || prices.unchecked.length > 0) &&
                  "essential",
              )}
            >
              {alertNote}
            </dd>
          )}
        </div>
        {(
          [
            ["Total spent", "/library", total, null],
            [
              "Spent on unplayed",
              "/library?status=backlog",
              unplayedSpend,
              `across ${plural(unplayed.length, "unplayed game")}`,
            ],
          ] as const
        ).map(([label, href, spend, fullCoverageNote]) => (
          <div key={label} className="metric-card">
            <dt>{label}</dt>
            <dd>
              <Link href={href}>{spend.value}</Link>
            </dd>
            {(!owned.length || (spend.coverage ?? fullCoverageNote)) && (
              <dd
                className={cn(
                  "metric-note",
                  (!owned.length || spend.coverage) && "essential",
                )}
              >
                {!owned.length
                  ? "Add what you paid"
                  : (spend.coverage ?? fullCoverageNote)}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function HomePage() {
  const { items, isLoading } = useBacklog();
  // The server can't read a guest's saved games. Mount the collection once the
  // browser has resolved it, so sample sections never shift an empty Home.
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    clientHydrated,
    serverHydrated,
  );
  const ready = hydrated && !isLoading;
  // The hand you'd play: playing first, then unplayed, wishlist, finished.
  // The deck and counts render from the server (sample collection for
  // guests), so a normal visit never mounts them late. If the browser's own
  // collection differs, the sections below haven't mounted yet to be moved.
  const prices = useWishlistPrices(ready ? items : []);
  const { alerts, pending, checked, partial, refreshing, retryIncomplete } =
    prices;
  const steamOnly = partial.length > 0 && checked.length === 0;
  const pausedUntil = otherStoresPausedUntil(
    partial.map((row) => row.prices),
    prices.now,
  );
  return (
    <main className="page-shell home-page">
      <div className="dash-hero">
        <PageHeading
          title="Home"
          stat={
            ready && !pending
              ? alerts.length
                ? plural(alerts.length, "price alert")
                : steamOnly
                  ? "Steam prices only right now"
                  : partial.length
                    ? "Some prices checked on Steam only"
                    : checked.length
                      ? "No price alerts right now"
                      : null
              : null
          }
          actions={
            // Always mounted (and min-height reserved in home.css), so the
            // server's sample counts giving way to an empty collection
            // doesn't move the page.
            <CollectionCounts items={isLoading ? [] : items} />
          }
        >
          What’s worth buying, what changed in your games, and what to play
          next. When stores respond, Gemuzu checks prices from{" "}
          {Object.keys(storeNames).length} stores, not just Steam.
        </PageHeading>
      </div>
      {ready && (
        <>
          <GuestBanner />
          <div className="dash-grid">
            <section className="dash-price space-y-4" data-reveal>
              <div className="section-heading">
                <h2>Price watch</h2>
                <Link className="text-link" href="/wishlist">
                  Wishlist
                </Link>
              </div>
              <PriceWatch {...prices} />
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <Link className="text-link" href="/deals">
                  Browse deals across stores
                </Link>
                {partial.length > 0 &&
                  (pausedUntil ? (
                    // A retry can't reach paused stores; say when we'll ask.
                    <span className="text-muted-foreground text-sm">
                      Other stores · {nextCheckLabel(pausedUntil)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="text-link"
                      disabled={refreshing}
                      aria-label="Try again for wishlist prices"
                      onClick={() => void retryIncomplete()}
                    >
                      Try again
                    </button>
                  ))}
              </div>
            </section>
            <section className="dash-play space-y-4" data-reveal>
              <div className="section-heading">
                <h2>Play next</h2>
                <Link className="text-link" href="/library">
                  Library
                </Link>
              </div>
              <PlayNext />
            </section>
            {/* On wide screens this fills the column under Price watch, so a
                short watch list leaves no gap beside Play next. */}
            <section className="dash-changed space-y-4" data-reveal>
              <div className="section-heading">
                <h2>What changed</h2>
                <Link className="text-link" href="/updates">
                  All updates
                </Link>
              </div>
              <WhatChanged />
            </section>
          </div>
          <HomeSummary items={items} prices={prices} />
        </>
      )}
    </main>
  );
}
