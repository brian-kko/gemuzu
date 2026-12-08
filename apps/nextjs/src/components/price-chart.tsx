"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useQueries } from "@tanstack/react-query";

import type { RouterOutputs } from "@acme/api";
import {
  compareToSteam,
  needsBaseGameTargetConfirmation,
  PRICE_CACHE_TTL_MS,
  toCents,
} from "@acme/validators";

import type { useWishlistPrices } from "./price-ui";
import { useTRPC } from "~/trpc/react";
import { plural, price, storeName } from "./game-ui";
import {
  usePriceClock,
  usePriceDeadline,
  useRelativeTime,
  watchTitle,
} from "./price-ui";

type WatchRows = ReturnType<typeof useWishlistPrices>["rows"];
type History = RouterOutputs["backlog"]["getPriceHistory"];

const periods = [30, 90, 365] as const;
type Period = (typeof periods)[number];
const periodKey = "gemuzu-wishlist-price-period";
const noSavedPeriod = () => undefined;

function readPeriod() {
  try {
    const saved = Number(localStorage.getItem(periodKey));
    return periods.find((period) => period === saved);
  } catch {
    return undefined;
  }
}

function subscribePeriod(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

const dayMs = 24 * 60 * 60 * 1000;
const dayNumber = (date: string | number) =>
  Math.floor((typeof date === "string" ? Date.parse(date) : date) / dayMs);
const dayLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function checkedPrice(row: WatchRows[number]) {
  const current = row.prices?.currentPrice;
  if (
    current == null ||
    (row.state !== "live" && row.state !== "steam-only") ||
    typeof row.checkedAt !== "number"
  )
    return undefined;

  return {
    cents: toCents(current),
    day: dayNumber(row.checkedAt),
    checkedAt: row.checkedAt,
    storeId:
      row.prices?.deals[0]?.storeID ??
      (row.state === "steam-only" ? "1" : null),
  };
}

function gapToTarget(
  target: number | undefined,
  current: ChartPoint | undefined,
) {
  if (!current?.cents) return undefined;
  const comparison = compareToSteam(current.cents / 100, target);
  if (!comparison) return undefined;
  if (comparison.kind === "cheaper") return -comparison.savingCents;
  if (comparison.kind === "steam-cheaper") return comparison.extraCents;
  return 0;
}

export function useWishlistPriceChart(
  rows: WatchRows,
  pending: boolean,
  offline: boolean,
) {
  const savedPeriod = useSyncExternalStore(
    subscribePeriod,
    readPeriod,
    noSavedPeriod,
  );
  const [selectedPeriod, setPeriod] = useState<Period>();
  const [selectedGame, selectGame] = useState<number>();
  const [mountedDay] = useState(() => dayNumber(Date.now()));
  const trpc = useTRPC();
  const histories = useQueries({
    queries: rows.map(({ item }) =>
      // Wait for the first price checks to give today's snapshots a chance to land.
      trpc.backlog.getPriceHistory.queryOptions(
        { steamAppId: item.steamAppId, days: 365 },
        {
          enabled: !pending && !offline,
          retry: false,
          staleTime: 5 * 60 * 1000,
        },
      ),
    ),
  });
  const watches = rows.map((row, index) => {
    const history = histories[index];
    const current = checkedPrice(row);
    const today = Math.max(
      mountedDay,
      current?.day ?? mountedDay,
      dayNumber(history?.dataUpdatedAt ?? 0),
    );
    const { points, lowestCents } = observedPoints(
      history?.data,
      current,
      today,
    );
    const target =
      current?.cents === 0 ||
      needsBaseGameTargetConfirmation(row.item.title, row.prices?.title)
        ? undefined
        : row.item.targetPrice;
    return {
      game: {
        steamAppId: row.item.steamAppId,
        title: watchTitle(row.item, row.prices),
      },
      current,
      history,
      today,
      points,
      lowestCents,
      target,
      segments: segmentCount(points),
      gap: gapToTarget(target, current),
    };
  });
  const closest = watches.reduce<(typeof watches)[number] | undefined>(
    (best, watch) =>
      watch.gap !== undefined &&
      (best?.gap === undefined || Math.abs(watch.gap) < Math.abs(best.gap))
        ? watch
        : best,
    undefined,
  );
  const fallback =
    closest ??
    watches.find(({ current }) => current?.cents === 0) ??
    watches.find(({ current }) => current) ??
    watches[0];
  const richest = watches.reduce(
    (best, watch) => (watch.segments > (best?.segments ?? 0) ? watch : best),
    fallback,
  );
  const selected = watches.find(({ game }) => game.steamAppId === selectedGame);
  const chosen = selected ?? richest;
  const historyPending = histories.some(({ isPending }) => isPending);
  const loading =
    !offline &&
    (selected
      ? Boolean(selected.history?.isPending)
      : historyPending && !richest?.segments);
  const view = chartWindow(
    chosen?.points ?? [],
    chosen?.today ?? mountedDay,
    chosen?.history?.data,
    selectedPeriod ?? savedPeriod,
  );
  const drawChart = !loading && view.drawable;
  const recorded = chosen?.points[0];
  const lowestCents = chosen?.lowestCents;
  const observedLow =
    drawChart && recorded && lowestCents !== undefined
      ? {
          price: lowestCents / 100,
          since: dayLabel.format(recorded.day * dayMs).replace(" ", "\u00a0"),
        }
      : undefined;
  const gap = chosen?.gap;
  // The low is only current while both our history read and CheapShark's
  // own read behind it are fresh (the server can reuse a read for minutes).
  const chosenHistory = chosen?.history;
  const lowCheckedAt = Date.parse(
    chosenHistory?.data?.allTimeLow?.checkedAt ?? "",
  );
  const lowExpiresAt = Number.isFinite(lowCheckedAt)
    ? lowCheckedAt + PRICE_CACHE_TTL_MS
    : undefined;
  usePriceDeadline(lowExpiresAt);
  const now = usePriceClock();
  const lowExpired = lowExpiresAt !== undefined && now >= lowExpiresAt;
  const historyReadAt = chosenHistory?.dataUpdatedAt ?? 0;
  const historyStale = Boolean(
    chosenHistory?.data && (chosenHistory.isStale || lowExpired),
  );
  // Offers recheck on their own timer; when the charted game's offer was
  // checked after the stale reads, read the history again (once per offer
  // check, so a failing read waits for Retry history or the next check).
  const offerCheckedAt = chosen?.current?.checkedAt;
  const readAt = Math.min(
    historyReadAt,
    Number.isFinite(lowCheckedAt) ? lowCheckedAt : historyReadAt,
  );
  const chosenAppId = chosen?.game.steamAppId;
  // The last offer check each game re-read its history for, so switching
  // games and back doesn't retry the same check again.
  const reread = useRef(new Map<number, number>());
  const refetchChosenHistory = chosenHistory?.refetch;
  const historyFetching = Boolean(chosenHistory?.isFetching);
  useEffect(() => {
    if (
      offline ||
      pending ||
      !historyStale ||
      historyFetching ||
      chosenAppId === undefined ||
      offerCheckedAt === undefined ||
      reread.current.get(chosenAppId) === offerCheckedAt ||
      offerCheckedAt <= readAt
    )
      return;
    reread.current.set(chosenAppId, offerCheckedAt);
    void refetchChosenHistory?.();
  }, [
    offline,
    pending,
    historyStale,
    historyFetching,
    chosenAppId,
    offerCheckedAt,
    readAt,
    refetchChosenHistory,
  ]);

  return {
    game: chosen?.game,
    games: watches.map(({ game }) => game),
    selectGame,
    heading:
      gap === undefined
        ? undefined
        : gap <= 0
          ? "at your price"
          : `${price(gap / 100)} above your\u00a0target`,
    current: chosen?.current,
    target: chosen?.target,
    today: chosen?.today ?? mountedDay,
    history: chosen?.history?.data,
    // Failed to load, or loaded but the snapshot store didn't answer.
    historyError:
      chosen?.history?.data?.historyUnavailable === true
        ? true
        : Boolean(chosen?.history?.isError && !chosen.history.data),
    // A refresh failed but an earlier series is kept: say so, offer a retry.
    historyRefreshFailed: Boolean(
      chosen?.history?.isError && chosen.history.data,
    ),
    // The history read has aged out: its low is what we last read.
    historyStale,
    retryHistory: () => void chosen?.history?.refetch(),
    loading,
    view,
    drawChart,
    observedLow,
    changePeriod: (period: Period) => {
      setPeriod(period);
      try {
        localStorage.setItem(periodKey, String(period));
      } catch {
        // The control still works when storage is disabled.
      }
    },
  };
}

interface ChartPoint {
  day: number;
  cents: number;
  storeId: string | null;
}

function observedPoints(
  history: History | undefined,
  current: ChartPoint | undefined,
  today: number,
) {
  const observed = new Map<number, ChartPoint>();
  let lowestCents: number | undefined;
  for (const point of history?.points ?? []) {
    const day = dayNumber(point.date);
    if (!(day >= today - 364 && day <= today)) continue;
    const cents = toCents(point.price);
    observed.set(day, { day, cents, storeId: point.storeId });
    lowestCents = Math.min(lowestCents ?? cents, cents);
  }
  // The live check replaces the mark for that day, while the stored low still counts.
  if (current && current.day >= today - 364) {
    observed.set(current.day, current);
    lowestCents = Math.min(lowestCents ?? current.cents, current.cents);
  }
  return {
    points: [...observed.values()].sort((a, b) => a.day - b.day),
    lowestCents,
  };
}

function segmentCount(points: ChartPoint[]) {
  return points.reduce(
    (count, point, index) =>
      count + Number(points[index - 1]?.day === point.day - 1),
    0,
  );
}

function chartWindow(
  allPoints: ChartPoint[],
  today: number,
  history: History | undefined,
  requestedPeriod: Period | undefined,
) {
  const firstDay = history?.observedSince
    ? dayNumber(history.observedSince)
    : allPoints[0]?.day;
  const windows = periods.map((period) => {
    const points = allPoints.filter(({ day }) => day >= today - period + 1);
    return { period, points, drawable: segmentCount(points) > 0 };
  });
  const hasDrawableHistory = windows.some(({ drawable }) => drawable);
  const addsCoverage = windows.map(({ points, drawable }, index) => {
    const shorter = windows[index - 1];
    return (
      shorter !== undefined &&
      (points.length > shorter.points.length || (drawable && !shorter.drawable))
    );
  });
  // The shortest view remains reachable when its segment lives in an older window.
  const available = addsCoverage.map((adds, index) =>
    index === 0 ? hasDrawableHistory || addsCoverage.some(Boolean) : adds,
  );
  const defaultWindows = windows.filter(
    ({ drawable }, index) =>
      available[index] && (!hasDrawableHistory || drawable),
  );
  const defaultPeriod =
    defaultWindows.find(
      ({ period, points }) =>
        firstDay === undefined ||
        today - firstDay < period ||
        points.length === allPoints.length,
    )?.period ??
    defaultWindows[0]?.period ??
    30;
  // A saved redundant period must not trap the user on a disabled control.
  const days =
    hasDrawableHistory &&
    requestedPeriod &&
    available[periods.indexOf(requestedPeriod)]
      ? requestedPeriod
      : defaultPeriod;
  const selected = windows.find(({ period }) => period === days);
  return {
    days,
    firstDay,
    points: selected?.points ?? [],
    drawable: selected?.drawable ?? false,
    hasDrawableHistory,
    available,
  };
}

const arrowShape = {
  up: "0,-4.5 -5,4.5 5,4.5",
  down: "0,4.5 -5,-4.5 5,-4.5",
  right: "4.5,0 -4.5,-4.5 -4.5,4.5",
};
const arrowDescription = {
  up: "Price rose",
  down: "Price fell",
  right: "Latest checked price",
};

const pointLabel = ({ day, cents, storeId }: ChartPoint) =>
  `${dayLabel.format(day * dayMs)} · ${price(cents / 100)}${storeId ? ` at ${storeName(storeId)}` : ""}`;
function checkedLabel(point: ChartPoint, today: number) {
  const date =
    point.day === today ? "today" : `on ${dayLabel.format(point.day * dayMs)}`;
  const amount = !point.cents
    ? "Free right now"
    : `${price(point.cents / 100)} ${date}`;
  return `${amount}${point.storeId ? ` · ${storeName(point.storeId)}` : ""}`;
}

function observationDates(first: number, last: number) {
  return first === last
    ? dayLabel.format(first * dayMs)
    : dayLabel.formatRange(first * dayMs, last * dayMs);
}

function ChartPlot({
  observations,
  drawable,
  current,
  target,
  gameTitle,
  start,
  since,
  today,
  low,
  status,
  onRetry,
  showRetry,
  onRetryHistory,
  retainedLow = false,
}: {
  observations: ChartPoint[];
  drawable: boolean;
  current: ReturnType<typeof checkedPrice>;
  target: number | undefined;
  gameTitle: string | undefined;
  start: number;
  since: number;
  today: number;
  low: { day: number; cents: number } | undefined;
  status: string | undefined;
  /** Set in the outage frame (target note in the caption). */
  onRetry: (() => void) | undefined;
  /** False when the page owns the one retry control. */
  showRetry: boolean;
  /** Only the history failed: retry just that, keeping the current price. */
  onRetryHistory: (() => void) | undefined;
  /** The low comes from an earlier read (offline, or no current check). */
  retainedLow?: boolean;
}) {
  const clipId = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [{ width, height }, setSize] = useState({ width: 320, height: 107 });
  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    // Match the viewBox to the reserved space so compact charts keep legible type.
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0 && entry.contentRect.height > 0)
        setSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const plot = { left: 57, right: width - 17, top: 18, bottom: height - 35 };
  const axisY = height - 19;
  const bandHeight = 8;
  const bandY = axisY - bandHeight;
  const gapLabelY = axisY + 12;
  const [hovered, setHovered] = useState<string | number>();
  const [focused, setFocused] = useState<string | number>();
  const targetCents = target === undefined ? undefined : toCents(target);
  const hasScale = observations.length > 0;
  const checked = useRelativeTime(current?.checkedAt ?? 0);
  const checkedToday = current?.day === today ? current : undefined;
  const previous = checkedToday ? observations.at(-2) : undefined;
  const direction =
    !checkedToday || !previous || previous.cents === checkedToday.cents
      ? "right"
      : checkedToday.cents > previous.cents
        ? "up"
        : "down";
  const amounts = observations.map((point) => point.cents);
  if (targetCents !== undefined) amounts.push(targetCents);
  if (low) amounts.push(low.cents);
  const min = Math.min(...amounts);
  const max = Math.max(...amounts);
  const x = (day: number) =>
    plot.left + (plot.right - plot.left) * ((day - start) / (today - start));
  const y = (cents: number) =>
    min === max
      ? drawable
        ? (plot.top + plot.bottom) / 2
        : plot.bottom
      : plot.bottom - (plot.bottom - plot.top) * ((cents - min) / (max - min));
  const targetY =
    !hasScale || targetCents === undefined ? undefined : y(targetCents);
  const path = observations
    .map((point, index) => {
      const before = observations[index - 1];
      if (!before || point.day - before.day > 1)
        return `M ${x(point.day)} ${y(point.cents)}`;
      const horizontal = `H ${x(point.day)}`;
      return point.cents === before.cents
        ? horizontal
        : `${horizontal} V ${y(point.cents)}`;
    })
    .join(" ");
  const gaps = observations.flatMap(({ day }, index) => {
    const before = observations[index - 1];
    return before && before.day + 1 < day
      ? [{ from: before.day + 1, to: day - 1 }]
      : [];
  });
  const steps = observations.filter((point, index) => {
    const before = observations[index - 1];
    const after = observations[index + 1];
    return (
      !before ||
      before.cents !== point.cents ||
      point.day - before.day > 1 ||
      !after ||
      after.day - point.day > 1
    );
  });
  const first = observations[0];
  const last = observations.at(-1);
  const markHeights = steps.map(({ cents }) => y(cents));
  const marksOverlap =
    observations.length > 1 &&
    first &&
    last &&
    x(last.day) - x(first.day) < 5 &&
    Math.max(...markHeights) - Math.min(...markHeights) < 5;
  const active = steps.find((point) => point.day === (hovered ?? focused));
  const textBox = (text: string, left: number, baseline: number) => ({
    left: left - 2,
    right: left + text.length * 7.2 + 2,
    top: baseline - 12,
    bottom: baseline + 3,
  });
  const intersects = (
    a: ReturnType<typeof textBox>,
    b: ReturnType<typeof textBox>,
    margin = 0,
  ) =>
    a.left - margin < b.right &&
    a.right + margin > b.left &&
    a.top - margin < b.bottom &&
    a.bottom + margin > b.top;
  const fitsPlot = (box: ReturnType<typeof textBox>) =>
    box.left >= plot.left && box.right <= plot.right && box.top >= 0;
  // A one-day range: "Since Dec 6 … Dec 6" reads as a typo.
  const sinceText =
    since >= today
      ? "Tracking since today"
      : `Since ${dayLabel.format(since * dayMs)}`;
  const todayDate = dayLabel.format(today * dayMs);
  const dateY = height - 4;
  const dateBoxes = [
    textBox(sinceText, plot.left, dateY),
    textBox(todayDate, plot.right - todayDate.length * 7.2, dateY),
  ];
  // Include focus rings even at rest so keyboard focus never covers a label.
  const markBoxes = steps.map((point) => {
    const radius = point.day === today ? 11 : 7;
    return {
      left: x(point.day) - radius,
      right: x(point.day) + radius,
      top: y(point.cents) - radius,
      bottom: y(point.cents) + radius,
    };
  });
  if (low)
    markBoxes.push({
      left: x(low.day) - 4,
      right: x(low.day) + 4,
      top: y(low.cents) - 4,
      bottom: y(low.cents) + 4,
    });
  const visibleGapLabels: ReturnType<typeof textBox>[] = [];
  const labelledGaps = gaps.map(({ from, to }) => {
    const left = x(Math.max(start, from - 0.5));
    const right = x(Math.min(today, to + 0.5));
    const center = (left + right) / 2;
    const box = textBox("No data", center - "No data".length * 3.6, gapLabelY);
    const visible =
      !dateBoxes.some((date) => intersects(box, date, 3)) &&
      !visibleGapLabels.some((label) => intersects(box, label, 3));
    if (visible) visibleGapLabels.push(box);
    return { from, to, left, right, center, visible };
  });
  const gapBoxes = labelledGaps.map(({ left, right }) => ({
    left,
    right,
    top: bandY,
    bottom: axisY,
  }));
  const gapAnnotations = [...gapBoxes, ...visibleGapLabels];
  // One observation: say why there is no line yet, inside the plot where it
  // clears today's mark and the target line; otherwise in the caption.
  const noteLayouts = [
    ["1 price observed · the line", "starts on the second day"],
    ["1 price observed ·", "the line starts on", "the second day"],
    ["1 price observed so far"],
  ];
  const noteX = (plot.left + plot.right) / 2;
  const noteBands = [
    (plot.top + plot.bottom) / 2,
    ...(targetY === undefined
      ? []
      : [(plot.top + targetY) / 2, (targetY + plot.bottom) / 2]),
  ];
  const placeNote = (lines: string[], centre: number) =>
    lines.map((text, index) => {
      const baseline = centre + 3 + (index - (lines.length - 1) / 2) * 12;
      return {
        text,
        baseline,
        box: textBox(text, noteX - text.length * 3.6, baseline),
      };
    });
  const noteFits = (note: ReturnType<typeof placeNote>) =>
    note.every(
      ({ box }) =>
        fitsPlot(box) &&
        box.top >= plot.top &&
        box.bottom <= plot.bottom &&
        !markBoxes.some((mark) => intersects(box, mark, 3)) &&
        (targetY === undefined ||
          targetY < box.top - 3 ||
          targetY > box.bottom + 3),
    );
  const plotNote =
    observations.length !== 1
      ? []
      : (noteLayouts
          .flatMap((lines) =>
            noteBands.map((centre) => placeNote(lines, centre)),
          )
          .find(noteFits) ?? []);
  const noteInCaption = observations.length === 1 && plotNote.length === 0;
  const hitsMark = (box: ReturnType<typeof textBox>) =>
    markBoxes.some((mark) => intersects(box, mark));
  const clearsAnnotations = (box: ReturnType<typeof textBox>) =>
    !gapAnnotations.some((gap) => intersects(box, gap, 3)) &&
    !plotNote.some((note) => intersects(box, note.box, 3));
  const targetText =
    targetCents === undefined
      ? undefined
      : `Your target ${price(targetCents / 100)}`;
  const targetX = plot.left + 4;
  const targetLabelY =
    targetText && targetY !== undefined
      ? targetY +
        (hitsMark(textBox(targetText, targetX, targetY - 5)) ? 12 : -5)
      : undefined;
  const targetBox =
    targetText && targetLabelY !== undefined
      ? textBox(targetText, targetX, targetLabelY)
      : undefined;
  const inlineTarget =
    targetBox &&
    fitsPlot(targetBox) &&
    !hitsMark(targetBox) &&
    clearsAnnotations(targetBox);
  const todayText = checkedToday && `Today ${price(checkedToday.cents / 100)}`;
  const todayLabelX = plot.right - 15;
  const todayLabelY = checkedToday && y(checkedToday.cents) - 6;
  const todayBox =
    todayText && todayLabelY !== undefined
      ? textBox(todayText, todayLabelX - todayText.length * 7.2, todayLabelY)
      : undefined;
  const inlineToday =
    todayBox &&
    fitsPlot(todayBox) &&
    !hitsMark(todayBox) &&
    clearsAnnotations(todayBox) &&
    !(inlineTarget && intersects(todayBox, targetBox, 3));
  const currentCaption = active
    ? pointLabel(active)
    : current &&
      (inlineToday
        ? `${current.storeId ? `at ${storeName(current.storeId)} · ` : ""}checked ${checked}`
        : checkedLabel(current, today));

  return (
    <>
      <svg
        ref={svg}
        className="price-chart-plot"
        viewBox={`0 0 ${width} ${height}`}
        data-plot-bottom={plot.bottom}
        role={hasScale ? "group" : undefined}
        aria-hidden={!hasScale || undefined}
        aria-label={hasScale ? "Observed price history" : undefined}
        aria-description={
          gaps.length
            ? `Gaps mark days with no price observation.${gaps.map(({ from, to }) => ` No data: ${observationDates(from, to)}.`).join("")}`
            : undefined
        }
      >
        <defs>
          <pattern
            id={`${clipId}-hatch`}
            width="4"
            height="4"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line className="price-chart-hatch" x1="0" y1="0" x2="0" y2="4" />
          </pattern>
          <clipPath id={clipId}>
            <rect
              className="price-chart-reveal"
              width={width}
              height={height}
            />
          </clipPath>
        </defs>
        <g aria-hidden="true">
          {/* A thin hatched band on the axis, so the absence of data marks
              the timeline without becoming the biggest shape in the plot. */}
          {labelledGaps.map(({ from, to, left, right, center, visible }) => {
            return (
              <g key={from}>
                <rect
                  className="price-chart-gap"
                  x={left}
                  y={bandY}
                  width={right - left}
                  height={bandHeight}
                  fill={`url(#${clipId}-hatch)`}
                >
                  <title>No data · {observationDates(from, to)}</title>
                </rect>
                {visible && (
                  <text
                    className="price-chart-gap-label"
                    x={center}
                    y={gapLabelY}
                    textAnchor="middle"
                  >
                    No data
                  </text>
                )}
              </g>
            );
          })}
        </g>
        <g className="price-chart-axis">
          <path
            d={`M ${plot.left} ${plot.top} V ${axisY} H ${plot.right}`}
            aria-hidden="true"
          />
          {hasScale && (
            <>
              <text x="51" y={y(max)} dy=".35em" textAnchor="end">
                {price(max / 100)}
              </text>
              {min !== max && min !== targetCents && (
                <text x="51" y={y(min)} dy=".35em" textAnchor="end">
                  {price(min / 100)}
                </text>
              )}
              <text x={plot.left} y={dateY}>
                {sinceText}
              </text>
              <text x={plot.right} y={dateY} textAnchor="end">
                {todayDate}
              </text>
            </>
          )}
        </g>
        {/* No prices to scale against (outage, offline): the saved target
            is the one fact we have, so draw it across the frame's middle. */}
        {targetCents !== undefined && targetY === undefined && onRetry && (
          <g className="price-chart-target price-chart-target-only">
            <path
              d={`M ${plot.left} ${(plot.top + plot.bottom) / 2} H ${plot.right}`}
              aria-hidden="true"
            />
            <text
              x={plot.right}
              y={(plot.top + plot.bottom) / 2 - 5}
              textAnchor="end"
            >
              {`${price(targetCents / 100)} target`}
            </text>
          </g>
        )}
        {targetCents !== undefined && targetY !== undefined && (
          <g className="price-chart-target">
            <path
              d={`M ${plot.left} ${targetY} H ${plot.right}`}
              aria-hidden="true"
            />
            {inlineTarget && (
              <text x={targetX} y={targetLabelY}>
                {targetText}
              </text>
            )}
          </g>
        )}
        {drawable && (
          <g clipPath={`url(#${clipId})`}>
            <path className="price-chart-line" d={path} aria-hidden="true" />
          </g>
        )}
        {plotNote.length > 0 && (
          <text
            className="price-chart-sparse-note"
            x={noteX}
            textAnchor="middle"
          >
            {plotNote.map(({ text, baseline }, index) => (
              <tspan key={text} x={noteX} y={baseline}>
                {index > 0 && " "}
                {text}
              </tspan>
            ))}
          </text>
        )}
        {steps.map((point) => {
          const key = point.day;
          const cx = x(point.day);
          const cy = y(point.cents);
          const isToday = point === checkedToday;
          return (
            <g
              key={key}
              className={
                isToday
                  ? "price-chart-step price-chart-today"
                  : "price-chart-step"
              }
              role="img"
              aria-label={
                isToday
                  ? `${pointLabel(point)} · ${arrowDescription[direction]}`
                  : pointLabel(point)
              }
              aria-description={
                isToday && previous
                  ? `Change since ${dayLabel.format(previous.day * dayMs)}.`
                  : undefined
              }
              tabIndex={0}
              onFocus={() => setFocused(key)}
              onBlur={() => setFocused(undefined)}
              onPointerEnter={() => setHovered(key)}
              onPointerLeave={() => setHovered(undefined)}
              onPointerDown={(event) => event.currentTarget.focus()}
            >
              <circle className="price-visual-hit" cx={cx} cy={cy} r="12" />
              {isToday ? (
                <polygon
                  className="price-chart-arrow"
                  points={arrowShape[direction]}
                  transform={`translate(${cx} ${cy})`}
                  data-direction={direction}
                  aria-hidden="true"
                />
              ) : (
                <circle className="price-chart-mark" cx={cx} cy={cy} r={2.5} />
              )}
              <circle
                className="price-chart-focus"
                cx={cx}
                cy={cy}
                r={isToday ? 10 : 6}
              />
            </g>
          );
        })}
        {inlineToday && (
          <text
            className="price-chart-today-label"
            x={todayLabelX}
            y={todayLabelY}
            textAnchor="end"
            aria-hidden="true"
          >
            {todayText}
          </text>
        )}
        {low && (
          <g className="price-chart-low">
            <circle
              cx={x(low.day)}
              cy={y(low.cents)}
              r="3"
              role="img"
              aria-label={
                retainedLow
                  ? `Previously recorded low ${price(low.cents / 100)} · ${dayLabel.format(low.day * dayMs)} (CheapShark)`
                  : `Lowest ever ${price(low.cents / 100)} · ${dayLabel.format(low.day * dayMs)} (CheapShark)`
              }
            />
          </g>
        )}
      </svg>
      <div className="price-chart-caption">
        {onRetry && targetText && (
          // The line is drawn above; the caption names whose target it is.
          <p className="price-chart-target-game">
            Your target
            {/* The plot is hidden from assistive tech without observations. */}
            {targetCents !== undefined && (
              <span className="sr-only"> {price(targetCents / 100)}</span>
            )}
            {gameTitle ? ` · ${gameTitle}` : ""}
          </p>
        )}
        <div className={onRetry ? "price-chart-outage" : undefined}>
          <span role="status">{status ?? currentCaption}</span>
          {onRetryHistory && (
            <>
              <span aria-hidden="true"> · </span>
              <button
                type="button"
                className="price-chart-retry"
                onClick={onRetryHistory}
              >
                Retry history
              </button>
            </>
          )}
          {onRetry && showRetry && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                className="price-chart-retry"
                onClick={onRetry}
              >
                Try again
              </button>
            </>
          )}
        </div>
        {status && currentCaption && <p>{currentCaption}</p>}
        {noteInCaption && (
          <p>1 price observed · the line starts on the second day</p>
        )}
        <div className="price-chart-legend">
          {!onRetry && targetText && !inlineTarget && (
            <TargetNote text={targetText} />
          )}
          {labelledGaps.some(({ visible }) => !visible) && (
            <span className="price-chart-gap-note">
              <span aria-hidden="true" />
              No data
            </span>
          )}
        </div>
        {marksOverlap && (
          <p className="price-chart-observations">
            {`${plural(observations.length, "price")} observed · ${observationDates(first.day, last.day)}`}
          </p>
        )}
      </div>
    </>
  );
}

function TargetNote({ text }: { text: string }) {
  return (
    <span className="price-chart-target-note">
      <svg width="16" height="2" aria-hidden="true">
        <path d="M 0 1 H 16" />
      </svg>
      {text}
    </span>
  );
}

export function PriceChart({
  game,
  games,
  selectGame,
  heading,
  current,
  target,
  today,
  view: { days, firstDay, points, hasDrawableHistory, available },
  changePeriod,
  history,
  historyError,
  historyRefreshFailed,
  historyStale,
  retryHistory,
  pending,
  loading,
  drawChart,
  unavailable,
  onRetry,
  offline = false,
  showRetry = true,
}: ReturnType<typeof useWishlistPriceChart> & {
  pending: boolean;
  unavailable: boolean;
  onRetry: () => void;
  offline?: boolean;
  /** False when the page already offers the one retry for this outage. */
  showRetry?: boolean;
}) {
  const periodStart = today - days + 1;
  const since = Math.max(periodStart, firstDay ?? today);
  const start = Math.max(periodStart, (firstDay ?? today) - 1);
  const busy = pending || (loading && !unavailable);
  const drawable = drawChart && !busy;
  const outage = !busy && unavailable && !drawable && !current;
  // The charted game's own checks decide the wording: no current check for
  // it (even if other games have one), a failed or aged-out history read, or
  // a current offer below the recorded low means the low is what we last
  // read, not a live "lowest ever".
  const allTimeLowCents = history?.allTimeLow
    ? toCents(history.allTimeLow.price)
    : undefined;
  const retained =
    offline ||
    !current ||
    historyRefreshFailed ||
    historyStale ||
    (allTimeLowCents !== undefined && current.cents < allTimeLowCents);
  const status = busy
    ? "Loading price history…"
    : outage
      ? offline
        ? // With a target the frame shows it and the caption names it (the
          // eyebrow and summary already say we're offline); without one, say
          // what's missing rather than leave a bare frame.
          target === undefined
          ? "Reconnect to see price history"
          : undefined
        : "Price history returns when store prices load."
      : historyError
        ? "Gemuzu’s price history didn’t load"
        : historyRefreshFailed
          ? "Couldn’t refresh price history"
          : points.length === 0
            ? "No prices observed yet"
            : undefined;
  const datedLow = history?.allTimeLow;
  const lowDay = datedLow ? dayNumber(datedLow.date) : null;
  const lowInChart =
    drawable &&
    datedLow &&
    lowDay !== null &&
    lowDay >= start &&
    lowDay <= today
      ? { day: lowDay, cents: toCents(datedLow.price) }
      : undefined;

  return (
    <figure
      className={outage ? "price-chart price-chart-unavailable" : "price-chart"}
      role="group"
      aria-label="Wishlist price history"
      aria-busy={busy}
    >
      <div className="price-chart-header">
        <div className="price-chart-game">
          {game && games.length > 1 ? (
            <select
              className="price-chart-game-select"
              aria-label="Game to chart"
              value={game.steamAppId}
              onChange={(event) =>
                selectGame(Number(event.currentTarget.value))
              }
            >
              {games.map(({ steamAppId, title }) => (
                <option key={steamAppId} value={steamAppId}>
                  {title}
                </option>
              ))}
            </select>
          ) : (
            <p className="price-visual-heading">
              {game?.title ?? "Price history"}
            </p>
          )}
          {heading && <p className="price-chart-game-gap">{heading}</p>}
        </div>
        {busy ? (
          <div
            className="price-chart-periods price-chart-skeleton-periods"
            aria-hidden="true"
          >
            {periods.map((period) => (
              <span key={period} />
            ))}
          </div>
        ) : (
          hasDrawableHistory && (
            <div className="price-chart-controls">
              <div
                className="price-chart-periods"
                role="group"
                aria-label="Price history period"
              >
                {periods.map((period, index) => {
                  const enabled = available[index];
                  const reason = enabled ? undefined : "No older prices yet";
                  return (
                    <button
                      key={period}
                      type="button"
                      aria-label={`${period} days`}
                      aria-pressed={period === days}
                      aria-disabled={enabled ? undefined : true}
                      aria-description={reason}
                      title={reason}
                      onClick={() => {
                        if (enabled) changePeriod(period);
                      }}
                    >
                      {period}d
                    </button>
                  );
                })}
              </div>
            </div>
          )
        )}
      </div>
      <ChartPlot
        key={`${game?.steamAppId}-${days}`}
        observations={busy || outage ? [] : points}
        drawable={drawable}
        current={busy ? undefined : current}
        target={busy ? undefined : target}
        gameTitle={game?.title}
        start={start}
        since={since}
        today={today}
        low={lowInChart}
        status={status}
        onRetry={outage ? onRetry : undefined}
        showRetry={showRetry && !offline}
        retainedLow={retained}
        onRetryHistory={
          (historyError || historyRefreshFailed) && !outage && !busy && !offline
            ? retryHistory
            : undefined
        }
      />
      <p
        className="price-chart-low-note"
        aria-hidden={busy || outage || !datedLow || undefined}
      >
        {busy ? (
          <span className="price-chart-skeleton-low" />
        ) : datedLow && !outage ? (
          // Offline or without a current check, the low is what we last
          // read, not a live "lowest ever".
          retained ? (
            `Previously recorded low ${price(datedLow.price)} · ${monthLabel.format(Date.parse(datedLow.date))} (CheapShark)`
          ) : (
            `Lowest ever ${price(datedLow.price)} · ${monthLabel.format(Date.parse(datedLow.date))} (CheapShark)`
          )
        ) : null}
      </p>
    </figure>
  );
}
