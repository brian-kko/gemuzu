"use client";

import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { cn } from "@acme/ui";

import { plural } from "./game-ui";

/** One post on the timeline (a patch note, event or announcement). */
export interface TimelinePost {
  id: string;
  steamAppId: number;
  title: string;
  publishedAt: Date;
  category: "patch_note" | "event" | "general";
}

const days = 30;
const dayMs = 24 * 60 * 60 * 1000;
/** Blips stacked per day before the column says "+n". */
const maxStack = 5;

export function recentUpdatesCutoff(now = Date.now()) {
  return now - days * dayMs;
}

const utcDay = (time: number) => Math.floor(time / dayMs);
const postKey = (post: TimelinePost) => `${post.steamAppId}-${post.id}`;
const kindOf = (post: TimelinePost) =>
  post.category === "patch_note" ? "patch" : "event";
const kindLabel = (post: TimelinePost) =>
  post.category === "patch_note"
    ? "Patch notes"
    : post.category === "general"
      ? "Announcement"
      : "Event";
const dateLabel = (date: Date) =>
  date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

function ago(date: Date, today: number) {
  const gap = today - utcDay(date.getTime());
  return gap <= 0 ? "today" : gap === 1 ? "yesterday" : `${gap} days ago`;
}

/**
 * Updates header: the last 30 days of posts from your games as a signal
 * trace, one column per 24 hours, newest on the right.
 * Patch notes are lime blips, events quieter ones. Pointing at a blip
 * inspects it; clicking jumps to the post in the feed (on touch the first
 * tap inspects, the second jumps). The trace is decoration: an accessible
 * list of buttons carries the same posts.
 */
export function UpdatesTimeline<Post extends TimelinePost>({
  posts,
  titles,
  tab,
  countSince,
  newSince,
  onJump,
}: {
  posts: Post[];
  titles: Map<number, string>;
  tab: "patches" | "events";
  countSince: number;
  /** Posts after this time (ms) are unread. */
  newSince: number;
  onJump: (post: Post) => void;
}) {
  const today = utcDay(countSince + days * dayMs);
  const columns = useMemo(() => {
    const byDay = Array.from({ length: days }, () => [] as Post[]);
    for (const post of posts) {
      const index = Math.floor(
        (post.publishedAt.getTime() - countSince) / dayMs,
      );
      byDay[Math.min(index, days - 1)]?.push(post);
    }
    // Oldest at the bottom of each day's stack.
    for (const list of byDay)
      list.sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime());
    return byDay;
  }, [posts, countSince]);
  const ordered = useMemo(() => columns.flat(), [columns]);
  const latest = ordered.at(-1);
  const [active, setActive] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const activePost = ordered.find((post) => postKey(post) === active);
  const focusedPost = ordered.find((post) => postKey(post) === focused);
  const selectedPost =
    ordered.find((post) => postKey(post) === selected) ?? latest;
  const tabStop = focusedPost ?? activePost ?? selectedPost;
  const figure = useRef<HTMLElement>(null);
  const pointer = useRef("mouse");
  const stage = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  // A tap outside releases the lock while the pager keeps its selection.
  useEffect(() => {
    if (!active) return;
    const release = (event: globalThis.PointerEvent) => {
      if (
        event.target instanceof Node &&
        !figure.current?.contains(event.target)
      )
        setActive(undefined);
    };
    document.addEventListener("pointerdown", release);
    return () => document.removeEventListener("pointerdown", release);
  }, [active]);

  /** The blip nearest the pointer, within its day column or a neighbour. */
  function nearest(clientX: number, clientY: number) {
    const blips = stage.current?.querySelectorAll<HTMLElement>("[data-post]");
    let found: Post | undefined;
    let closest = Infinity;
    for (const blip of blips ?? []) {
      const box = blip.getBoundingClientRect();
      const dx = Math.max(
        0,
        Math.abs(clientX - (box.left + box.width / 2)) - box.width / 2,
      );
      const dy = Math.max(
        0,
        Math.abs(clientY - (box.top + box.height / 2)) - box.height / 2,
      );
      const d = dx * 2 + dy;
      if (d < closest && dx < 14) {
        closest = d;
        found = ordered.find((post) => postKey(post) === blip.dataset.post);
      }
    }
    return found;
  }

  function onMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const hit = nearest(event.clientX, event.clientY);
    event.currentTarget.style.cursor = hit ? "pointer" : "";
    if (hit) setActive(postKey(hit));
  }

  function onClick(event: { clientX: number; clientY: number }) {
    const hit = nearest(event.clientX, event.clientY);
    if (!hit) return setActive(undefined);
    const hitKey = postKey(hit);
    if (pointer.current !== "mouse" && hitKey !== active) {
      setSelected(hitKey);
      setActive(hitKey);
      return;
    }
    onJump(hit);
  }

  function onKey(event: KeyboardEvent, index: number) {
    const by =
      event.key === "ArrowRight" || event.key === "ArrowUp"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowDown"
          ? -1
          : 0;
    if (!by) return;
    event.preventDefault();
    const buttons = list.current?.querySelectorAll<HTMLButtonElement>("button");
    buttons?.[(index + by + ordered.length) % ordered.length]?.focus();
  }

  const shown = activePost ?? focusedPost ?? selectedPost;
  const shownIndex = shown ? ordered.indexOf(shown) : -1;
  function step(by: number) {
    const next = ordered[(shownIndex + by + ordered.length) % ordered.length];
    if (!next) return;
    setSelected(postKey(next));
    setActive(postKey(next));
  }

  const patchCount = plural(
    ordered.filter((post) => post.category === "patch_note").length,
    "patch note",
  );
  const eventCount = plural(
    ordered.filter((post) => post.category === "event").length,
    "event",
  );
  const announcements = ordered.filter(
    (post) => post.category === "general",
  ).length;
  const announcementCount = plural(announcements, "announcement");
  const selectedKey = selectedPost && postKey(selectedPost);
  const isLocked = (post: Post) => postKey(post) === active;
  const isFocused = (post: Post) => postKey(post) === focused;
  const isSelected = (post: Post) =>
    !activePost && postKey(post) === selectedKey;

  return (
    <figure
      ref={figure}
      className="updates-timeline"
      role="group"
      aria-label={`Posts in the last ${days} days: ${patchCount}, ${eventCount}, ${announcementCount}.${ordered.length > 1 ? " Use arrow keys to move between posts." : ""}`}
      data-tab={tab}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setActive(undefined);
      }}
      onBlur={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        )
          return;
        setFocused(undefined);
        setActive(undefined);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && active) {
          event.preventDefault();
          setActive(undefined);
        }
      }}
    >
      <ul ref={list} className="sr-only" aria-label="Timeline posts">
        {ordered.map((post, index) => (
          <li key={postKey(post)}>
            <button
              type="button"
              tabIndex={post === tabStop ? 0 : -1}
              onFocus={() => {
                setFocused(postKey(post));
                setActive(postKey(post));
              }}
              onKeyDown={(event) => onKey(event, index)}
              onClick={() => onJump(post)}
            >
              {titles.get(post.steamAppId) ?? "Steam game"}: {post.title},{" "}
              {kindLabel(post).toLowerCase()}, {dateLabel(post.publishedAt)}.
              Show in the feed
            </button>
          </li>
        ))}
      </ul>
      <div className="updates-timeline-readout">
        {shown ? (
          <div
            key={postKey(shown)}
            className="updates-timeline-post"
            data-locked={activePost ? "" : undefined}
            data-focused={shown === focusedPost ? "" : undefined}
          >
            <p className="hud-kicker">
              {activePost || shown !== latest
                ? `${dateLabel(shown.publishedAt)} · ${kindLabel(shown)}`
                : `Latest · ${ago(shown.publishedAt, today)}`}
            </p>
            <p className="updates-timeline-title">{shown.title}</p>
            <p className="updates-timeline-meta">
              <span>{titles.get(shown.steamAppId) ?? "Steam game"}</span>
              {shown.category === "patch_note" && /^\d+$/.test(shown.id) ? (
                <Link
                  className="text-link updates-timeline-action"
                  href={`/patch/${shown.steamAppId}/${shown.id}`}
                >
                  Read patch notes
                </Link>
              ) : (
                <a
                  className="text-link updates-timeline-action"
                  href={`#post-${postKey(shown)}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onJump(shown);
                  }}
                >
                  {shown.category === "patch_note"
                    ? "Read patch notes"
                    : "Show in feed"}
                </a>
              )}
            </p>
          </div>
        ) : (
          <div className="updates-timeline-post">
            <p className="hud-kicker">Last {days} days</p>
            <p className="updates-timeline-title">No posts from your games</p>
          </div>
        )}
        {shown && ordered.length > 1 && (
          <div className="updates-timeline-picker">
            <button
              type="button"
              aria-label="Previous post"
              onClick={() => step(-1)}
            >
              <span aria-hidden="true">‹</span>
            </button>
            <button
              type="button"
              aria-label="Next post"
              onClick={() => step(1)}
            >
              <span aria-hidden="true">›</span>
            </button>
            <span className="sr-only" role="status">
              {shownIndex + 1} of {ordered.length}. {shown.title}.
            </span>
          </div>
        )}
      </div>
      <div
        ref={stage}
        className="updates-timeline-stage"
        onPointerMove={onMove}
        onPointerDown={(event) => {
          pointer.current = event.pointerType;
        }}
        onClick={onClick}
      >
        <div className="updates-timeline-columns" aria-hidden="true">
          {columns.map((posts, day) => {
            const stacked = posts.slice(0, -maxStack);
            return (
              <div
                key={day}
                className="updates-timeline-day"
                data-today={day === days - 1 ? "" : undefined}
                style={{ "--day": day } as CSSProperties}
              >
                {posts.slice(-maxStack).map((post) => (
                  <span
                    key={postKey(post)}
                    data-post={postKey(post)}
                    data-kind={kindOf(post)}
                    className={cn(
                      "updates-timeline-blip",
                      isLocked(post) && "is-locked",
                      isFocused(post) && "is-focused-post",
                      isSelected(post) && "is-selected",
                    )}
                    data-new={
                      newSince > 0 && post.publishedAt.getTime() > newSince
                        ? ""
                        : undefined
                    }
                  />
                ))}
                {stacked.length > 0 && (
                  // Stands in for the day's older posts, lock included.
                  <span
                    className={cn(
                      "updates-timeline-more",
                      stacked.some(isLocked) && "is-locked",
                      stacked.some(isFocused) && "is-focused-post",
                      stacked.some(isSelected) && "is-selected",
                    )}
                  >
                    +{stacked.length}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="updates-timeline-axis" aria-hidden="true">
          <span>{days} days ago</span>
          <span>Now</span>
        </div>
      </div>
      <ul className="updates-timeline-legend" aria-hidden="true">
        <li data-kind="patch">{patchCount}</li>
        <li data-kind="event">
          {eventCount}
          {announcements > 0 && ` · ${announcementCount}`}
        </li>
      </ul>
    </figure>
  );
}
