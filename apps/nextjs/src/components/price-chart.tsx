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
  toCents,
} from "@acme/validators";

import type { useWishlistPrices } from "./price-ui";
import { useTRPC } from "~/trpc/react";
import { plural, price, storeName } from "./game-ui";
import { watchTitle } from "./price-ui";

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
          since: dayLabel.format(recorded.day * dayMs),
        }
      : undefined;
  const gap = chosen?.gap;

  return {
    game: chosen?.game,
    games: watches.map(({ game }) => game),
    selectGame,
    heading:
      gap === undefined
        ? undefined
        : gap <= 0
          ? "at your price"
          : `${price(gap / 100)} above your target`,
    current: chosen?.current,
    target: chosen?.target,
    today: chosen?.today ?? mountedDay,
    history: chosen?.history?.data,
    historyError: chosen?.history?.isError && !chosen.history.data,
    loading,
    view,
    drawChart,
    anyDrawableHistory: Boolean(richest?.segments),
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
    requestedPeriod && available[periods.indexOf(requestedPeriod)]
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
  up: "0,0 -5,8 5,8",
  down: "0,0 -5,-8 5,-8",
  right: "0,0 -8,-5 -8,5",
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
  current,
  target,
  start,
  since,
  today,
  low,
}: {
  observations: ChartPoint[];
  current: ChartPoint | undefined;
  target: number | undefined;
  start: number;
  since: number;
  today: number;
  low: { day: number; cents: number } | undefined;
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
  const [hovered, setHovered] = useState<string | number>();
  const [focused, setFocused] = useState<string | number>();
  const targetCents = target === undefined ? undefined : toCents(target);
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
      ? (plot.top + plot.bottom) / 2
      : plot.bottom - (plot.bottom - plot.top) * ((cents - min) / (max - min));
  const targetY = targetCents === undefined ? undefined : y(targetCents);
  const gapLabelY =
    targetY !== undefined && targetY >= bandY - 16
      ? Math.min(bandY - 4, targetY - 4)
      : bandY - 4;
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
      right - left >= 56 &&
      !markBoxes.some((mark) => intersects(box, mark)) &&
      !visibleGapLabels.some((label) => intersects(box, label));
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
  const hitsMark = (box: ReturnType<typeof textBox>) =>
    markBoxes.some((mark) => intersects(box, mark));
  const clearsGaps = (box: ReturnType<typeof textBox>) =>
    !gapAnnotations.some((gap) => intersects(box, gap, 3));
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
    clearsGaps(targetBox);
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
    clearsGaps(todayBox) &&
    !(inlineTarget && intersects(todayBox, targetBox, 3));

  return (
    <>
      <svg
        ref={svg}
        className="price-chart-plot"
        viewBox={`0 0 ${width} ${height}`}
        data-plot-bottom={plot.bottom}
        role="group"
        aria-label="Observed price history"
        aria-description={`Gaps mark days with no price observation.${gaps.map(({ from, to }) => ` No data: ${observationDates(from, to)}.`).join("")}`}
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
          <text x="51" y={y(max)} dy=".35em" textAnchor="end">
            {price(max / 100)}
          </text>
          {min !== max && min !== targetCents && (
            <text x="51" y={y(min)} dy=".35em" textAnchor="end">
              {price(min / 100)}
            </text>
          )}
          <text x={plot.left} y={height - 4}>
            Since {dayLabel.format(since * dayMs)}
          </text>
          <text x={plot.right} y={height - 4} textAnchor="end">
            {dayLabel.format(today * dayMs)}
          </text>
        </g>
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
        <g clipPath={`url(#${clipId})`}>
          <path className="price-chart-line" d={path} aria-hidden="true" />
        </g>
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
              <circle className="price-visual-hit" cx={cx} cy={cy} r="7" />
              {isToday ? (
                <g aria-hidden="true">
                  <circle
                    className="price-chart-today-ring"
                    cx={cx}
                    cy={cy}
                    r="5.5"
                  />
                  <polygon
                    className="price-chart-arrow"
                    points={arrowShape[direction]}
                    transform={`translate(${cx} ${cy})`}
                    data-direction={direction}
                  />
                  <circle
                    className="price-chart-mark"
                    cx={cx}
                    cy={cy}
                    r="1.5"
                  />
                </g>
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
              aria-label={`Lowest ever ${price(low.cents / 100)} · ${dayLabel.format(low.day * dayMs)} (CheapShark)`}
            />
          </g>
        )}
      </svg>
      <p className="price-chart-caption" aria-live="polite">
        {active
          ? pointLabel(active)
          : inlineToday
            ? current?.storeId && `Checked at ${storeName(current.storeId)}`
            : current && checkedLabel(current, today)}
        {targetText && !inlineTarget && (
          <span className="price-chart-target-note">
            <svg width="16" height="2" aria-hidden="true">
              <path d="M 0 1 H 16" />
            </svg>
            {targetText}
          </span>
        )}
      </p>
      {marksOverlap && (
        <p className="price-chart-observations">
          {`${plural(observations.length, "price")} observed · ${observationDates(first.day, last.day)}`}
        </p>
      )}
    </>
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
  loading,
  drawChart,
  anyDrawableHistory,
  unavailable,
}: ReturnType<typeof useWishlistPriceChart> & {
  unavailable: boolean;
}) {
  const periodHint = useId();
  const periodStart = today - days + 1;
  const since = Math.max(periodStart, firstDay ?? today);
  const start = Math.max(periodStart, (firstDay ?? today) - 1);
  const compact = unavailable && !anyDrawableHistory && !current;
  const historyReady = history !== undefined && !loading && !compact;
  const showHint = historyReady && !hasDrawableHistory;
  const recentPoints = points.slice(-2);
  const datedLow = history?.allTimeLow;
  const lowDay = datedLow ? dayNumber(datedLow.date) : null;
  const lowInChart =
    drawChart &&
    datedLow &&
    lowDay !== null &&
    lowDay >= start &&
    lowDay <= today
      ? { day: lowDay, cents: toCents(datedLow.price) }
      : undefined;

  // The outage state keeps the loading frame (axis and saved target, no
  // skeleton bars), so learning that stores are down never shifts the page.
  if (loading || compact)
    return (
      <figure
        className={
          compact
            ? "price-chart price-chart-loading price-chart-unavailable"
            : "price-chart price-chart-loading"
        }
        role="group"
        aria-label="Wishlist price history"
      >
        <div className="price-chart-header" aria-hidden="true">
          <span className="price-chart-skeleton-picker" />
          <div className="price-chart-periods price-chart-skeleton-periods">
            {periods.map((period) => (
              <span key={period} />
            ))}
          </div>
        </div>
        <svg
          className="price-chart-plot"
          viewBox="0 0 320 107"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path className="price-chart-axis" d="M 57 18 V 88 H 303" />
          {target !== undefined && (
            <g className="price-chart-target">
              <path d="M 57 57 H 303" />
            </g>
          )}
        </svg>
        <p className="price-chart-caption" role="status">
          {compact
            ? "Price history returns when store prices load."
            : "Loading price history…"}
        </p>
        <p className="price-chart-low-note" aria-hidden="true">
          <span className="price-chart-skeleton-low" />
        </p>
      </figure>
    );

  return (
    <figure
      className="price-chart"
      role="group"
      aria-label="Wishlist price history"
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
        {historyReady && (
          <div className="price-chart-controls">
            <div
              className="price-chart-periods"
              role="group"
              aria-label="Price history period"
            >
              {periods.map((period, index) => {
                const enabled = available[index];
                const reason =
                  hasDrawableHistory || available.some(Boolean)
                    ? "No older prices yet"
                    : "More history needed";
                return (
                  <button
                    key={period}
                    type="button"
                    aria-label={`${period} days`}
                    aria-pressed={period === days}
                    aria-disabled={enabled ? undefined : true}
                    aria-description={!enabled ? reason : undefined}
                    title={!enabled ? reason : undefined}
                    aria-describedby={
                      !enabled && showHint ? periodHint : undefined
                    }
                    onClick={() => {
                      if (enabled) changePeriod(period);
                    }}
                  >
                    {period}d
                  </button>
                );
              })}
            </div>
            {showHint && (
              <p id={periodHint} className="price-chart-period-hint">
                More history needed
              </p>
            )}
          </div>
        )}
      </div>
      {drawChart ? (
        <ChartPlot
          key={`${game?.steamAppId}-${days}`}
          observations={points}
          current={current}
          target={target}
          start={start}
          since={since}
          today={today}
          low={lowInChart}
        />
      ) : (
        <div className="price-chart-empty">
          {recentPoints.length > 0 && (
            <ol
              className={
                recentPoints.length === 1 && current
                  ? "price-chart-recent price-chart-current"
                  : "price-chart-recent"
              }
              aria-label="Recent price observations"
              role="list"
            >
              {recentPoints.map((point, index) => (
                <li key={point.day}>
                  {index > 0 && <span aria-hidden="true">→ </span>}
                  <time
                    dateTime={new Date(point.day * dayMs)
                      .toISOString()
                      .slice(0, 10)}
                  >
                    {recentPoints.length === 1 && point === current
                      ? checkedLabel(point, today)
                      : `${dayLabel.format(point.day * dayMs)} ${price(point.cents / 100)}${point.storeId ? ` · ${storeName(point.storeId)}` : ""}`}
                  </time>
                </li>
              ))}
            </ol>
          )}
          <p role="status">
            {historyError
              ? "Price history unavailable"
              : [
                  firstDay !== undefined &&
                    `Tracking since ${dayLabel.format(firstDay * dayMs)}`,
                  points.length !== 2 &&
                    `${plural(points.length, "price")} observed`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
          </p>
        </div>
      )}
      {(datedLow != null || drawChart) && (
        <p
          className="price-chart-low-note"
          aria-hidden={datedLow ? undefined : true}
        >
          {datedLow &&
            `Lowest ever ${price(datedLow.price)} · ${monthLabel.format(Date.parse(datedLow.date))} (CheapShark)`}
        </p>
      )}
    </figure>
  );
}
