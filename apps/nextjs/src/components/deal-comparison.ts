import type { RouterOutputs } from "@acme/api";
import type { SteamQuote } from "@acme/validators";
import {
  CLOCK_SKEW_TOLERANCE_MS,
  compareToSteam,
  isRiotGame,
  PRICE_CACHE_TTL_MS,
  toCents,
} from "@acme/validators";

export type Deal = RouterOutputs["backlog"]["searchDeals"]["offers"][number] & {
  lastCheckedAt?: string | number;
  /** Steam still had the lookup queued after the client's follow-ups. */
  steamLookupStalled?: boolean;
};

export const steamQuoteMaxAge = PRICE_CACHE_TTL_MS;

export function steamIdentity(deal: Deal) {
  const appId = deal.steamMatch?.steamAppId ?? deal.steamAppId;
  if (appId == null || isRiotGame(appId)) return;
  const packageId =
    deal.steamMatch?.matchedBy === "edition-package"
      ? deal.steamMatch.packageId
      : undefined;
  return {
    appId,
    packageId,
    key: packageId == null ? `app-${appId}` : `sub-${packageId}`,
  };
}

export const attachedSteamQuote = (deal: Deal) =>
  deal.steamMatch ? deal.steamMatch.quote : deal.steamQuote;

export const isSavedDeal = (deal: Deal) =>
  deal.source === "catalog" || deal.lastCheckedAt !== undefined;

export const offerUrl = (deal: Deal) =>
  deal.url ??
  `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(deal.id)}`;

const steamAppUrl = (appId: number) =>
  `https://store.steampowered.com/app/${appId}/`;

interface Destination {
  url: string;
  storeId: string | null | undefined;
  cents: number;
}

interface Baseline {
  steamCents: number;
  edition: boolean;
  titleMatch: boolean;
}

export type DealComparison = { winner: Destination } & (
  | { kind: "none" | "checking" | "no-price" | "unavailable" | "lookup-failed" }
  | { kind: "steam-offer"; steamCents: number }
  | (Baseline &
      (
        | { kind: "stale"; checkedAt?: number; storeCheck: boolean }
        | { kind: "cheaper"; savingCents: number }
        | { kind: "same" }
        | { kind: "steam-cheaper"; extraCents: number }
      ))
);

export function dealComparison(
  deal: Deal,
  quote: SteamQuote | undefined,
  now: number,
): DealComparison {
  const offer = {
    url: offerUrl(deal),
    storeId: deal.storeId,
    cents: toCents(deal.cheapestPrice),
  };
  if (isSavedDeal(deal)) return { kind: "none", winner: offer };
  if (deal.storeId === "1")
    return { kind: "steam-offer", steamCents: offer.cents, winner: offer };

  const match = deal.steamMatch;
  const identity = steamIdentity(deal);
  if (!identity)
    return {
      kind:
        deal.steamLookupStatus === "pending"
          ? "checking"
          : deal.steamLookupStatus === "failed"
            ? "lookup-failed"
            : "none",
      winner: offer,
    };
  if (!quote) return { kind: "checking", winner: offer };
  if (quote.status !== "ok") return { kind: quote.status, winner: offer };

  const baseline = {
    steamCents: toCents(quote.price),
    edition: match?.matchedBy === "edition-package",
    titleMatch: match?.matchedBy === "title",
  };
  const storeCheck = deal.checkedAt == null || deal.checkedAt < quote.checkedAt;
  const checkedAt = storeCheck ? deal.checkedAt : quote.checkedAt;
  // Either read too old, or too far ahead of this device's clock to trust.
  const untrusted = (read: number | null | undefined) =>
    read == null ||
    now - read >= steamQuoteMaxAge ||
    read - now > CLOCK_SKEW_TOLERANCE_MS;
  if (untrusted(deal.checkedAt) || untrusted(quote.checkedAt))
    return { ...baseline, kind: "stale", checkedAt, storeCheck, winner: offer };

  const comparison = compareToSteam(deal.cheapestPrice, quote.price);
  if (!comparison) return { kind: "unavailable", winner: offer };
  return {
    ...baseline,
    ...comparison,
    winner:
      comparison.kind === "steam-cheaper"
        ? {
            url:
              identity.packageId == null
                ? steamAppUrl(identity.appId)
                : `https://store.steampowered.com/sub/${identity.packageId}/`,
            storeId: "1",
            cents: baseline.steamCents,
          }
        : offer,
  };
}

export const hasSteamComparison = (comparison: DealComparison) =>
  comparison.kind === "cheaper" ||
  comparison.kind === "same" ||
  comparison.kind === "steam-cheaper";

export function checkedAgo(checkedAt: number | undefined, now: number) {
  if (checkedAt === undefined) return "check time unknown";
  const minutes = Math.max(0, Math.floor((now - checkedAt) / 60_000));
  if (minutes === 0) return "checked just now";
  if (minutes < 60) return `checked ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `checked ${hours} h ago`;
  return `checked ${Math.floor(hours / 24)} d ago`;
}
