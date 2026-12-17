"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  hashKey,
  onlineManager,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { RouterOutputs } from "@acme/api";
import { isRiotGame } from "@acme/validators";

import type { NewsTab } from "../_components/backlog-feed";
import { AddGameButton } from "~/components/add-game";
import { useBacklog } from "~/components/backlog-provider";
import { followedGames } from "~/components/collection";
import { EmptyArt } from "~/components/empty-art";
import { PageHeading } from "~/components/game-ui";
import { markNewsSeen, readNewsSeen } from "~/components/news-seen";
import {
  recentUpdatesCutoff,
  updatesPeriodMs,
  UpdatesTimeline,
} from "~/components/updates-timeline";
import { useTRPC } from "~/trpc/react";
import {
  collectionFeedOptions,
  FeedGaps,
  FeedUnavailable,
  gameList,
  NewsTabs,
  ownPosts,
  postAnchor,
} from "../_components/backlog-feed";

const maxFollowed = 24;
const subscribeOnline = (onChange: () => void) =>
  onlineManager.subscribe(onChange);
const isOnline = () => onlineManager.isOnline();
const serverOnline = () => true;

interface Selection {
  game: number | "all";
  includeCommunity: boolean;
}

function selectGame(previous: Selection, game: Selection["game"]): Selection {
  return previous.game === game ? previous : { game, includeCommunity: false };
}

function readGame() {
  const value = Number(new URLSearchParams(window.location.search).get("game"));
  return Number.isSafeInteger(value) && value > 0 ? value : "all";
}

type SteamFeed = RouterOutputs["backlog"]["getSteamFeed"];
type CollectionData = RouterOutputs["backlog"]["getCollectionFeed"];
interface Kept<Data> {
  data: Data;
  updatedAt: number;
}
/**
 * Each game's last readable news, kept for the visit. A Steam outage answers
 * successfully with the game marked unavailable, which would otherwise
 * replace posts the player could already read. Module scope, so leaving
 * Updates (a patch note, then Back) keeps them too.
 */
const keptCollection = new Map<number, Kept<CollectionData["items"]>>();
const keptGames = new Map<number, Kept<SteamFeed>>();
/**
 * Failed checks per game since it last answered, kept like its posts so the
 * count survives Back. Keyed by view ("collection:<id>", "game:<id>"), since
 * the two views check separately.
 */
const failedChecks = new Map<string, { attempt: string; count: number }>();

// The server renders before any check, and module scope there is shared.
const browser = typeof window !== "undefined";

function keep<Data>(
  store: Map<number, Kept<Data>>,
  id: number,
  data: Data,
  updatedAt: number,
) {
  if (!browser) return;
  const previous = store.get(id);
  // Idempotent, so writing during render is safe.
  if (!previous || previous.updatedAt < updatedAt)
    store.set(id, { data, updatedAt });
}

/**
 * Counts each completed check (`attempt`) once per stale game and forgets the
 * games that answered. Idempotent, so it's safe during render. Returns the
 * highest count among the stale games.
 */
function countFailures(
  view: "collection" | "game",
  ids: number[],
  stale: number[],
  attempt: string,
) {
  if (!browser) return 0;
  let most = 0;
  for (const id of ids) {
    const key = `${view}:${id}`;
    if (!stale.includes(id)) {
      failedChecks.delete(key);
      continue;
    }
    const previous = failedChecks.get(key);
    const count =
      previous?.attempt === attempt
        ? previous.count
        : (previous?.count ?? 0) + 1;
    failedChecks.set(key, { attempt, count });
    most = Math.max(most, count);
  }
  return most;
}

/** Fresh posts for the games that answered, kept posts for those that didn't. */
function readCollection(
  ids: number[],
  data: CollectionData | undefined,
  updatedAt: number,
  failed: boolean,
) {
  const fresh = new Set(
    data ? ids.filter((id) => !data.unavailable.includes(id)) : [],
  );
  if (data)
    for (const id of fresh)
      keep(
        keptCollection,
        id,
        data.items.filter((item) => item.steamAppId === id),
        updatedAt,
      );
  const stale = ids.filter((id) => !fresh.has(id) && keptCollection.has(id));
  if (!fresh.size && !stale.length) return undefined;
  const missing = ids.filter((id) => !fresh.has(id) && !stale.includes(id));
  const items = [
    ...(data?.items.filter((item) => fresh.has(item.steamAppId)) ?? []),
    ...stale.flatMap((id) => keptCollection.get(id)?.data ?? []),
  ].sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  return {
    items,
    // Games with nothing to show: marked unavailable by a response, or not
    // answered by a request that failed. A newly followed game whose first
    // request is still loading is pending instead.
    unavailable: data || failed ? missing : [],
    pending: data || failed ? [] : missing,
    stale,
    staleSince: stale.length
      ? Math.min(...stale.map((id) => keptCollection.get(id)?.updatedAt ?? 0))
      : undefined,
  };
}

function readGameFeed(
  id: number | undefined,
  data: SteamFeed | undefined,
  updatedAt: number,
) {
  if (id === undefined) return undefined;
  if (data?.available) {
    keep(keptGames, id, data, updatedAt);
    return { data, staleSince: undefined };
  }
  const kept = keptGames.get(id);
  return kept && { data: kept.data, staleSince: kept.updatedAt };
}

/** "3:05 PM" today, "Dec 13, 3:05 PM" otherwise (kept posts last the visit). */
function clock(time: number) {
  const date = new Date(time);
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString("en-US", {
    ...(today ? {} : { month: "short", day: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function UpdatesPage() {
  const { items, isLoading } = useBacklog();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const games = followedGames(items);
  const [{ game: selected, includeCommunity }, setSelection] =
    useState<Selection>({ game: "all", includeCommunity: false });
  const [tab, setTab] = useState<NewsTab>("patches");
  const [countSince] = useState(recentUpdatesCutoff);
  const online = useSyncExternalStore(subscribeOnline, isOnline, serverOnline);
  // Posts newer than the previous visit stay marked "New" during this visit.
  const [newSince, setNewSince] = useState<number | null>(null);
  useEffect(() => {
    const restore = () => {
      const game = readGame();
      setSelection((previous) => selectGame(previous, game));
      setTab(
        new URLSearchParams(window.location.search).get("tab") === "events"
          ? "events"
          : "patches",
      );
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  useEffect(() => {
    if (newSince !== null) return;
    // Read storage directly: during hydration the hook still reports the
    // server's 0, which made every visit look like a first visit and
    // marked everything read before you saw it.
    const stored = readNewsSeen();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNewSince(stored);
    // First visit: start tracking from now rather than flagging everything.
    if (stored === 0) markNewsSeen();
  }, [newSince]);
  function choose(value: number | "all", category = tab) {
    setSelection((previous) => selectGame(previous, value));
    setTab(category);
    const query = new URLSearchParams();
    if (value !== "all") query.set("game", String(value));
    if (category === "events") query.set("tab", "events");
    const url = query.size ? `/updates?${query.toString()}` : "/updates";
    if (window.location.pathname + window.location.search !== url)
      window.history.pushState(null, "", url);
  }
  const current =
    selected === "all"
      ? undefined
      : games.find((game) => game.steamAppId === selected);
  const following = games.slice(0, maxFollowed);
  const collectionIds =
    !current || games.length <= 8
      ? following.map((game) => game.steamAppId)
      : [];
  const collectionOptions = collectionFeedOptions(trpc, collectionIds);
  const collection = useQuery(collectionOptions);
  const gameOptions = trpc.backlog.getSteamFeed.queryOptions(
    { steamAppId: current?.steamAppId ?? 0 },
    { enabled: current !== undefined },
  );
  const gameFeed = useQuery(gameOptions);
  const collectionData = readCollection(
    collectionIds,
    collection.data,
    collection.dataUpdatedAt,
    collection.isError,
  );
  const gameRead = readGameFeed(
    current?.steamAppId,
    gameFeed.data,
    gameFeed.dataUpdatedAt,
  );
  const gameData = gameRead?.data;
  const titles = new Map(games.map((game) => [game.steamAppId, game.title]));
  const collectionPosts =
    collectionData && ownPosts(collectionData.items, titles);
  const gamePosts = gameData
    ? [...gameData.patchNotes, ...gameData.events]
        .filter((item) => includeCommunity || item.official !== false)
        .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
    : undefined;
  const posts = current ? gamePosts : collectionPosts;
  const query = current ? gameFeed : collection;
  const offline = !online || query.fetchStatus === "paused";
  const loading = query.isPending && !query.isFetched && !offline;
  const riot = isRiotGame(current?.steamAppId);
  const source = riot ? "Riot Games" : "Steam";
  const retry = () => void query.refetch();
  // Kept posts are qualified once a check has answered (or failed); while
  // the first request is still loading they simply show.
  const checked = query.data !== undefined || query.isError;
  const staleGames = current
    ? gameRead?.staleSince !== undefined || query.isRefetchError
      ? [current.steamAppId]
      : []
    : query.isRefetchError
      ? collectionIds.filter((id) => keptCollection.has(id))
      : (collectionData?.stale ?? []);
  const staleSince = current
    ? (gameRead?.staleSince ??
      (gameFeed.isRefetchError ? gameFeed.dataUpdatedAt : undefined))
    : (collectionData?.staleSince ??
      (collection.isRefetchError ? collection.dataUpdatedAt : undefined));
  const attemptedAt = Math.max(query.dataUpdatedAt, query.errorUpdatedAt);
  const stalled = checked && staleGames.length > 0 && staleSince !== undefined;
  // Each completed check, by the query's own update counts (the clock can
  // repeat within a minute, and in tests it's frozen).
  const queryKey = current ? gameOptions.queryKey : collectionOptions.queryKey;
  const queryState = queryClient.getQueryState(queryKey);
  const attempt = `${hashKey(queryKey)}:${(queryState?.dataUpdateCount ?? 0) + (queryState?.errorUpdateCount ?? 0)}`;
  // Failed checks per game: a retry that fails in the same minute still
  // changes the status text, so it's announced, including after Back.
  const tries = checked
    ? countFailures(
        current ? "game" : "collection",
        current ? [current.steamAppId] : collectionIds,
        stalled ? staleGames : [],
        attempt,
      )
    : 0;
  const inTab = (item: { category: string }) =>
    (item.category === "patch_note") === (tab === "patches");
  const sameTime = stalled && clock(attemptedAt) === clock(staleSince);
  const refresh = stalled
    ? {
        // Every shown game, or just the ones that didn't answer.
        who:
          current || staleGames.length === collectionIds.length
            ? undefined
            : gameList(staleGames, titles),
        count: staleGames.length,
        // Only say "showing" when kept posts are on screen in this tab.
        showing: (posts ?? []).some(
          (item) => staleGames.includes(item.steamAppId) && inTab(item),
        ),
        tries: Math.max(tries, 1),
        // A read in the same minute as the attempt isn't worth a second time.
        since: sameTime ? undefined : staleSince,
        attemptedAt,
      }
    : undefined;
  const tracePosts = (posts ?? []).filter(
    (item) => item.publishedAt.getTime() > countSince,
  );
  const tabPosts = tracePosts.filter(inTab);
  const railPosts = (collectionPosts ?? []).filter(
    (item) => item.publishedAt.getTime() > countSince && inTab(item),
  );
  const announcements = tabPosts.filter(
    (item) => item.category === "general",
  ).length;
  const countLabel =
    tab === "patches"
      ? "Patch notes"
      : announcements > 0 ||
          railPosts.some((item) => item.category === "general")
        ? "Events & announcements"
        : "Events";
  const countNoun =
    tab === "patches"
      ? tabPosts.length === 1
        ? "patch"
        : "patches"
      : announcements === 0
        ? tabPosts.length === 1
          ? "event"
          : "events"
        : announcements === tabPosts.length
          ? announcements === 1
            ? "announcement"
            : "announcements"
          : "events & announcements";
  function jumpTo(post: (typeof tracePosts)[number]) {
    const category = post.category === "patch_note" ? "patches" : "events";
    if (category !== tab) choose(selected, category);
    // Let the feed render the tab before looking for the entry.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const entry = document.getElementById(postAnchor(post));
        if (!entry) return;
        const reduce = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        entry.scrollIntoView({
          block: "center",
          behavior: reduce ? "auto" : "smooth",
        });
        entry
          .querySelector<HTMLElement>("a[href]:not([tabindex='-1'])")
          ?.focus({ preventScroll: true });
        entry.removeAttribute("data-flash");
        void entry.offsetWidth;
        entry.setAttribute("data-flash", "");
        window.setTimeout(() => entry.removeAttribute("data-flash"), 1200);
      }),
    );
  }
  const recent = new Map<number, number>();
  for (const item of railPosts)
    recent.set(item.steamAppId, (recent.get(item.steamAppId) ?? 0) + 1);
  const unread =
    (newSince ?? 0) > 0 &&
    [...(collectionPosts ?? []), ...(gamePosts ?? [])].some(
      (item) => item.publishedAt.getTime() > (newSince ?? 0),
    );
  return (
    <main className="page-shell updates-page">
      <PageHeading
        title="Updates"
        stat={
          current ? (
            <span>
              {current.title} · {countLabel.toLowerCase()}
            </span>
          ) : posts ? (
            <>
              <strong>{tabPosts.length}</strong> {countNoun} in the last 30 days
            </>
          ) : null
        }
        actions={
          // Reachable from the top of the page, not just beside the tabs.
          unread ? (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                markNewsSeen();
                setNewSince(Date.now());
              }}
            >
              Mark all as read
            </button>
          ) : undefined
        }
        visual={
          games.length > 0 &&
          (!posts && loading ? (
            <div className="updates-timeline-space" aria-hidden="true" />
          ) : (
            <UpdatesTimeline
              key={current?.steamAppId ?? "collection"}
              posts={tracePosts}
              titles={titles}
              tab={tab}
              countSince={countSince}
              newSince={newSince ?? 0}
              onJump={jumpTo}
              unavailable={
                posts
                  ? undefined
                  : offline
                    ? "Offline"
                    : `Waiting for ${source}`
              }
            />
          ))
        }
      >
        {current
          ? includeCommunity
            ? "Official, community and press posts for this game."
            : "Official posts for this game, excluding store promotions."
          : "Patch notes and events from your library and wishlist."}
      </PageHeading>
      {!isLoading && !games.length ? (
        <div className="empty-state space-y-4">
          <EmptyArt name="updates" />
          <p>
            Add games to your library or wishlist and their patch notes and
            events will appear here.
          </p>
          <AddGameButton />
        </div>
      ) : (
        <div className="updates-layout">
          <div className="updates-filter">
            <p className="rail-label" aria-hidden="true">
              Your games
            </p>
            {games.length <= 8 && posts && (
              <p className="updates-count-help">
                {countLabel} in the last 30 days
              </p>
            )}
            <label className="inline-select updates-picker self-start">
              Show news for
              <select
                className="form-control"
                value={selected}
                onChange={(event) =>
                  choose(
                    event.target.value === "all"
                      ? "all"
                      : Number(event.target.value),
                  )
                }
              >
                <option value="all">
                  {games.length > maxFollowed
                    ? `${maxFollowed} prioritized games`
                    : "All my games"}
                </option>
                {games.map((game) => (
                  <option key={game.steamAppId} value={game.steamAppId}>
                    {game.title}
                  </option>
                ))}
              </select>
            </label>
            {games.length <= 8 && (
              <div
                role="group"
                aria-label="Show news for"
                className="chip-scroller"
              >
                <button
                  className="filter-pill"
                  aria-pressed={selected === "all"}
                  onClick={() => choose("all")}
                >
                  {games.length > maxFollowed
                    ? `${maxFollowed} prioritized games`
                    : "All my games"}
                </button>
                {games.map((game) => {
                  const picked = game.steamAppId === current?.steamAppId;
                  const count = picked
                    ? gamePosts && tabPosts.length
                    : collectionData &&
                        !collectionData.unavailable.includes(game.steamAppId) &&
                        !collectionData.pending.includes(game.steamAppId) &&
                        collectionIds.includes(game.steamAppId)
                      ? (recent.get(game.steamAppId) ?? 0)
                      : undefined;
                  const countQuery = picked ? gameFeed : collection;
                  const unit =
                    tab === "patches"
                      ? count === 1
                        ? "patch note"
                        : "patch notes"
                      : countLabel === "Events"
                        ? count === 1
                          ? "event"
                          : "events"
                        : count === 1
                          ? "post"
                          : "posts";
                  return (
                    <button
                      className="filter-pill"
                      key={game.steamAppId}
                      aria-labelledby={`updates-game-${game.steamAppId}`}
                      aria-describedby={`updates-count-${game.steamAppId}`}
                      aria-pressed={selected === game.steamAppId}
                      onClick={() => choose(game.steamAppId)}
                    >
                      <span id={`updates-game-${game.steamAppId}`}>
                        {game.title}
                      </span>
                      <span
                        className="pill-count"
                        data-empty={count === undefined || count === 0}
                        aria-hidden="true"
                        title={`${countLabel} in the last 30 days`}
                      >
                        {count !== undefined && count > 0 && (
                          <>
                            {count}
                            <span className="updates-count-period">
                              in 30 days
                            </span>
                          </>
                        )}
                      </span>
                      <span
                        className="sr-only"
                        id={`updates-count-${game.steamAppId}`}
                      >
                        {count === undefined
                          ? countQuery.isPending &&
                            !countQuery.isFetched &&
                            countQuery.fetchStatus !== "paused"
                            ? `Loading ${countLabel.toLowerCase()} count`
                            : `${countLabel} count unavailable`
                          : `${count} ${unit} in the last 30 days`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {(games.length > 0 || loading) && (
            <section data-reveal className="space-y-4">
              {current && <h2 className="sr-only">{current.title}</h2>}
              {!current &&
                (posts !== undefined || loading) &&
                games.length > following.length && (
                  <p className="filter-help">
                    Following {following.length} of your games, prioritized as
                    playing, then unplayed, then wishlisted. Choose any other
                    game above to see its news.
                  </p>
                )}
              {posts ? (
                <>
                  {!current && collectionData && (
                    <FeedGaps
                      unavailable={collectionData.unavailable}
                      titles={titles}
                      retry={refresh || offline ? undefined : retry}
                      checking={query.isFetching}
                    />
                  )}
                  <NewsTabs
                    key={current?.steamAppId ?? "collection"}
                    items={posts}
                    titles={current ? undefined : titles}
                    newSince={current ? undefined : (newSince ?? 0)}
                    level={2}
                    tab={tab}
                    onTabChange={(category) => choose(selected, category)}
                    countSince={countSince}
                    asOf={countSince + updatesPeriodMs}
                    notice={
                      refresh && (
                        <p className="updates-refresh-notice">
                          {/* The attempt time changes on each failed retry, so
                              screen readers hear that it was tried again. */}
                          <span role="status">
                            Couldn&apos;t refresh
                            {refresh.who && ` ${refresh.who}`} at{" "}
                            <time
                              dateTime={new Date(
                                refresh.attemptedAt,
                              ).toISOString()}
                            >
                              {clock(refresh.attemptedAt)}
                            </time>
                            {refresh.tries > 1 && ` (${refresh.tries} tries)`}
                            {refresh.showing && (
                              <>
                                {" "}
                                ·{" "}
                                {refresh.since === undefined
                                  ? "still showing"
                                  : "showing"}{" "}
                                {refresh.who
                                  ? refresh.count === 1
                                    ? "its posts"
                                    : "their posts"
                                  : "posts"}
                                {refresh.since !== undefined && (
                                  <>
                                    {" "}
                                    from{" "}
                                    <time
                                      dateTime={new Date(
                                        refresh.since,
                                      ).toISOString()}
                                    >
                                      {clock(refresh.since)}
                                    </time>
                                  </>
                                )}
                              </>
                            )}
                          </span>
                          {!offline && (
                            <>
                              {" · "}
                              <button
                                type="button"
                                className="text-link"
                                // aria-disabled keeps focus on the button
                                // while the check runs.
                                aria-disabled={query.isFetching}
                                onClick={() => {
                                  if (!query.isFetching) retry();
                                }}
                              >
                                {query.isFetching ? "Checking…" : "Try again"}
                              </button>
                            </>
                          )}
                        </p>
                      )
                    }
                    emptyHint={
                      !current
                        ? "from your games recently."
                        : includeCommunity || riot
                          ? "for this game yet."
                          : "from the developers yet. Community and press posts may have some."
                    }
                  >
                    {current && !riot && (
                      <label className="check-label">
                        <input
                          type="checkbox"
                          checked={includeCommunity}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setSelection({
                              game: current.steamAppId,
                              includeCommunity: checked,
                            });
                          }}
                        />
                        Include community and press posts
                      </label>
                    )}
                  </NewsTabs>
                </>
              ) : loading ? (
                <p role="status">Loading {source} news…</p>
              ) : (
                <FeedUnavailable
                  from={source}
                  offline={offline}
                  retry={retry}
                  checking={query.isFetching}
                />
              )}
            </section>
          )}
        </div>
      )}
    </main>
  );
}
