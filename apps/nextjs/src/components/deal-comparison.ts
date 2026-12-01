import type { RouterOutputs } from "@acme/api";
import { compareToSteam, isSteamMatchFresh, toCents } from "@acme/validators";

export type Deal = RouterOutputs["backlog"]["searchDeals"]["offers"][number] & {
  lastCheckedAt?: string | number;
};

export interface SteamQuote {
  price: number;
  checkedAt: number;
  invalidated: boolean;
}

export const steamQuoteMaxAge = 5 * 60_000;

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
  | { kind: "none" }
  | { kind: "steam-offer"; steamCents: number }
  | (Baseline &
      (
        | { kind: "stale"; checkedAt?: number }
        | { kind: "cheaper"; savingCents: number }
        | { kind: "same" }
        | { kind: "steam-cheaper"; extraCents: number }
      ))
);

export function dealComparison(
  deal: Deal,
  steamPrices: ReadonlyMap<number, SteamQuote>,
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

  // Use the package quote to preserve the edition being compared.
  const match = deal.steamMatch;
  const direct =
    deal.steamAppId == null ? undefined : steamPrices.get(deal.steamAppId);
  const quote = match ?? direct;
  const appId = match?.steamAppId ?? deal.steamAppId;
  if (!quote || appId == null) return { kind: "none", winner: offer };

  const baseline = {
    steamCents: toCents(quote.price),
    edition: Boolean(match),
    titleMatch: match?.matchedBy === "title",
  };
  const fresh = match
    ? isSteamMatchFresh(match, now)
    : direct &&
      !direct.invalidated &&
      now - direct.checkedAt <= steamQuoteMaxAge;
  if (!fresh)
    return {
      ...baseline,
      kind: "stale",
      checkedAt: quote.checkedAt,
      winner: offer,
    };

  const comparison = compareToSteam(deal.cheapestPrice, quote.price);
  if (!comparison) return { kind: "none", winner: offer };
  return {
    ...baseline,
    ...comparison,
    winner:
      comparison.kind === "steam-cheaper"
        ? {
            url:
              match?.packageId == null
                ? steamAppUrl(appId)
                : `https://store.steampowered.com/sub/${match.packageId}/`,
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
