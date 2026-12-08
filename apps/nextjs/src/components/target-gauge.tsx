"use client";

import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { useLayoutEffect, useRef, useState } from "react";

import { toCents } from "@acme/validators";

import type { useWishlistPriceChart } from "./price-chart";
import { money, price } from "./game-ui";

type GaugeProps = ReturnType<typeof useWishlistPriceChart> & {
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
const amount = (cents: number) => money(cents / 100);
const position = (x: number) => ({ "--x": `${x}px` }) as CSSProperties;

function Verdict({ text, positive }: { text: string; positive: boolean }) {
  const [current, setCurrent] = useState({ text, positive });
  const [previous, setPrevious] = useState<typeof current>();
  if (text !== current.text || positive !== current.positive) {
    setPrevious(current);
    setCurrent({ text, positive });
  }

  return (
    <div className="target-gauge-verdict">
      {previous && (
        <span
          key={previous.text}
          className="target-gauge-chip"
          data-positive={previous.positive || undefined}
          aria-hidden="true"
        >
          {previous.text}
        </span>
      )}
      <span
        key={text}
        className="target-gauge-chip"
        data-positive={positive || undefined}
      >
        {text}
      </span>
    </div>
  );
}

export function TargetGauge({
  game,
  games,
  selectGame,
  current,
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
}: GaugeProps) {
  const [width, setWidth] = useState(0);
  const [draft, setDraft] = useState<{
    game: typeof game;
    input: string;
    cents: number | undefined;
  }>();
  const [preview, setPreview] = useState<number>();
  const [feedback, setFeedback] = useState<{
    game: typeof game;
    text: string;
  }>();
  const [saving, setSaving] = useState(false);

  const figure = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    left: number;
    width: number;
    max: number;
    cents: number;
    frame: number;
  }>(null);

  const sameGame = (other: typeof game) =>
    other?.steamAppId === game?.steamAppId && other?.title === game?.title;
  const activeDraft = sameGame(draft?.game) ? draft : undefined;
  const saved = target === undefined ? undefined : toCents(target);
  const busy = pending && !offline;
  const liveOffer = !busy && !offline && !unavailable ? current : undefined;
  const free = liveOffer?.cents === 0;
  const canEdit = Boolean(game && liveOffer && !free);
  const readOnly = !canEdit || saving;
  const steam =
    liveOffer && steamPrice !== undefined ? toCents(steamPrice) : undefined;
  const pendingTarget = (canEdit ? activeDraft?.cents : undefined) ?? saved;
  const shownTarget = canEdit ? (preview ?? pendingTarget) : saved;
  const dirty =
    canEdit &&
    activeDraft !== undefined &&
    (activeDraft.cents !== undefined
      ? activeDraft.cents !== saved
      : activeDraft.input !== (target?.toString() ?? ""));
  const pinShown = !busy && !free && shownTarget !== undefined;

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
      ? retained
        ? `Previously recorded low ${price(datedLow.price)} · ${monthLabel.format(Date.parse(datedLow.date))} (CheapShark)`
        : `Lowest ever ${price(datedLow.price)} · ${monthLabel.format(Date.parse(datedLow.date))} (CheapShark)`
      : undefined;
  const low = liveOffer ? allTimeLowCents : undefined;
  const max =
    1.05 *
    (Math.max(
      steam ?? 0,
      liveOffer?.cents ?? 0,
      pendingTarget ?? 0,
      allTimeLowCents ?? 0,
    ) || 50);
  const x = (cents: number) => (cents / max) * width;
  const nowLabel = liveOffer
    ? // Short, so it never crowds the Steam label; the store is named in the
      // sentence under the scale.
      `Now ${amount(liveOffer.cents)}${liveOffer.steamOnly ? " at Steam" : ""}`
    : undefined;
  const gap =
    shownTarget !== undefined && liveOffer
      ? liveOffer.cents - shownTarget
      : undefined;
  const atLow = Boolean(
    shownTarget !== undefined &&
      liveOffer &&
      !retained &&
      liveOffer.cents === low,
  );
  const verdict = busy
    ? "Checking…"
    : free
      ? "Free right now"
      : atLow
        ? "Lowest ever"
        : shownTarget === undefined
          ? "Set a target"
          : gap === undefined
            ? "Target saved"
            : gap <= 0
              ? "At your price"
              : `${amount(gap)} above target`;
  const liveLine = offline
    ? saved === undefined
      ? "Offline · reconnect to check prices"
      : "Offline · your target is saved"
    : busy
      ? undefined
      : !liveOffer
        ? "Prices return when stores respond."
        : free
          ? "Free now: no target needed."
          : shownTarget !== undefined && gap !== undefined
            ? gap <= 0
              ? `At ${amount(shownTarget)}: ${liveOffer.store}’s ${amount(liveOffer.cents)} meets it now.`
              : `At ${amount(shownTarget)}: ${amount(gap)} below today’s best price (${amount(liveOffer.cents)} at ${liveOffer.store}).`
            : undefined;
  const historyStatus =
    !busy && !offline && (liveOffer || !unavailable)
      ? historyError
        ? "Gemuzu’s price history didn’t load"
        : historyRefreshFailed
          ? "Couldn’t refresh price history"
          : undefined
      : undefined;
  const saveStatus =
    !busy && !offline && preview === undefined && sameGame(feedback?.game)
      ? feedback?.text
      : undefined;
  const showHistoryStatus =
    historyStatus && canEdit && preview === undefined && !dirty && !saveStatus;

  useLayoutEffect(() => {
    const element = track.current;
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
    // The first move can create a pin and fill that were absent at pointerdown.
    const active = drag.current;
    if (active) {
      const fraction = active.cents / active.max;
      if (pin.current && !pin.current.style.transform)
        pin.current.style.transform = `translateX(${fraction * active.width}px)`;
      if (fill.current && !fill.current.style.transform)
        fill.current.style.transform = `scaleX(${fraction})`;
    }
    const container = labels.current;
    if (!container) return;
    // Keep labels centered on their markers where space allows. Pack each row
    // from both ends when nearby labels would overlap or run out of room.
    const placeLabels = () => {
      for (const row of container.children) {
        const available = row.clientWidth;
        const items = Array.from(
          row.querySelectorAll<HTMLElement>("[data-anchor]"),
        )
          .map((element) => ({
            element,
            anchor: Number(element.dataset.anchor),
            beside: element.classList.contains("target-gauge-target-label"),
            width: element.offsetWidth,
            left: 0,
          }))
          .sort((a, b) => a.anchor - b.anchor);
        let start = 0;
        for (const item of items) {
          const centered = item.anchor - item.width / 2;
          const right = item.anchor + 6;
          const left = item.anchor - item.width - 6;
          const preferred = item.beside
            ? right + item.width <= available
              ? right
              : left
            : centered;
          item.left = Math.max(start, preferred);
          start = item.left + item.width + 4;
        }
        let end = available;
        for (const item of items.reverse()) {
          item.left = Math.max(0, Math.min(item.left, end - item.width));
          item.element.style.transform = `translateX(${item.left}px)`;
          end = item.left - 4;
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
    selectGame(game.steamAppId);
    setFeedback(undefined);
    setDraft({ game, cents, input });
  }

  function cancel() {
    setDraft(undefined);
    setFeedback(undefined);
  }

  function switchGame(steamAppId: number) {
    if (drag.current) finishDrag(drag.current.id, false);
    cancel();
    selectGame(steamAppId);
  }

  function cycleGame(offset: number) {
    const index = games.findIndex(
      ({ steamAppId }) => steamAppId === game?.steamAppId,
    );
    const next = games[(index + offset + games.length) % games.length];
    if (next) switchGame(next.steamAppId);
  }

  async function saveTarget(cents: number | undefined) {
    if (!game || saving || drag.current) return;

    selectGame(game.steamAppId);
    setSaving(true);
    setFeedback(undefined);
    try {
      await onSaveTarget(
        game.steamAppId,
        cents === undefined ? undefined : cents / 100,
      );
      setDraft(undefined);
      setFeedback({ game, text: "Target saved." });
    } catch {
      setFeedback({ game, text: "Couldn’t save. Please try again." });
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
        next = shownTarget - step;
        break;
      case "ArrowRight":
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
    const fraction = active.cents / active.max;
    if (pin.current)
      pin.current.style.transform = `translateX(${fraction * active.width}px)`;
    if (fill.current) fill.current.style.transform = `scaleX(${fraction})`;
    if (active.frame === 0) {
      active.frame = requestAnimationFrame(() => {
        active.frame = 0;
        setPreview(active.cents);
      });
    }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (readOnly || !game || event.button !== 0 || drag.current) return;
    const rect = track.current?.getBoundingClientRect();
    if (!rect?.width) return;

    const onPin = Boolean(pin.current?.contains(event.target as Node));
    const offset =
      onPin && pin.current
        ? event.clientX - (pin.current.getBoundingClientRect().left + 22)
        : 0;
    // Focus for keyboard follow-up, without the keyboard focus ring.
    if (onPin)
      pin.current?.focus({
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
    if (!onPin) moveDrag(event.clientX);
  }

  function finishDrag(id: number, commit: boolean) {
    const active = drag.current;
    if (active?.id !== id) return;
    cancelAnimationFrame(active.frame);
    drag.current = null;
    const surface = track.current?.parentElement;
    if (surface?.hasPointerCapture(id)) surface.releasePointerCapture(id);
    if (commit && canEdit) edit(active.cents);
    pin.current?.style.removeProperty("transform");
    fill.current?.style.removeProperty("transform");
    figure.current?.removeAttribute("data-dragging");
    setPreview(undefined);
  }

  // The target owns the row above the track; Now always sits below it.
  const nowAbove = false;
  const now = nowLabel && liveOffer && (
    <span
      className="target-gauge-label target-gauge-now-label"
      data-anchor={22 + x(liveOffer.cents)}
    >
      {nowLabel}
    </span>
  );

  return (
    <figure
      ref={figure}
      className="target-gauge"
      role="group"
      aria-label="Target gauge"
      aria-busy={busy}
    >
      <div className="target-gauge-header">
        {game && games.length > 1 ? (
          <>
            <select
              className="target-gauge-game"
              aria-label="Game"
              value={game.steamAppId}
              disabled={saving}
              onChange={(event) =>
                switchGame(Number(event.currentTarget.value))
              }
            >
              {games.map(({ steamAppId, title }) => (
                <option key={steamAppId} value={steamAppId}>
                  {title}
                </option>
              ))}
            </select>
            {([-1, 1] as const).map((direction) => (
              <button
                key={direction}
                type="button"
                className="target-gauge-cycle"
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
        ) : (
          <p className="target-gauge-title">{game?.title}</p>
        )}
        <Verdict
          text={verdict}
          positive={free || atLow || (gap !== undefined && gap <= 0)}
        />
      </div>

      <div className="target-gauge-scale">
        <div
          className="target-gauge-surface"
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
          <div className="target-gauge-track" ref={track}>
            {pinShown && liveOffer && (
              <div
                ref={fill}
                className="target-gauge-fill"
                style={
                  { "--fill": (pendingTarget ?? 0) / max } as CSSProperties
                }
              />
            )}
            {steam !== undefined && (
              <span
                className="target-gauge-marker target-gauge-steam"
                style={position(x(steam))}
                aria-hidden="true"
              />
            )}
            {low !== undefined && (
              <span
                className="target-gauge-marker target-gauge-low"
                role="img"
                aria-label={lowLabel}
                style={position(x(low))}
              />
            )}
            {liveOffer && (
              <span
                className="target-gauge-marker target-gauge-now"
                style={position(x(liveOffer.cents))}
                aria-hidden="true"
              />
            )}
            {pinShown && (
              <div
                ref={pin}
                className="target-gauge-marker target-gauge-pin"
                style={position(x(pendingTarget ?? 0))}
                role="slider"
                tabIndex={0}
                aria-label="Target price"
                aria-valuemin={0}
                aria-valuemax={max / 100}
                aria-valuenow={shownTarget / 100}
                aria-valuetext={`${amount(shownTarget)} target`}
                aria-disabled={readOnly || undefined}
                onKeyDown={onSliderKey}
              />
            )}
          </div>
        </div>
        <div ref={labels} className="target-gauge-labels">
          <div className="target-gauge-label-row">
            {pinShown && (
              <span
                className="target-gauge-label target-gauge-target-label"
                data-anchor={22 + x(shownTarget)}
              >
                Target {amount(shownTarget)}
              </span>
            )}
            {nowAbove && now}
          </div>
          <div className="target-gauge-label-row">
            {!busy && (
              <span className="target-gauge-label" data-anchor={22}>
                $0
              </span>
            )}
            {steam !== undefined && (
              <span
                className="target-gauge-label target-gauge-steam-label"
                data-anchor={22 + x(steam)}
              >
                Steam {amount(steam)}
              </span>
            )}
            {!nowAbove && now}
          </div>
          <div className="target-gauge-label-row">
            {lowLabel && (
              <span
                className="target-gauge-label target-gauge-low-label"
                data-anchor={low === undefined ? 0 : 22 + x(low)}
              >
                {lowLabel}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="target-gauge-message">
        <span role="status" aria-live="polite">
          {showHistoryStatus ? historyStatus : (saveStatus ?? liveLine)}
        </span>
        {showHistoryStatus && (
          <>
            {" "}
            <button
              type="button"
              className="target-gauge-link"
              onClick={retryHistory}
            >
              Retry history
            </button>
          </>
        )}
      </div>
      <div className="target-gauge-actions">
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
            <button
              type="button"
              className="target-gauge-save"
              disabled={saving || activeDraft.cents === undefined}
              onClick={() => void saveTarget(activeDraft.cents)}
            >
              Save target
            </button>
            <button
              type="button"
              className="target-gauge-cancel"
              disabled={saving}
              onClick={cancel}
            >
              Cancel
            </button>
          </>
        )}
        {!busy && !free && saved !== undefined && (
          <button
            type="button"
            className="target-gauge-link"
            disabled={saving || offline}
            onClick={() => void saveTarget(undefined)}
          >
            Clear target
          </button>
        )}
        {historyStatus && !showHistoryStatus && preview === undefined && (
          <>
            {!canEdit && <span>{historyStatus}</span>}
            <button
              type="button"
              className="target-gauge-link"
              title={canEdit ? historyStatus : undefined}
              onClick={retryHistory}
            >
              Retry history
            </button>
          </>
        )}
        {showRetry && unavailable && !offline && !busy && (
          <button type="button" className="target-gauge-link" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </figure>
  );
}
