"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { skipToken, useQuery } from "@tanstack/react-query";

import { compareToSteam, toCents } from "@acme/validators";

import type { useWishlistPrices } from "./price-ui";
import { useTRPC } from "~/trpc/react";
import { plural, price, storeName } from "./game-ui";

type WatchRows = ReturnType<typeof useWishlistPrices>["rows"];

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

function checkedPrice(row?: WatchRows[number]) {
  const current = row?.prices?.currentPrice;
  if (
    current == null ||
    (row?.state !== "live" && row?.state !== "steam-only") ||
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

export function useWishlistPriceChart(rows: WatchRows, pending: boolean) {
  const savedPeriod = useSyncExternalStore(
    subscribePeriod,
    readPeriod,
    noSavedPeriod,
  );
  const [selectedPeriod, setPeriod] = useState<Period>();
  const trpc = useTRPC();
  const verified = rows.flatMap((row) => {
    const current = checkedPrice(row);
    return current ? [{ row, current }] : [];
  });
  const closest = verified.reduce<
    { watch: (typeof verified)[number]; gap: number } | undefined
  >((best, watch) => {
    if (!watch.current.cents) return best;
    const comparison = compareToSteam(
      watch.current.cents / 100,
      watch.row.item.targetPrice,
    );
    if (!comparison) return best;
    const gap =
      comparison.kind === "cheaper"
        ? -comparison.savingCents
        : comparison.kind === "steam-cheaper"
          ? comparison.extraCents
          : 0;
    return !best || Math.abs(gap) < Math.abs(best.gap) ? { watch, gap } : best;
  }, undefined);
  const chosen = pending
    ? undefined
    : (closest?.watch ??
      verified.find(({ current }) => !current.cents) ??
      verified[0]);
  const game = chosen?.row.item;
  // Fetch the whole window once so switching periods can't hide older data.
  const history = useQuery(
    trpc.backlog.getPriceHistory.queryOptions(
      game ? { steamAppId: game.steamAppId, days: 365 } : skipToken,
      { retry: false, staleTime: 5 * 60 * 1000 },
    ),
  );
  const gap = closest?.gap;

  return {
    game,
    heading:
      gap === undefined
        ? undefined
        : gap <= 0
          ? "at your price"
          : `${price(gap / 100)} above your target`,
    current: chosen?.current,
    target: chosen?.current.cents === 0 ? undefined : game?.targetPrice,
    gap,
    requestedPeriod: selectedPeriod ?? savedPeriod,
    changePeriod: (period: Period) => {
      setPeriod(period);
      try {
        localStorage.setItem(periodKey, String(period));
      } catch {
        // The control still works when storage is disabled.
      }
    },
    history,
  };
}

interface ChartPoint {
  day: number;
  cents: number;
  storeId: string | null;
}

function hasSegment(points: ChartPoint[]) {
  return points.some(
    (point, index) => points[index - 1]?.day === point.day - 1,
  );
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
  const [hovered, setHovered] = useState<string | number>();
  const [focused, setFocused] = useState<string | number>();
  const targetCents = target === undefined ? undefined : toCents(target);
  const checkedToday = current?.day === today ? current : undefined;
  const previous = observations.at(-2);
  const arrowPoint = previous?.day === today - 1 ? checkedToday : undefined;
  const direction =
    !arrowPoint || !previous || previous.cents === arrowPoint.cents
      ? "right"
      : arrowPoint.cents > previous.cents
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
  const targetOffset =
    targetY !== undefined &&
    current &&
    Math.abs(y(current.cents) - targetY) <= 14
      ? 12
      : -5;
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
  ) =>
    a.left < b.right &&
    a.right > b.left &&
    a.top < b.bottom &&
    a.bottom > b.top;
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
  const gapLabels = gaps.map(({ from, to }) => {
    const left = x(Math.max(start, from - 0.5));
    const right = x(Math.min(today, to + 0.5));
    const center = (left + right) / 2;
    const box = textBox(
      "No data",
      center - "No data".length * 3.6,
      plot.bottom - 12,
    );
    return { from, to, left, right, center, box, fits: right - left >= 56 };
  });
  const targetText =
    targetCents === undefined
      ? undefined
      : `Your target ${price(targetCents / 100)}`;
  const targetBox =
    targetText && targetY !== undefined
      ? textBox(targetText, plot.left + 4, targetY + targetOffset)
      : undefined;
  const captionTarget = Boolean(
    targetBox &&
      (targetBox.right > plot.right ||
        markBoxes.some(
          (box, index) =>
            steps[index]?.day === today && intersects(targetBox, box),
        ) ||
        gapLabels.some(({ box, fits }) => fits && intersects(targetBox, box))),
  );
  const visibleGapLabels: ReturnType<typeof textBox>[] = [];
  const labelledGaps = gapLabels.map((gap) => {
    const visible =
      gap.fits &&
      !markBoxes.some((box) => intersects(gap.box, box)) &&
      !visibleGapLabels.some((box) => intersects(gap.box, box)) &&
      !(targetBox && !captionTarget && intersects(gap.box, targetBox));
    if (visible) visibleGapLabels.push(gap.box);
    return { ...gap, visible };
  });

  return (
    <>
      <svg
        ref={svg}
        className="price-chart-plot"
        viewBox={`0 0 ${width} ${height}`}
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
                  y={plot.bottom - 8}
                  width={right - left}
                  height={8}
                  fill={`url(#${clipId}-hatch)`}
                >
                  <title>No data · {observationDates(from, to)}</title>
                </rect>
                {visible && (
                  <text
                    className="price-chart-gap-label"
                    x={center}
                    y={plot.bottom - 12}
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
            d={`M ${plot.left} ${plot.top} V ${height - 19} H ${plot.right}`}
            aria-hidden="true"
          />
          <text x="51" y={y(max)} dy=".35em" textAnchor="end">
            {price(max / 100)}
          </text>
          {min !== max && (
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
            {!captionTarget && (
              <text
                x={plot.left + 4}
                y={targetY + targetOffset}
                textAnchor="start"
              >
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
          const isToday = point.day === today;
          const endsInArrow = point === arrowPoint;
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
                endsInArrow
                  ? `${pointLabel(point)} · ${arrowDescription[direction]}`
                  : pointLabel(point)
              }
              tabIndex={0}
              onFocus={() => setFocused(key)}
              onBlur={() => setFocused(undefined)}
              onPointerEnter={() => setHovered(key)}
              onPointerLeave={() => setHovered(undefined)}
              onPointerDown={(event) => event.currentTarget.focus()}
            >
              <circle className="price-visual-hit" cx={cx} cy={cy} r="7" />
              {endsInArrow ? (
                <g clipPath={`url(#${clipId})`} aria-hidden="true">
                  <polygon
                    className="price-chart-arrow"
                    points={arrowShape[direction]}
                    transform={`translate(${cx} ${cy})`}
                    data-direction={direction}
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
        {low && (
          <g className="price-chart-low">
            <circle
              cx={x(low.day)}
              cy={y(low.cents)}
              r="3"
              role="img"
              aria-label={`Lowest recorded ${price(low.cents / 100)} · ${dayLabel.format(low.day * dayMs)} (CheapShark)`}
            />
          </g>
        )}
      </svg>
      <p className="price-chart-caption" aria-live="polite">
        {active ? pointLabel(active) : current && checkedLabel(current, today)}
        {captionTarget && (
          <span className="price-chart-target-note">
            <span aria-hidden="true">- - </span>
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
  heading,
  current,
  target,
  gap,
  requestedPeriod,
  changePeriod,
  history,
  unavailable = false,
}: ReturnType<typeof useWishlistPriceChart> & {
  /** Every current price check failed, so there's no game to chart. */
  unavailable?: boolean;
}) {
  const [mountedDay] = useState(() => dayNumber(Date.now()));
  const periodHint = useId();
  const today = Math.max(
    mountedDay,
    current?.day ?? mountedDay,
    dayNumber(history.dataUpdatedAt),
  );
  const observed = new Map<number, ChartPoint>();
  for (const point of history.data?.points ?? []) {
    const day = dayNumber(point.date);
    if (day <= today)
      observed.set(day, {
        day,
        cents: toCents(point.price),
        storeId: point.storeId,
      });
  }
  // A snapshot and a live check on the same day share one mark.
  if (current) observed.set(current.day, current);
  const allPoints = [...observed.values()].sort((a, b) => a.day - b.day);
  const observedSince = history.data?.observedSince;
  const firstDay = observedSince ? dayNumber(observedSince) : allPoints[0]?.day;
  const windows = periods.map((period) => {
    const points = allPoints.filter(({ day }) => day >= today - period + 1);
    return { period, points, drawable: hasSegment(points) };
  });
  const hasDrawableHistory = windows.some(({ drawable }) => drawable);
  const addsCoverage = windows.map(({ points, drawable }, index) => {
    const shorter = windows[index - 1];
    return (
      shorter !== undefined &&
      (points.length > shorter.points.length || (drawable && !shorter.drawable))
    );
  });
  // The shortest view remains reachable even when its segment lives in an older window.
  const available = addsCoverage.map((adds, index) =>
    index === 0 ? hasDrawableHistory || addsCoverage.some(Boolean) : adds,
  );
  const defaultPeriod =
    windows.find(
      ({ period, points }, index) =>
        available[index] &&
        (firstDay === undefined ||
          today - firstDay < period ||
          points.length === allPoints.length),
    )?.period ??
    windows.find((_, index) => available[index])?.period ??
    30;
  // A saved redundant period must not trap the user on a disabled control.
  const days =
    requestedPeriod && available[periods.indexOf(requestedPeriod)]
      ? requestedPeriod
      : defaultPeriod;
  const selected = windows.find(({ period }) => period === days);
  const points = selected?.points ?? [];
  const historyReady = Boolean(history.data) && !unavailable;
  const drawChart = historyReady && selected?.drawable;
  const periodStart = today - days + 1;
  const since = Math.max(periodStart, firstDay ?? today);
  const start = Math.max(periodStart, (firstDay ?? today) - 1);
  const showHint = historyReady && !history.isFetching && !hasDrawableHistory;
  const recentPoints = points.slice(-2);
  const datedLow = history.data?.allTimeLow;
  const lowDay = datedLow ? dayNumber(datedLow.date) : null;
  const lowInChart =
    drawChart &&
    datedLow &&
    lowDay !== null &&
    lowDay >= start &&
    lowDay <= today
      ? { day: lowDay, cents: toCents(datedLow.price) }
      : undefined;
  const targetDetail =
    gap === undefined || target === undefined
      ? null
      : gap === 0
        ? `Matches your ${price(target)} target`
        : `${price(Math.abs(gap) / 100)} ${gap < 0 ? "below" : "above"} your ${price(target)} target`;

  return (
    <figure
      className="price-chart"
      role="group"
      aria-label="Wishlist price history"
    >
      <div className="price-chart-header">
        <p className="price-visual-heading">
          {game?.title ?? "Price history"}
          {heading ? ` · ${heading}` : ""}
        </p>
        {historyReady && (
          <div className="price-chart-controls">
            <div
              className="price-chart-periods"
              role="group"
              aria-label="Price history period"
            >
              {windows.map(({ period }, index) => {
                const enabled = available[index];
                const reason =
                  hasDrawableHistory || addsCoverage.some(Boolean)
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
            <p id={periodHint} className="price-chart-period-hint">
              {showHint && "More history needed"}
            </p>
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
          {historyReady && recentPoints.length > 1 ? (
            <ol
              className="price-chart-recent"
              aria-label="Recent price observations"
              role="list"
            >
              {recentPoints.map((point, index) => (
                <li key={point.day}>
                  {index > 0 && <span aria-hidden="true">→ </span>}
                  {dayLabel.format(point.day * dayMs)}{" "}
                  {price(point.cents / 100)}
                  {index > 0 &&
                    point.storeId &&
                    ` · ${storeName(point.storeId)}`}
                </li>
              ))}
            </ol>
          ) : (
            <p className="price-chart-current">
              {current && (
                <span>
                  {checkedLabel(current, today)}
                  {targetDetail && ` · ${targetDetail}`}
                </span>
              )}
            </p>
          )}
          <p role="status">
            {!game
              ? unavailable
                ? "Price history returns when store prices load."
                : "Checking prices…"
              : historyReady
                ? [
                    firstDay !== undefined &&
                      `Tracking since ${dayLabel.format(firstDay * dayMs)}`,
                    points.length !== 2 &&
                      `${plural(points.length, "price")} observed`,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : !history.isError && "Loading price history…"}
          </p>
        </div>
      )}
      <p className="price-chart-low-note">
        {history.isError
          ? "Price history unavailable"
          : datedLow &&
            `Lowest recorded ${price(datedLow.price)} · ${monthLabel.format(Date.parse(datedLow.date))} (CheapShark)`}
      </p>
    </figure>
  );
}
