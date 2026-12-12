"use client";

import { useEffect, useRef, useState } from "react";
import { useQueries } from "@tanstack/react-query";

import type { RouterOutputs } from "@acme/api";
import {
  compareToSteam,
  needsBaseGameTargetConfirmation,
  PRICE_CACHE_TTL_MS,
  priceFreshness,
  toCents,
} from "@acme/validators";

import type { useWishlistPrices } from "./price-ui";
import { useTRPC } from "~/trpc/react";
import { storeName } from "./game-ui";
import { usePriceClock, usePriceDeadline, watchTitle } from "./price-ui";

type WatchRows = ReturnType<typeof useWishlistPrices>["rows"];
type History = RouterOutputs["backlog"]["getPriceHistory"];

const dayMs = 24 * 60 * 60 * 1000;
const dayNumber = (date: string | number) =>
  Math.floor((typeof date === "string" ? Date.parse(date) : date) / dayMs);
const dayLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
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
    store:
      row.state === "steam-only"
        ? "Steam"
        : storeName(
            row.prices?.deals[0]?.storeID,
            undefined,
            row.prices?.deals[0]?.url,
          ),
    steamOnly: row.state === "steam-only",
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
  const [selectedGame, selectGame] = useState<number>();
  const [mountedDay] = useState(() => dayNumber(Date.now()));
  const trpc = useTRPC();
  const now = usePriceClock();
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
      points,
      lowestCents,
      target,
      steamPrice:
        row.prices?.source !== "catalog" &&
        priceFreshness(row.prices, now).steam
          ? (row.prices?.steamPrice ?? undefined)
          : undefined,
      segments: segmentCount(points),
      gap: gapToTarget(target, current),
      // The cards' alert, so the header never gives a second verdict.
      alert: row.alert,
      buyNow: row.buyNow,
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
  // Until the player picks a game, a price alert leads (the first, in list
  // order), so the header shows what the count and the cards flag.
  const firstAlert = watches.find(({ buyNow }) => buyNow);
  const featured = selected ?? firstAlert;
  const chosen = featured ?? richest;
  const historyPending = histories.some(({ isPending }) => isPending);
  const loading =
    !offline &&
    (featured
      ? Boolean(featured.history?.isPending)
      : historyPending && !richest?.segments);
  const recorded = chosen?.points[0];
  const lowestCents = chosen?.lowestCents;
  const observedLow =
    !loading &&
    chosen &&
    chosen.segments > 0 &&
    recorded &&
    lowestCents !== undefined
      ? {
          price: lowestCents / 100,
          since: dayLabel.format(recorded.day * dayMs).replace(" ", "\u00a0"),
        }
      : undefined;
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
    closest,
    firstAlert,
    game: chosen?.game,
    games: watches.map(({ game }) => game),
    selectGame,
    current: chosen?.current,
    alert: chosen?.alert ?? null,
    target: chosen?.target,
    steamPrice: chosen?.steamPrice,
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
    observedLow,
  };
}

interface ChartPoint {
  day: number;
  cents: number;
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
    observed.set(day, { day, cents });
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
