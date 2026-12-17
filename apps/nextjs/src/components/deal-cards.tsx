"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";

import { cn } from "@acme/ui";
import { purchaseStoreFromDeal, toCents } from "@acme/validators";

import type { Deal, DealComparison } from "./deal-comparison";
import { useAddGame } from "./add-game";
import { useBacklog } from "./backlog-provider";
import {
  checkedAgo,
  hasSteamComparison,
  isSavedDeal,
  offerUrl,
  steamIdentity,
} from "./deal-comparison";
import {
  GameArt,
  libraryHero,
  price,
  storeName,
  TrackActions,
} from "./game-ui";
import { lastChecked } from "./price-ui";

interface DealGroup {
  key: string;
  deal: Deal;
  /** Distinct other stores selling the same game among loaded offers. */
  otherStores: number;
}

export interface ComparedDeal extends DealGroup {
  comparison: DealComparison;
  retrySteam?: () => void;
}

type DealSlot = "featured" | "card" | "row" | "steam";
export interface DealPlacement {
  key: string;
  slot: DealSlot;
  offerId?: string;
}
type VisibleDeal = ComparedDeal & Pick<DealPlacement, "slot">;

/** "Borderlands 3 Super Deluxe (EPIC)" and "…Deluxe™" name the same game. */
const normalTitle = (title: string) =>
  title
    .toLowerCase()
    .replace(/\s*[([][^)\]]*[)\]]\s*/g, " ")
    .replace(/[™®©:–—-]/g, " ")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Stores name the same edition differently: "Back 4 Blood Deluxe" and
 * "Back 4 Blood: Deluxe Edition", "Hogwarts Legacy: Deluxe Edition" and
 * "…Digital Deluxe Edition". One row per edition, cheapest offer first.
 */
const editionKey = (title: string) =>
  normalTitle(title)
    .replace(/\bdigital deluxe\b/g, "deluxe")
    .replace(/\bedition\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Collapses one-offer-per-store results into one row per game. */
export function groupDeals(deals: Deal[]): DealGroup[] {
  const groups = new Map<string, { deal: Deal; stores: Set<string> }>();
  const confirmed = new Map<string, Deal>();
  const identitiesByAlias = new Map<string, Set<string>>();
  const identityKey = (deal: Deal) => {
    const identity = steamIdentity(deal);
    if (identity)
      return identity.packageId == null
        ? `app-${identity.appId}`
        : `pkg-${identity.packageId}`;
  };
  for (const deal of deals) {
    const key = identityKey(deal);
    if (!key) continue;
    confirmed.set(key, deal);
    const alias = editionKey(deal.title);
    const identities = identitiesByAlias.get(alias) ?? new Set<string>();
    identities.add(key);
    identitiesByAlias.set(alias, identities);
  }
  for (const deal of deals) {
    const alias = editionKey(deal.title);
    const identities = identitiesByAlias.get(alias);
    const onlyIdentity =
      identities?.size === 1 ? [...identities][0] : undefined;
    const key = identityKey(deal) ?? onlyIdentity ?? alias;
    const group = groups.get(key);
    if (!group)
      groups.set(key, { deal, stores: new Set([deal.storeId ?? deal.id]) });
    else {
      group.stores.add(deal.storeId ?? deal.id);
      const saved = isSavedDeal(deal);
      const previousSaved = isSavedDeal(group.deal);
      if (
        saved === previousSaved
          ? toCents(deal.cheapestPrice) < toCents(group.deal.cheapestPrice)
          : !saved
      )
        group.deal = deal;
    }
  }
  return [...groups].map(([key, { deal, stores }]) => {
    const identity = confirmed.get(key);
    return {
      key,
      deal:
        !steamIdentity(deal) && identity
          ? {
              ...deal,
              steamAppId: identity.steamAppId,
              steamMatch: identity.steamMatch,
              steamQuote: identity.steamQuote,
              steamLookupStatus: "matched",
            }
          : deal,
      otherStores: stores.size - 1,
    };
  });
}

export function rankDeals(groups: ComparedDeal[]) {
  const rank = ({ deal, comparison }: ComparedDeal) =>
    hasSteamComparison(comparison)
      ? 0
      : comparison.kind === "steam-offer"
        ? 3
        : deal.steamAppId || deal.steamMatch
          ? 1
          : 2;
  const gap = ({ comparison }: ComparedDeal) =>
    comparison.kind === "cheaper"
      ? comparison.savingCents
      : comparison.kind === "steam-cheaper"
        ? -comparison.extraCents
        : 0;
  return [...groups].sort((a, b) => rank(a) - rank(b) || gap(b) - gap(a));
}

/** Capture card slots along with order, before late prices arrive. */
export function placeDeals(
  groups: ComparedDeal[],
  bestDeals: boolean,
  previous: DealPlacement[] = [],
): DealPlacement[] {
  const highlight = bestDeals && previous.length === 0;
  let featured = false;
  let cards = 0;
  const next = groups.map<DealPlacement>(({ key, deal, comparison }) => {
    const placement = { key, offerId: deal.id };
    if (comparison.kind === "steam-offer")
      return { ...placement, slot: "steam" };
    if (highlight && !featured && comparison.kind === "cheaper") {
      featured = true;
      return { ...placement, slot: "featured" };
    }
    if (highlight && cards < 3 && hasSteamComparison(comparison)) {
      cards++;
      return { ...placement, slot: "card" };
    }
    return { ...placement, slot: "row" };
  });
  return [...previous, ...next];
}

export function biggestSaving(groups: ComparedDeal[]) {
  let leader: { key: string; cents: number } | undefined;
  for (const { key, comparison } of groups) {
    if (
      comparison.kind === "cheaper" &&
      comparison.savingCents > (leader?.cents ?? 0)
    )
      leader = { key, cents: comparison.savingCents };
  }
  return leader?.key;
}

/** "Green Man Gaming" → "GMG", "GOG" → "GOG", "Fanatical" → "FAN". */
const storeInitials = (store: string) => {
  const words = store.split(/\s+/).filter(Boolean);
  return (
    words.length > 1 ? words.map((word) => word[0]).join("") : store.slice(0, 3)
  ).toUpperCase();
};

const storeArt = (deal: Deal) =>
  deal.thumb.includes("/default_box_art") ? undefined : deal.thumb;

export const offerAnchor = (deal: Deal) =>
  `offer-${encodeURIComponent(deal.id)}`;

const dealDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatDealDate(at: string | number | null | undefined) {
  const date = at == null ? null : new Date(at);
  return date && Number.isFinite(date.getTime()) ? dealDate.format(date) : null;
}

const settledWithoutComparison = (comparison: DealComparison) =>
  comparison.kind !== "checking" &&
  comparison.kind !== "steam-offer" &&
  !hasSteamComparison(comparison);

function SteamQuoteLine({
  deal,
  comparison,
  retrySteam,
  now,
}: {
  deal: Deal;
  comparison: DealComparison;
  retrySteam?: () => void;
  now: number;
}) {
  if (comparison.kind === "steam-offer") return null;
  if (isSavedDeal(deal) && deal.lastCheckedAt !== undefined)
    return (
      <span className="saved-price">{lastChecked(deal.lastCheckedAt)}</span>
    );
  if (!("steamCents" in comparison)) {
    if (comparison.kind === "checking") return <span>Checking Steam…</span>;
    if (comparison.kind === "no-price" || comparison.kind === "none")
      return (
        <span className="deal-steam-status">
          <span className="deal-status-full">
            {comparison.kind === "no-price"
              ? "Not sold on Steam"
              : "No Steam match"}
          </span>
        </span>
      );
    return (
      <span className="deal-steam-error">
        {comparison.kind === "lookup-failed"
          ? deal.steamLookupStalled
            ? "Still checking Steam"
            : "Steam check unavailable"
          : "Steam price unavailable"}
        {retrySteam && (
          <>
            {" · "}
            <button
              type="button"
              className="text-link"
              aria-label={`Retry the Steam check for ${deal.title}`}
              onClick={retrySteam}
            >
              Retry
            </button>
          </>
        )}
      </span>
    );
  }
  return (
    <>
      <span className="deal-steam-amount">
        <span className="ledger-label">
          <span className="ledger-label-long">
            {comparison.edition ? "Steam edition" : "Steam"}
          </span>
          {comparison.edition && (
            <span className="ledger-edition-label" aria-hidden="true">
              Edition
            </span>
          )}
        </span>{" "}
        <span className="ledger-value">
          {price(comparison.steamCents / 100)}
        </span>
      </span>
      {comparison.kind === "stale" && (
        <span className="deal-steam-age">
          <span className="deal-steam-separator"> · </span>
          {comparison.storeCheck ? "offer " : null}
          {checkedAgo(comparison.checkedAt, now)}
        </span>
      )}
    </>
  );
}

function SteamResult({
  comparison,
  featured,
}: {
  comparison: DealComparison;
  featured: boolean;
}) {
  if (comparison.kind === "cheaper")
    return (
      <strong className="deal-saving">
        <span className="deal-saving-word">save </span>
        {price(comparison.savingCents / 100)}
        {/* A free offer already reads "Free"; "(−100%)" adds nothing. */}
        {featured && comparison.savingCents < comparison.steamCents && (
          <span className="deal-steam-discount">
            {" "}
            (−
            {Math.round((comparison.savingCents / comparison.steamCents) * 100)}
            %)
          </span>
        )}
      </strong>
    );
  if (comparison.kind === "steam-cheaper") return <span>Steam is cheaper</span>;
  if (comparison.kind === "same") return <span>Same price</span>;
  return null;
}

export function DealCards({
  groups,
  coverage,
  savedDate,
  rowMoves,
  groupUncompared,
  steamOnlyAction,
  biggest,
  now,
}: {
  groups: VisibleDeal[];
  coverage: "stores" | "steam" | "saved";
  savedDate: string | null;
  rowMoves: number;
  groupUncompared: boolean;
  steamOnlyAction?: { count: number; onClick: () => void };
  biggest?: string;
  now: number;
}) {
  const featured = groups.find(({ slot }) => slot === "featured");
  const cards = groups.filter(({ slot }) => slot === "card");
  const rows = groups.filter(({ slot }) => slot === "row");
  const steam = groups.filter(({ slot }) => slot === "steam");
  const firstUncompared = groupUncompared
    ? rows.findIndex(({ comparison }) => settledWithoutComparison(comparison))
    : -1;
  const uncomparedTail =
    firstUncompared === -1 ? [] : rows.slice(firstUncompared);
  const showDivider = uncomparedTail.every(({ comparison }) =>
    settledWithoutComparison(comparison),
  );
  const ledger = useRef<HTMLDivElement>(null);
  const previousLayout = useRef({
    rowMoves,
    positions: new Map<string, number>(),
  });
  useLayoutEffect(() => {
    const elements =
      ledger.current?.querySelectorAll<HTMLElement>("[data-deal-key]");
    const positions = new Map<string, number>();
    const previous = previousLayout.current;
    const animate =
      rowMoves > previous.rowMoves &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const element of elements ?? []) {
      const key = element.dataset.dealKey;
      if (!key) continue;
      const top = element.offsetTop;
      positions.set(key, top);
      const from = previous.positions.get(key);
      if (animate && from != null && from !== top)
        element.animate(
          [
            { transform: `translateY(${from - top}px)` },
            { transform: "translateY(0)" },
          ],
          { duration: 200, easing: "ease-out" },
        );
    }
    previousLayout.current = { rowMoves, positions };
  });
  const compared = groups.filter(({ comparison }) =>
    hasSteamComparison(comparison),
  );
  const render = (group: VisibleDeal) => (
    <DealOffer
      key={group.key}
      group={group}
      now={now}
      steamSales={coverage === "steam"}
      savedDate={savedDate}
      biggest={group.key === biggest}
    />
  );
  return (
    <div className="deal-results">
      {featured && render(featured)}
      {cards.length > 0 && <div className="deal-grid">{cards.map(render)}</div>}
      {(coverage === "stores"
        ? rows.some(({ comparison }) => hasSteamComparison(comparison))
        : rows.length > 0 || steam.length > 0) && (
        <div className="deal-ledger-header">
          {coverage === "saved" ? (
            <span>Saved offer</span>
          ) : coverage === "steam" ? (
            <span className="deal-steam-sale-header">Steam price</span>
          ) : (
            <>
              <span>Offer</span>
              <span>Steam</span>
              <span>You save</span>
            </>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <div
          className="deal-edition-list deal-ledger-rows"
          data-group-uncompared={groupUncompared || undefined}
          ref={ledger}
        >
          {rows.flatMap((group, index) =>
            showDivider && index === firstUncompared
              ? [
                  <h3
                    className="deal-uncompared-divider"
                    key="uncompared-divider"
                  >
                    No Steam comparison · {uncomparedTail.length}{" "}
                    {uncomparedTail.length === 1 ? "offer" : "offers"}
                  </h3>,
                  render(group),
                ]
              : render(group),
          )}
        </div>
      )}
      {steam.length > 0 && coverage === "steam" && (
        <div className="deal-edition-list">{steam.map(render)}</div>
      )}
      {steam.length > 0 && coverage === "stores" && (
        <section aria-labelledby="deals-steam-sales">
          <h3 className="deal-divider" id="deals-steam-sales">
            {steam.some(({ comparison }) => comparison.kind === "steam-offer")
              ? "On sale at Steam"
              : "Steam offers"}
          </h3>
          <div className="deal-edition-list">{steam.map(render)}</div>
        </section>
      )}
      {steamOnlyAction &&
        groups.length > 3 &&
        compared.length < 3 &&
        rows.some(({ comparison }) => comparison.kind === "none") && (
          <p className="glance-note px-3 py-2">
            <button
              type="button"
              className="text-link pointer-coarse:min-h-11"
              onClick={steamOnlyAction.onClick}
            >
              Show deals that activate on Steam ({steamOnlyAction.count}) →
            </button>
          </p>
        )}
    </div>
  );
}

function DealOffer({
  group,
  now,
  biggest,
  steamSales,
  savedDate,
}: {
  group: VisibleDeal;
  now: number;
  biggest: boolean;
  steamSales: boolean;
  savedDate: string | null;
}) {
  const { deal, comparison, slot, otherStores, retrySteam } = group;
  const featured = slot === "featured";
  const card = featured || slot === "card";
  const saved = isSavedDeal(deal);
  // A live offer kept after a failed re-check is aged, not a saved catalog
  // offer: it keeps "Last checked …" rather than a "Saved" date tag.
  const aged = saved && deal.source !== "catalog";
  const savedOn = savedDate;
  const [noArt, setNoArt] = useState(false);
  const [inset, setInset] = useState(!deal.steamAppId);
  const store = storeName(deal.storeId, deal.storeName, offerUrl(deal));
  const Heading = featured ? "h2" : "h3";
  const normalCents = toCents(deal.normalPrice);
  const showWas =
    !saved &&
    normalCents > toCents(deal.cheapestPrice) &&
    (!("steamCents" in comparison) ||
      Math.abs(normalCents - comparison.steamCents) > 1);
  const result = hasSteamComparison(comparison);
  const compact = !card && (steamSales || settledWithoutComparison(comparison));
  const steamMiss =
    compact &&
    !saved &&
    (comparison.kind === "none" || comparison.kind === "no-price");
  const title = <span className="deal-row-title-text">{deal.title}</span>;
  const showSteamQuote =
    (!saved || aged) && !steamSales && comparison.kind !== "steam-offer";
  const steamQuote = showSteamQuote && (
    <span
      className="deal-steam-quote"
      data-stale={comparison.kind === "stale" || undefined}
    >
      <span className="deal-phone-separator" aria-hidden="true">
        {" "}
        ·{" "}
      </span>
      <SteamQuoteLine
        deal={deal}
        comparison={comparison}
        retrySteam={retrySteam}
        now={now}
      />
    </span>
  );

  return (
    <article
      id={offerAnchor(deal)}
      className={cn(
        card ? "game-card deal-card" : "deal-row",
        featured && "deal-featured",
        featured && noArt && "no-art",
        featured && inset && "art-inset",
      )}
      data-testid="deal-card"
      data-deal-key={group.key}
      data-uncompared={compact || undefined}
      data-steam-miss={steamMiss || undefined}
      data-steam-sale={(steamSales && !card) || undefined}
      tabIndex={-1}
    >
      <div className={cn("deal-art", !card && "deal-row-art")}>
        {!card && !deal.steamAppId && !storeArt(deal) ? (
          // No Steam app and no store art: the store's initials, not a
          // generic image glyph that reads as broken.
          <div className="deal-store-tile" aria-hidden="true">
            {storeInitials(store)}
          </div>
        ) : (
          <GameArt
            key={deal.id}
            appId={deal.steamAppId}
            title={deal.title}
            src={
              steamSales || !deal.steamAppId
                ? storeArt(deal)
                : featured
                  ? libraryHero(deal.steamAppId)
                  : undefined
            }
            priority={featured}
            onMissing={featured ? () => setNoArt(true) : undefined}
            onArtLoad={
              featured
                ? (image) => {
                    setNoArt(false);
                    // Crop a wide hero full-bleed. Keep small headers at their own scale.
                    setInset(!deal.steamAppId || image.naturalWidth < 800);
                  }
                : undefined
            }
          />
        )}
      </div>
      <div className="deal-content">
        <div className={cn("deal-heading", !card && "deal-row-heading")}>
          {featured && (
            <p className="deal-featured-eyebrow">
              {biggest && comparison.kind === "cheaper"
                ? "Biggest saving vs Steam"
                : null}
            </p>
          )}
          {slot === "card" && comparison.kind === "cheaper" && (
            <span className="deal-ribbon">Beats Steam</span>
          )}
          <Heading
            className="deal-title"
            title={compact ? deal.title : undefined}
          >
            {deal.steamAppId ? (
              <Link href={`/game/${deal.steamAppId}`}>{title}</Link>
            ) : (
              title
            )}
          </Heading>
          <p className="deal-store">
            {store}
            {deal.steamRedeemable && deal.storeId !== "1" ? " · Steam key" : ""}
            {otherStores > 0
              ? ` · +${otherStores} ${otherStores === 1 ? "store" : "stores"}`
              : ""}
          </p>
        </div>
        <div className="deal-ledger">
          <div className="deal-row-price">
            {saved && !aged && (
              <span className="deal-saved-tag">
                <span className="sr-only">Saved price </span>
                <span aria-hidden="true">
                  {savedOn ? `Saved ${savedOn}` : "Saved"}
                </span>
              </span>
            )}
            {comparison.kind === "steam-cheaper" ? (
              // Buy goes to the cheaper Steam package, so this is the only
              // way to the retailer's own offer.
              <a
                className="price-link"
                href={offerUrl(deal)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${price(deal.cheapestPrice)} at ${store} (opens store)`}
              >
                <strong className="deal-price">
                  {price(deal.cheapestPrice)}
                </strong>
                <span className="deal-price-store" aria-hidden="true">
                  {" "}
                  {store}
                </span>
              </a>
            ) : (
              // Buy already links this offer; a second, text-sized link would
              // be a tiny duplicate touch target.
              <span className="price-link">
                <strong className="deal-price">
                  {price(deal.cheapestPrice)}
                </strong>
                <span className="deal-price-store"> {store}</span>
              </span>
            )}
            {((card && !featured) || (steamSales && !saved)) && (
              <p
                className={cn(
                  "deal-price-meta",
                  steamSales && "deal-sale-meta",
                )}
              >
                {showWas && (
                  <s>
                    <span className="sr-only">was </span>
                    {price(deal.normalPrice)}
                  </s>
                )}
                {!saved && deal.savingsPercent >= 1 && (
                  <span className="discount-label">
                    −{Math.round(deal.savingsPercent)}%
                  </span>
                )}
              </p>
            )}
          </div>
          {compact ? (
            showSteamQuote ? (
              <div className="steam-line deal-title-status">{steamQuote}</div>
            ) : saved && !aged && deal.savingsPercent >= 1 ? (
              // What the saved offer was worth, where uncompared rows show
              // their Steam status.
              <div className="deal-title-status deal-saved-detail">
                <span className="deal-phone-separator" aria-hidden="true">
                  {" "}
                  ·{" "}
                </span>
                −{Math.round(deal.savingsPercent)}% · was{" "}
                {price(deal.normalPrice)}
              </div>
            ) : null
          ) : (
            <div className="steam-line">
              {steamQuote || <span className="deal-steam-quote" />}
              <span className="deal-steam-result">
                {result && (
                  <span className="deal-comparison-dot" aria-hidden="true">
                    {" "}
                    ·{" "}
                  </span>
                )}
                <SteamResult comparison={comparison} featured={featured} />
              </span>
            </div>
          )}
        </div>
        <DealActions group={group} />
      </div>
    </article>
  );
}

function DealActions({ group }: { group: VisibleDeal }) {
  const { deal, comparison, slot } = group;
  const { winner } = comparison;
  const saved = isSavedDeal(deal);
  const openAddGame = useAddGame();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLDivElement>(null);
  // Escape or a click outside closes the Track options, like the pickers.
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        setOpen(false);
        toggle.current?.querySelector("button")?.focus();
        return;
      }
      if (!toggle.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, [open]);
  const appId = deal.steamMatch?.steamAppId ?? deal.steamAppId;
  // The compact Track button shows whether the game is already tracked.
  const { items } = useBacklog();
  const tracked = items.find((item) => item.steamAppId === appId);
  const store = storeName(
    winner.storeId,
    winner.storeId === deal.storeId ? deal.storeName : undefined,
    winner.url,
  );
  const wishlistBaseTitle =
    deal.steamMatch?.matchedBy === "edition-package"
      ? deal.steamMatch.baseTitle
      : undefined;
  const action = saved ? "Check price" : winner.cents === 0 ? "Get" : "Buy";
  return (
    <div className="deal-actions">
      <a
        className={cn("action deal-buy", slot !== "featured" && "secondary")}
        href={winner.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${saved ? `Check price for ${deal.title}` : winner.cents === 0 ? `Get ${deal.title} free` : `Buy ${deal.title}`} at ${store} (opens store)`}
      >
        <span className="deal-buy-short">
          {!saved && winner.cents === 0 ? "Get free" : action}
        </span>
        <span className="deal-buy-full">
          <span className="deal-buy-verb">{action} at </span>
          {store}
        </span>
        <span aria-hidden="true">↗</span>
      </a>
      {appId ? (
        <div
          className="track-toggle"
          data-open={open || undefined}
          ref={toggle}
        >
          <button
            type="button"
            className="action secondary track-toggle-button"
            data-tracked={
              tracked ? (tracked.isOwned ? "owned" : "wishlist") : undefined
            }
            aria-label={
              tracked
                ? `${deal.title} is ${tracked.isOwned ? "in your library" : "on your wishlist"}, tracking options`
                : `Track ${deal.title}`
            }
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {/* Same words as the deal cards: a tracked game says so. */}
            <span className="deal-track-label">
              {tracked ? (
                tracked.isOwned ? (
                  "In library"
                ) : (
                  <>
                    <span className="deal-track-heart" aria-hidden="true">
                      ♥
                    </span>{" "}
                    Wishlisted
                  </>
                )
              ) : (
                "Track"
              )}
            </span>
            <span className="deal-track-chevron" aria-hidden="true">
              {open ? "▴" : "▾"}
            </span>
            <svg
              className="deal-track-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill={tracked ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 4h12v16l-6-4-6 4z" />
            </svg>
          </button>
          <div className="track-toggle-body">
            <TrackActions
              steamAppId={appId}
              title={deal.title}
              wishlistBaseTitle={wishlistBaseTitle}
              price={winner.cents / 100}
              store={purchaseStoreFromDeal(winner.storeId)}
              saved={saved}
              offer={{
                store: storeName(
                  winner.storeId,
                  winner.storeId === deal.storeId ? deal.storeName : undefined,
                ),
                url: winner.url,
                source: saved
                  ? "catalog"
                  : comparison.kind === "steam-cheaper"
                    ? "steam"
                    : (deal.source ?? "cheapshark"),
              }}
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`Find ${deal.title} on Steam`}
          className="action secondary deal-find"
          onClick={() => openAddGame(deal.title)}
        >
          <span className="deal-buy-short">Find</span>
          <span className="deal-buy-full">Find it on Steam to track</span>
        </button>
      )}
    </div>
  );
}
