"use client";

import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { compareToSteam, toCents } from "@acme/validators";

import type { useWishlistPriceChart } from "./price-chart";
import { headerArt, price } from "./game-ui";
import { committedSince, recordEdit, useLatestEdit } from "./target-edits";

type CellsProps = ReturnType<typeof useWishlistPriceChart> & {
  pending: boolean;
  offline: boolean;
  unavailable: boolean;
  onRetry: () => void;
  showRetry?: boolean;
  onSaveTarget: (
    steamAppId: number,
    targetPrice: number | undefined,
  ) => Promise<void>;
};

const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const maxTargetCents = toCents(99_999_999.99);
const amount = (cents: number) => price(cents / 100);
/** Cell sizes in cents: the smallest that keeps the bar to 40 cells. */
const cellSizes = [50, 100, 200, 500, 1000, 2000, 5000, 10_000, 50_000];
const maxCells = 40;
/** The cells row sits this far inside the scale, so the handle never overflows. */
const inset = 12;

function roundUpCellSize(minimum: number) {
  const unit = 10 ** Math.floor(Math.log10(minimum));
  return (
    [unit, 2 * unit, 5 * unit].find((size) => size >= minimum) ?? 10 * unit
  );
}

type Kind = "idle" | "price" | "gap" | "zone" | "hit" | "saved" | "empty";

/** An unsaved target for one game, kept while the player browses others. */
interface Draft {
  input: string;
  cents: number | undefined;
  /** Its last save failed; shown until it's edited, saved or cancelled. */
  error?: string;
  /** The completed save that error belongs to (see target-edits). */
  errorEdit?: number;
  /** The game's latest completed save when the draft was made. */
  since: number;
}

const savedVsSteam = "Saved vs Steam";
const legendText: Partial<Record<Kind, string>> = {
  saved: savedVsSteam,
  hit: "Under your target",
  gap: "Still to drop",
  zone: "Your target zone",
};

/**
 * Wishlist header: one watched game as a bar of price cells from $0. Today's
 * price fills the bar (outlined where it's already within your target, grey
 * where it still has to drop); lime cells past it are what you save against
 * Steam. Drag the notch, use the arrow keys, or type an exact target; nothing
 * saves until Save, and each game keeps its own unsaved draft while you
 * browse. The verdict is the cards' alert (`alertFor`), so "Lowest ever"
 * needs the same live CheapShark read; the dated low below it says
 * "Previously recorded" once our history read ages out.
 */
export function TargetCells({
  game,
  games,
  selectGame,
  current,
  alert,
  target,
  steamPrice,
  history,
  historyError,
  historyRefreshFailed,
  historyStale,
  retryHistory,
  pending,
  offline,
  unavailable,
  onRetry,
  showRetry = true,
  onSaveTarget,
}: CellsProps) {
  const [width, setWidth] = useState(0);
  // Which way the last game change went, so the next game slides in from it.
  const [direction, setDirection] = useState(1);
  const [drafts, setDrafts] = useState<Partial<Record<number, Draft>>>({});
  const [preview, setPreview] = useState<number>();
  const [feedback, setFeedback] = useState<{
    game: typeof game;
    text: string;
    /** The completed save it reports; any later save, from this editor or
        the game's card, supersedes it (see target-edits). */
    edit: number;
  }>();
  const [outageFeedbackGame, setOutageFeedbackGame] = useState<number>();
  const [saving, setSaving] = useState(false);

  const figure = useRef<HTMLElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    left: number;
    width: number;
    max: number;
    cents: number;
    frame: number;
  }>(null);

  const unsavedId = useId();
  const sameGame = (other: typeof game) =>
    other?.steamAppId === game?.steamAppId && other?.title === game?.title;
  const activeDraft = game ? drafts[game.steamAppId] : undefined;
  const latestEdit = useLatestEdit(game?.steamAppId);
  // A draft the game's card has since saved exactly is done. Forget it, so a
  // later change from the card can't bring it back as unsaved.
  const settled = Object.entries(drafts).flatMap(([key, draft]) =>
    draft?.cents !== undefined &&
    committedSince(Number(key), draft.since, draft.cents)
      ? [key]
      : [],
  );
  if (settled.length)
    setDrafts((all) =>
      Object.fromEntries(
        Object.entries(all).filter(([key]) => !settled.includes(key)),
      ),
    );
  const saved = target === undefined ? undefined : toCents(target);
  const savedTargetLabel =
    saved === undefined
      ? undefined
      : saved === 0
        ? "free target"
        : `${amount(saved)} target`;
  const busy = pending && !offline;
  const liveOffer = !busy && !offline && !unavailable ? current : undefined;
  const free = liveOffer?.cents === 0;
  const canEdit = Boolean(game && liveOffer && !free);
  const readOnly = !canEdit || saving;
  const steam =
    liveOffer && steamPrice !== undefined ? toCents(steamPrice) : undefined;
  const nowAtSteam = steam !== undefined && steam === liveOffer?.cents;
  const pendingTarget = (canEdit ? activeDraft?.cents : undefined) ?? saved;
  const shownTarget = canEdit ? (preview ?? pendingTarget) : saved;
  const dirty =
    canEdit &&
    activeDraft !== undefined &&
    (activeDraft.cents !== undefined
      ? activeDraft.cents !== saved
      : activeDraft.input !== (target?.toString() ?? ""));
  const handleShown = !busy && !free && shownTarget !== undefined;

  const datedLow = history?.allTimeLow;
  const allTimeLowCents = datedLow ? toCents(datedLow.price) : undefined;
  const retained =
    offline ||
    !current ||
    historyRefreshFailed ||
    historyStale ||
    (allTimeLowCents !== undefined && current.cents < allTimeLowCents);
  const lowLabel =
    !busy && datedLow
      ? `${retained ? "Previously recorded low" : "Lowest ever"} ${price(datedLow.price)} · ${monthLabel.format(Date.parse(datedLow.date))} (CheapShark)`
      : undefined;

  // The scale: whole cells from $0 past the highest price on show. During a
  // drag it stays put (the pending target, not the preview, sizes it).
  const low = liveOffer ? allTimeLowCents : undefined;
  const top =
    1.04 *
    Math.max(
      steam ?? 0,
      liveOffer?.cents ?? 0,
      pendingTarget ?? 0,
      low ?? 0,
      1000,
    );
  const minimumCell = Math.ceil(top / maxCells);
  const cell =
    cellSizes.find((size) => size >= minimumCell) ??
    roundUpCellSize(minimumCell);
  const count = Math.ceil(top / cell);
  const max = count * cell;
  const x = (cents: number) => (Math.min(cents, max) / max) * width;
  const kinds = Array.from({ length: count }, (_, index): Kind => {
    if (!liveOffer) return "idle";
    const mid = (index + 0.5) * cell;
    if (mid <= liveOffer.cents)
      return shownTarget === undefined
        ? "price"
        : mid <= shownTarget
          ? "zone"
          : "gap";
    if (shownTarget !== undefined && mid <= shownTarget) return "hit";
    return steam !== undefined && mid <= steam ? "saved" : "empty";
  });
  const legend = (["saved", "hit", "gap", "zone"] as const).filter((kind) =>
    kinds.includes(kind),
  );
  const comparison =
    !lowLabel && liveOffer && legend.includes("saved")
      ? compareToSteam(liveOffer.cents / 100, steamPrice)
      : null;

  const gap =
    shownTarget !== undefined && liveOffer
      ? liveOffer.cents - shownTarget
      : undefined;
  // The saved state takes the cards' alert; while a target is being edited
  // the verdict follows the draft instead.
  const editing = dirty || preview !== undefined;
  const atLow = Boolean(liveOffer && !editing && alert === "ALL_TIME_LOW");
  const verdict = busy ? (
    "Checking…"
  ) : offline ? (
    savedTargetLabel ? (
      `Offline · your ${savedTargetLabel} is saved`
    ) : (
      "Offline · reconnect to check prices"
    )
  ) : !liveOffer ? (
    unavailable ? (
      savedTargetLabel ? (
        `Your ${savedTargetLabel} is saved`
      ) : (
        "Set a target when prices return"
      )
    ) : (
      // The last check aged out; the summary row offers a fresh one.
      "No current price · check again"
    )
  ) : free ? (
    "Free right now: no target needed."
  ) : atLow ? (
    "Lowest ever"
  ) : shownTarget === undefined ? (
    <>
      Set a target:{" "}
      <span className="target-cells-wide-hint">drag the cells or type one</span>
      <span className="target-cells-phone-hint">tap or drag the cells</span>
    </>
  ) : gap === undefined ? (
    "Target saved"
  ) : gap <= 0 ? (
    "At your price"
  ) : (
    `${amount(gap)} above your target`
  );
  const positive = free || atLow || (gap !== undefined && gap <= 0);
  const historyStatus =
    !busy && !offline && (liveOffer || !unavailable)
      ? historyError
        ? "Gemuzu’s price history didn’t load"
        : historyRefreshFailed
          ? "Couldn’t refresh price history"
          : undefined
      : undefined;
  const saveStatus =
    !offline && preview === undefined
      ? ((feedback && sameGame(feedback.game) && feedback.edit === latestEdit
          ? feedback.text
          : undefined) ??
        (activeDraft?.errorEdit === latestEdit ? activeDraft.error : undefined))
      : undefined;
  // During an outage or a re-check the result stands alone; an aged price
  // keeps its "check again" prompt after it.
  const feedbackOnly =
    saveStatus !== undefined && !liveOffer && (unavailable || busy);
  // Keep the mutation result through a re-check, then retire it when a live
  // price returns so the status never announces the old result again.
  if (game) {
    const id = game.steamAppId;
    if (feedbackOnly && outageFeedbackGame !== id) {
      setOutageFeedbackGame(id);
    } else if (liveOffer && outageFeedbackGame === id) {
      setOutageFeedbackGame(undefined);
      setFeedback(undefined);
      if (activeDraft?.error)
        setDrafts({ ...drafts, [id]: { ...activeDraft, error: undefined } });
    }
  }

  useEffect(() => {
    const element = figure.current;
    if (!element) return;
    let inView = false;
    const syncIdle = () =>
      element.toggleAttribute("data-idle", !inView || document.hidden);
    const observer = new IntersectionObserver((entries) => {
      inView = entries.at(-1)?.isIntersecting === true;
      syncIdle();
    });
    syncIdle();
    observer.observe(element);
    document.addEventListener("visibilitychange", syncIdle);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncIdle);
    };
  }, []);

  useLayoutEffect(() => {
    const element = row.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (drag.current) cancelAnimationFrame(drag.current.frame);
    };
  }, []);

  useLayoutEffect(() => {
    // The first move can create a handle that was absent at pointerdown.
    const active = drag.current;
    if (active && handle.current && !handle.current.style.transform)
      handle.current.style.transform = `translateX(${(active.cents / active.max) * active.width}px)`;
    const container = labels.current;
    if (!container) return;
    // Keep labels centred on their markers where space allows; pack each row
    // from both ends so neighbours never overlap and none leaves the scale.
    const placeLabels = () => {
      for (const labelRow of container.children) {
        const available = labelRow.clientWidth;
        const items = Array.from(
          labelRow.querySelectorAll<HTMLElement>("[data-anchor]"),
        )
          .map((element) => ({
            element,
            anchor: Number(element.dataset.anchor),
            width: element.offsetWidth,
            left: 0,
          }))
          .sort((a, b) => a.anchor - b.anchor);
        let start = 0;
        for (const item of items) {
          item.left = Math.max(start, item.anchor - item.width / 2);
          start = item.left + item.width + 6;
        }
        let end = available;
        for (const item of items.reverse()) {
          item.left = Math.max(0, Math.min(item.left, end - item.width));
          item.element.style.transform = `translateX(${item.left}px)`;
          end = item.left - 6;
        }
      }
    };
    placeLabels();
    const observer = new ResizeObserver(placeLabels);
    for (const label of container.querySelectorAll("[data-anchor]"))
      observer.observe(label);
    return () => observer.disconnect();
  });

  function edit(
    cents: number | undefined,
    input = cents === undefined ? "" : String(cents / 100),
  ) {
    if (!game) return;
    const id = game.steamAppId;
    selectGame(id);
    setFeedback(undefined);
    setDrafts((all) => ({ ...all, [id]: { cents, input, since: latestEdit } }));
  }

  function forget(steamAppId: number) {
    setDrafts((all) => {
      const { [steamAppId]: _dropped, ...rest } = all;
      return rest;
    });
  }

  function cancel() {
    if (game) forget(game.steamAppId);
    setFeedback(undefined);
  }

  // Browsing keeps every game's draft; only Save or Cancel clears one.
  function switchGame(steamAppId: number) {
    if (drag.current) finishDrag(drag.current.id, false);
    setFeedback(undefined);
    selectGame(steamAppId);
  }

  function cycleGame(offset: number) {
    const index = games.findIndex(
      ({ steamAppId }) => steamAppId === game?.steamAppId,
    );
    const next = games[(index + offset + games.length) % games.length];
    if (!next) return;
    setDirection(offset);
    switchGame(next.steamAppId);
  }

  async function saveTarget(cents: number | undefined) {
    if (!game || saving || drag.current) return;
    const id = game.steamAppId;
    const fromDraft = activeDraft !== undefined;
    selectGame(id);
    setSaving(true);
    setFeedback(undefined);
    try {
      await onSaveTarget(id, cents === undefined ? undefined : cents / 100);
      forget(id);
      setFeedback({
        game,
        text: cents === undefined ? "Target cleared." : "Target saved.",
        edit: recordEdit(id, { cents }),
      });
    } catch {
      // The only Try again nearby re-checks prices, so a failed clear says
      // what still holds instead.
      const error =
        cents === undefined
          ? `Couldn’t clear target. Your ${savedTargetLabel ?? "target"} is still saved.`
          : "Couldn’t save. Please try again.";
      const edit = recordEdit(id);
      // A failed draft keeps its value and its error with its game.
      if (cents !== undefined && fromDraft)
        setDrafts((all) => {
          const draft = all[id];
          return draft
            ? { ...all, [id]: { ...draft, error, errorEdit: edit } }
            : all;
        });
      else setFeedback({ game, text: error, edit });
    } finally {
      setSaving(false);
    }
  }

  function onEditorKey(event: KeyboardEvent) {
    if (readOnly) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (drag.current) finishDrag(drag.current.id, false);
      cancel();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (dirty && activeDraft.cents !== undefined)
        void saveTarget(activeDraft.cents);
    }
  }

  function onSliderKey(event: KeyboardEvent<HTMLDivElement>) {
    onEditorKey(event);
    if (readOnly || drag.current || shownTarget === undefined) return;
    const step = event.shiftKey ? 500 : 50;
    let next: number;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowDown":
        next = shownTarget - step;
        break;
      case "ArrowRight":
      case "ArrowUp":
        next = shownTarget + step;
        break;
      case "PageDown":
        next = shownTarget - 500;
        break;
      case "PageUp":
        next = shownTarget + 500;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        if (steam === undefined) return;
        next = steam;
        break;
      default:
        return;
    }
    event.preventDefault();
    edit(Math.min(maxTargetCents, Math.max(0, next)));
  }

  function moveDrag(clientX: number) {
    const active = drag.current;
    if (!active) return;
    const raw = ((clientX - active.left) / active.width) * active.max;
    const limit = Math.floor(Math.min(maxTargetCents, active.max) / 50) * 50;
    active.cents = Math.min(limit, Math.max(0, Math.round(raw / 50) * 50));
    if (handle.current)
      handle.current.style.transform = `translateX(${(active.cents / active.max) * active.width}px)`;
    if (active.frame === 0) {
      active.frame = requestAnimationFrame(() => {
        active.frame = 0;
        setPreview(active.cents);
      });
    }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (readOnly || !game || event.button !== 0 || drag.current) return;
    const rect = row.current?.getBoundingClientRect();
    if (!rect?.width) return;
    const onHandle = Boolean(handle.current?.contains(event.target as Node));
    const offset =
      onHandle && handle.current
        ? event.clientX - (handle.current.getBoundingClientRect().left + 22)
        : 0;
    // Focus for keyboard follow-up, without the keyboard focus ring.
    if (onHandle)
      handle.current?.focus({
        preventScroll: true,
        focusVisible: false,
      } as FocusOptions);
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    selectGame(game.steamAppId);
    figure.current?.setAttribute("data-dragging", "");
    drag.current = {
      id: event.pointerId,
      left: rect.left + offset,
      width: rect.width,
      max,
      cents: pendingTarget ?? 0,
      frame: 0,
    };
    if (!onHandle) moveDrag(event.clientX);
  }

  function finishDrag(id: number, commit: boolean) {
    const active = drag.current;
    if (active?.id !== id) return;
    cancelAnimationFrame(active.frame);
    drag.current = null;
    const surface = row.current?.parentElement;
    if (surface?.hasPointerCapture(id)) surface.releasePointerCapture(id);
    if (commit && canEdit) edit(active.cents);
    handle.current?.style.removeProperty("transform");
    figure.current?.removeAttribute("data-dragging");
    setPreview(undefined);
  }

  const at = (cents: number) => ({ "--x": `${x(cents)}px` }) as CSSProperties;

  return (
    <figure
      ref={figure}
      className="target-cells"
      role="group"
      aria-label="Price watch"
      aria-busy={busy}
      data-idle=""
      data-met={positive || undefined}
      style={{ "--watch-shift": `${direction * 10}px` } as CSSProperties}
    >
      <div className="target-cells-header">
        {/* The game reads as itself (art and title); a transparent select
            over it picks another. */}
        <div className="watch-picker">
          {game && (
            <div
              key={game.steamAppId}
              className="watch-identity"
              aria-hidden={games.length > 1}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={headerArt(game.steamAppId)}
                alt=""
                width={66}
                height={31}
                onError={(event) => {
                  event.currentTarget.hidden = true;
                }}
              />
              <span className="target-cells-title">{game.title}</span>
            </div>
          )}
          {game && games.length > 1 && (
            <select
              className="target-cells-game"
              aria-label="Game"
              value={game.steamAppId}
              disabled={saving}
              onChange={(event) => {
                const from = games.findIndex(
                  ({ steamAppId }) => steamAppId === game.steamAppId,
                );
                setDirection(event.currentTarget.selectedIndex < from ? -1 : 1);
                switchGame(Number(event.currentTarget.value));
              }}
            >
              {games.map(({ steamAppId, title }) => (
                <option key={steamAppId} value={steamAppId}>
                  {title}
                </option>
              ))}
            </select>
          )}
        </div>
        {game && games.length > 1 && (
          <>
            {([-1, 1] as const).map((direction) => (
              <button
                key={direction}
                type="button"
                className="target-cells-cycle"
                aria-label={direction === -1 ? "Previous game" : "Next game"}
                disabled={saving}
                onClick={() => cycleGame(direction)}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d={direction === -1 ? "m10 3-5 5 5 5" : "m6 3 5 5-5 5"}
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            ))}
          </>
        )}
      </div>

      <p className="target-cells-price">
        {liveOffer ? (
          // Keyed by game: switching games fades the new price in.
          <span key={game?.steamAppId} className="target-cells-swap">
            <strong>{price(liveOffer.cents / 100)}</strong> at {liveOffer.store}
          </span>
        ) : busy ? (
          <span className="target-cells-placeholder" aria-hidden="true" />
        ) : (
          <strong className="target-cells-muted">No live price</strong>
        )}
      </p>
      {/* The slider announces draft values; the status announces save feedback. */}
      <p
        className="target-cells-verdict"
        role="status"
        aria-live={
          preview !== undefined || (dirty && !saveStatus) ? "off" : "polite"
        }
        data-positive={positive || undefined}
      >
        {saveStatus && (feedbackOnly ? saveStatus : `${saveStatus} `)}
        {!feedbackOnly && verdict}
      </p>

      <div className="target-cells-scale">
        <div
          className="target-cells-surface"
          data-editable={!readOnly || undefined}
          onPointerDown={startDrag}
          onPointerMove={(event) => {
            if (drag.current?.id === event.pointerId && canEdit)
              moveDrag(event.clientX);
          }}
          onPointerUp={(event) => finishDrag(event.pointerId, true)}
          onPointerCancel={(event) => finishDrag(event.pointerId, false)}
          onLostPointerCapture={(event) => finishDrag(event.pointerId, false)}
        >
          <div className="target-cells-row" ref={row}>
            <div
              key={liveOffer ? game?.steamAppId : "idle"}
              className="target-cells-cells"
              aria-hidden="true"
            >
              {kinds.map((kind, index) => (
                <span
                  key={index}
                  className="target-cell"
                  data-kind={kind}
                  style={{ "--i": index } as CSSProperties}
                />
              ))}
            </div>
            {steam !== undefined && (
              <span
                className="target-cells-steam"
                style={at(steam)}
                aria-hidden="true"
              />
            )}
            {low !== undefined && (
              <span
                className="target-cells-low-mark"
                role="img"
                aria-label={lowLabel}
                style={at(low)}
              />
            )}
            {liveOffer && (
              <span
                className="target-cells-now"
                style={at(liveOffer.cents)}
                aria-hidden="true"
              />
            )}
            {handleShown && (
              <div
                ref={handle}
                className="target-cells-handle"
                style={at(pendingTarget ?? 0)}
                role="slider"
                tabIndex={0}
                aria-label="Target price"
                aria-valuemin={0}
                aria-valuemax={max / 100}
                aria-valuenow={shownTarget / 100}
                aria-valuetext={`${amount(shownTarget)} target`}
                aria-describedby={dirty ? unsavedId : undefined}
                aria-disabled={readOnly || undefined}
                onKeyDown={onSliderKey}
              />
            )}
          </div>
        </div>
        <div ref={labels} className="target-cells-labels" aria-hidden="true">
          <div className="target-cells-label-row">
            {handleShown && (
              <span
                className="target-cells-label target-cells-target-label"
                data-anchor={inset + x(shownTarget)}
              >
                {shownTarget === 0
                  ? "Free target"
                  : `Target ${amount(shownTarget)}`}
              </span>
            )}
          </div>
          <div className="target-cells-label-row">
            {!busy && (
              <span className="target-cells-label" data-anchor={inset}>
                $0
              </span>
            )}
            {liveOffer && !nowAtSteam && (
              <span
                className="target-cells-label target-cells-now-label"
                data-anchor={inset + x(liveOffer.cents)}
              >
                Now
              </span>
            )}
            {steam !== undefined && (
              <span
                className="target-cells-label target-cells-steam-label"
                data-anchor={inset + x(steam)}
              >
                {nowAtSteam && "Now · "}Steam {amount(steam)}
              </span>
            )}
            {!busy && (steam === undefined || x(steam) < width - 120) && (
              <span
                className="target-cells-label target-cells-max-label"
                data-anchor={inset + width}
              >
                {amount(max)}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="target-cells-foot">
        <div>
          <p className="target-cells-low">{lowLabel}</p>
          {comparison?.kind === "cheaper" && (
            <p className="target-cells-phone-key">
              {savedVsSteam}: {amount(comparison.savingCents)}
            </p>
          )}
        </div>
        {/* Always rendered: it holds its row while prices load. */}
        <ul className="target-cells-legend" aria-label="Key">
          {liveOffer &&
            legend.map((kind) => (
              <li key={kind}>
                <span
                  className="target-cell"
                  data-kind={kind}
                  aria-hidden="true"
                />
                {legendText[kind]}
              </li>
            ))}
        </ul>
      </div>

      <div className="target-cells-actions">
        {canEdit && (
          <input
            aria-label="Target price"
            type="number"
            inputMode="decimal"
            step="0.01"
            min={0}
            max={maxTargetCents / 100}
            value={activeDraft?.input ?? target ?? ""}
            placeholder="Target $"
            aria-describedby={dirty ? unsavedId : undefined}
            disabled={saving}
            onChange={(event) => {
              const input = event.currentTarget;
              edit(
                input.validity.valid && Number.isFinite(input.valueAsNumber)
                  ? toCents(input.valueAsNumber)
                  : undefined,
                input.value,
              );
            }}
            onKeyDown={onEditorKey}
          />
        )}
        {dirty && (
          <>
            <span id={unsavedId} className="target-cells-unsaved">
              Unsaved
            </span>
            <button
              type="button"
              className="target-cells-save"
              disabled={saving || activeDraft.cents === undefined}
              onClick={() => void saveTarget(activeDraft.cents)}
            >
              Save target
            </button>
            <button
              type="button"
              className="target-cells-cancel"
              disabled={saving}
              onClick={cancel}
            >
              Cancel
            </button>
          </>
        )}
        {historyStatus && !dirty && preview === undefined && (
          <span className="target-cells-status">{historyStatus}</span>
        )}
        {historyStatus && preview === undefined && (
          <button
            type="button"
            className="target-cells-link"
            onClick={retryHistory}
          >
            Retry history
          </button>
        )}
        {!busy && !free && saved !== undefined && !dirty && (
          <button
            type="button"
            className="target-cells-link"
            disabled={saving || offline}
            onClick={() => void saveTarget(undefined)}
          >
            Clear target
          </button>
        )}
        {showRetry && unavailable && !offline && !busy && (
          <button type="button" className="target-cells-link" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </figure>
  );
}
