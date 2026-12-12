"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import type { NewsTab } from "../_components/backlog-feed";
import { AddGameButton } from "~/components/add-game";
import { useBacklog } from "~/components/backlog-provider";
import { followedGames } from "~/components/collection";
import { EmptyArt } from "~/components/empty-art";
import { PageHeading } from "~/components/game-ui";
import { markNewsSeen, readNewsSeen } from "~/components/news-seen";
import { UpdatesTimeline } from "~/components/updates-timeline";
import {
  BacklogFeed,
  CollectionFeed,
  ownPosts,
  postAnchor,
  useCollectionFeed,
} from "../_components/backlog-feed";

const maxFollowed = 24;

function readGame() {
  const value = Number(new URLSearchParams(window.location.search).get("game"));
  return Number.isSafeInteger(value) && value > 0 ? value : "all";
}

export default function UpdatesPage() {
  const { items, isLoading } = useBacklog();
  const router = useRouter();
  const games = followedGames(items);
  const [selected, setSelected] = useState<number | "all">("all");
  const [tab, setTab] = useState<NewsTab>("patches");
  // Posts newer than the previous visit stay marked "New" during this visit.
  const [newSince, setNewSince] = useState<number | null>(null);
  useEffect(() => {
    const restore = () => {
      setSelected(readGame());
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
    setSelected(value);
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
  const feed = useCollectionFeed(following.map((game) => game.steamAppId));
  const [countSince] = useState(() => Date.now() - 30 * 24 * 60 * 60 * 1000);
  const titles = new Map(games.map((game) => [game.steamAppId, game.title]));
  const posts = ownPosts(feed.data?.items ?? [], titles);
  const countLabel = tab === "patches" ? "Patch notes" : "Events";
  const recentPosts = posts.filter(
    (item) =>
      (tab === "patches"
        ? item.category === "patch_note"
        : item.category !== "patch_note") &&
      item.publishedAt.getTime() > countSince,
  );
  // The header's trace: every kind of post in the last 30 days, for the
  // picked game when there is one.
  const tracePosts = posts.filter(
    (item) =>
      item.publishedAt.getTime() > countSince &&
      (selected === "all" || item.steamAppId === selected),
  );
  function jumpTo(post: (typeof posts)[number]) {
    const category = post.category === "patch_note" ? "patches" : "events";
    if (category !== tab) choose(selected, category);
    // Let the feed render the tab before looking for the entry.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const entry = document.getElementById(postAnchor(post));
        if (!entry) {
          if (post.category === "patch_note")
            router.push(`/patch/${post.steamAppId}/${post.id}`);
          return;
        }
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
  for (const item of recentPosts)
    recent.set(item.steamAppId, (recent.get(item.steamAppId) ?? 0) + 1);
  const unread =
    (newSince ?? 0) > 0 &&
    Boolean(
      feed.data?.items.some(
        (item) => item.publishedAt.getTime() > (newSince ?? 0),
      ),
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
          ) : feed.data ? (
            <>
              <strong>{recentPosts.length}</strong>{" "}
              {tab === "patches"
                ? recentPosts.length === 1
                  ? "patch"
                  : "patches"
                : recentPosts.length === 1
                  ? "event"
                  : "events"}{" "}
              in the last 30 days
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
          (feed.data ? (
            <UpdatesTimeline
              posts={tracePosts}
              titles={titles}
              tab={tab}
              newSince={newSince ?? 0}
              onJump={jumpTo}
            />
          ) : (
            <div className="updates-timeline-space" aria-hidden="true" />
          ))
        }
      >
        {current
          ? "Official posts for this game, excluding store promotions."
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
            {games.length <= 8 && (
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
                  const count =
                    feed.data &&
                    !feed.data.unavailable.includes(game.steamAppId)
                      ? (recent.get(game.steamAppId) ?? 0)
                      : undefined;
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
                          ? feed.isPending && feed.fetchStatus !== "paused"
                            ? `Loading ${countLabel.toLowerCase()} count`
                            : `${countLabel} count unavailable`
                          : `${count} ${tab === "patches" ? (count === 1 ? "patch note" : "patch notes") : count === 1 ? "event" : "events"} in the last 30 days`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {current ? (
            <section data-reveal className="space-y-4">
              <h2 className="sr-only">{current.title}</h2>
              <BacklogFeed
                key={current.steamAppId}
                steamAppId={current.steamAppId}
                level={2}
                tab={tab}
                onTabChange={(category) => choose(selected, category)}
                countSince={countSince}
              />
            </section>
          ) : (
            <section data-reveal className="space-y-4">
              {games.length > following.length && (
                <p className="filter-help">
                  Following {following.length} of your games, prioritized as
                  playing, then unplayed, then wishlisted. Choose any other game
                  above to see its news.
                </p>
              )}
              <CollectionFeed
                games={following}
                newSince={newSince ?? 0}
                level={2}
                tab={tab}
                onTabChange={(category) => choose(selected, category)}
                countSince={countSince}
              />
            </section>
          )}
        </div>
      )}
    </main>
  );
}
