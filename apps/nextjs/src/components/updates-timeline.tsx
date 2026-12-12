"use client";

import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { cn } from "@acme/ui";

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

const utcDay = (time: number) => Math.floor(time / dayMs);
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
 * trace, one column per day (UTC, like the feed's dates), today on the
 * right. Patch notes are lime blips, events quieter ones. Pointing at a blip
 * inspects it; clicking jumps to the post in the feed (on touch the first
 * tap inspects, the second jumps). The trace is decoration: an accessible
 * list of buttons carries the same posts.
 */
export function UpdatesTimeline<Post extends TimelinePost>({
  posts,
  titles,
  tab,
  newSince,
  onJump,
}: {
  posts: Post[];
  titles: Map<number, string>;
  tab: "patches" | "events";
  /** Posts after this time (ms) are unread. */
  newSince: number;
  onJump: (post: Post) => void;
}) {
  const [today] = useState(() => utcDay(Date.now()));
  const columns = useMemo(() => {
    const byDay = Array.from({ length: days }, () => [] as Post[]);
    for (const post of posts) {
      const index = days - 1 - (today - utcDay(post.publishedAt.getTime()));
      if (index >= 0 && index < days) byDay[index]?.push(post);
    }
    // Oldest at the bottom of each day's stack.
    for (const list of byDay)
      list.sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime());
    return byDay;
  }, [posts, today]);
  const ordered = useMemo(() => columns.flat(), [columns]);
  const latest = ordered.at(-1);
  const [active, setActive] = useState<string>();
  const activePost = ordered.find((post) => post.id === active);
  const tabStop = activePost ?? latest;
  const pointer = useRef("mouse");
  const stage = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const key = (post: TimelinePost) => `${post.steamAppId}-${post.id}`;

  // A touch inspection lasts until the next tap outside the trace.
  useEffect(() => {
    if (!active || pointer.current === "mouse") return;
    const release = (event: globalThis.PointerEvent) => {
      if (!stage.current?.contains(event.target as Node)) setActive(undefined);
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
        found = ordered.find((post) => key(post) === blip.dataset.post);
      }
    }
    return found;
  }

  function onMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const hit = nearest(event.clientX, event.clientY);
    event.currentTarget.style.cursor = hit ? "pointer" : "";
    if (hit) setActive(hit.id);
  }

  function onClick(event: { clientX: number; clientY: number }) {
    const hit = nearest(event.clientX, event.clientY);
    if (!hit) return setActive(undefined);
    if (pointer.current !== "mouse" && hit.id !== active) {
      setActive(hit.id);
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

  const shown = activePost ?? latest;
  const counts = {
    patch: ordered.filter((post) => kindOf(post) === "patch").length,
    event: ordered.filter((post) => kindOf(post) === "event").length,
  };

  return (
    <figure
      className="updates-timeline"
      role="group"
      aria-label={`Posts in the last ${days} days: ${counts.patch} patch notes, ${counts.event} events. Use arrow keys.`}
      data-tab={tab}
      onKeyDown={(event) => {
        if (event.key === "Escape" && active) {
          event.preventDefault();
          setActive(undefined);
        }
      }}
    >
      <div className="updates-timeline-readout" aria-hidden="true">
        {shown ? (
          <div
            key={shown.id + (activePost ? ":locked" : "")}
            className="updates-timeline-post"
            data-locked={activePost ? "" : undefined}
          >
            <p className="hud-kicker">
              {activePost
                ? `${dateLabel(shown.publishedAt)} · ${kindLabel(shown)}`
                : `Latest · ${ago(shown.publishedAt, today)}`}
            </p>
            <p className="updates-timeline-title">{shown.title}</p>
            <p className="updates-timeline-meta">
              <span>{titles.get(shown.steamAppId) ?? "Steam game"}</span>
              {activePost && shown.category === "patch_note" && (
                <Link
                  className="text-link"
                  href={`/patch/${shown.steamAppId}/${shown.id}`}
                  tabIndex={-1}
                >
                  Read patch notes
                </Link>
              )}
            </p>
          </div>
        ) : (
          <div className="updates-timeline-post">
            <p className="hud-kicker">Last {days} days</p>
            <p className="updates-timeline-title">No posts from your games</p>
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
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setActive(undefined);
        }}
        onClick={onClick}
      >
        <div className="updates-timeline-columns" aria-hidden="true">
          {columns.map((list, day) => (
            <div
              key={day}
              className="updates-timeline-day"
              data-today={day === days - 1 ? "" : undefined}
              style={{ "--day": day } as CSSProperties}
            >
              {list.slice(-maxStack).map((post) => (
                <span
                  key={key(post)}
                  data-post={key(post)}
                  data-kind={kindOf(post)}
                  className={cn(
                    "updates-timeline-blip",
                    post.id === active && "is-locked",
                  )}
                  data-new={
                    newSince > 0 && post.publishedAt.getTime() > newSince
                      ? ""
                      : undefined
                  }
                />
              ))}
              {list.length > maxStack && (
                // Stands in for the day's older posts, lock included.
                <span
                  className={cn(
                    "updates-timeline-more",
                    list
                      .slice(0, -maxStack)
                      .some((post) => post.id === active) && "is-locked",
                  )}
                >
                  +{list.length - maxStack}
                </span>
              )}
            </div>
          ))}
        </div>
        <div className="updates-timeline-axis" aria-hidden="true">
          <span>{days} days ago</span>
          <span>Today</span>
        </div>
      </div>
      <ul className="updates-timeline-legend" aria-hidden="true">
        <li data-kind="patch">
          {counts.patch} patch {counts.patch === 1 ? "note" : "notes"}
        </li>
        <li data-kind="event">
          {counts.event} {counts.event === 1 ? "event" : "events"}
        </li>
      </ul>
      <ul ref={list} className="sr-only" aria-label="Timeline posts">
        {ordered.map((post, index) => (
          <li key={key(post)}>
            <button
              type="button"
              tabIndex={post === tabStop ? 0 : -1}
              onFocus={() => setActive(post.id)}
              onBlur={(event) => {
                if (!list.current?.contains(event.relatedTarget as Node))
                  setActive(undefined);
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
    </figure>
  );
}
