"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";

import { cn } from "@acme/ui";
import {
  compareToSteam,
  itemPlatform,
  platformNames,
  priceFreshness,
  riotGame,
} from "@acme/validators";

import type { Prices } from "~/components/price-ui";
import { useAmbientTint } from "~/components/ambient";
import { BackLink } from "~/components/back-link";
import { BacklogEditor } from "~/components/backlog-editor";
import { featuredGames, useBacklog } from "~/components/backlog-provider";
import { canLaunch } from "~/components/collection";
import { EmptyArt } from "~/components/empty-art";
import {
  gameLogo,
  headerArt,
  LaunchLink,
  libraryHero,
  money,
  price,
  storeName,
} from "~/components/game-ui";
import {
  alertFor,
  bestOffer,
  hasFreshPrices,
  lastChecked,
  LegacyWatchNotice,
  lowLabel,
  lowQualifier,
  nextCheckSentence,
  nextPriceExpiry,
  otherStoresPausedUntil,
  priceCheckedAt,
  priceExpiryOptions,
  priceLabel,
  priceRefetchOptions,
  PricesChecked,
  priceState,
  steamDelta,
  targetGap,
  useGamePriceOptions,
  usePriceConnection,
  usePriceDeadline,
  watchTitle,
} from "~/components/price-ui";
import { useTRPC } from "~/trpc/react";
import { BacklogFeed } from "../../_components/backlog-feed";
import styles from "../../styles/game.module.css";

const lowDateLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** True when most letters are capitals, e.g. "THE CRITICALLY ACCLAIMED…". */
const shouting = (text: string) => {
  const letters = text.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "");
  return letters.length >= 4 && upper.length / letters.length >= 0.8;
};
/** Steam sometimes stores names and blurbs in all caps; display them calmly. */
const titleCase = (text: string) =>
  shouting(text)
    ? text
        .toLowerCase()
        .replace(
          /(^|[\s:–-])(\p{L})/gu,
          (_, p, c: string) => `${p}${c.toUpperCase()}`,
        )
    : text;
// Words that stay capitalised when a shouting sentence is calmed down.
const keepUpper = new Set([
  "RPG",
  "ARPG",
  "JRPG",
  "FPS",
  "RTS",
  "MMO",
  "MMORPG",
  "DLC",
  "PC",
  "VR",
  "AI",
  "PVP",
  "PVE",
  "2D",
  "3D",
  "II",
  "III",
  "IV",
  "VI",
  "VII",
  "VIII",
  "IX",
  "XI",
  "XII",
]);

/**
 * Calms each shouting sentence on its own; mixed-case text is untouched.
 * Acronyms and words from the game's title keep their capitals.
 */
const sentenceCase = (text: string, title: string) => {
  const titleWords = new Map(
    title
      .split(/\s+/)
      .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
      .filter(Boolean)
      .map((word) => [word.toUpperCase(), word]),
  );
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) =>
      shouting(sentence)
        ? sentence
            .split(/(\s+)/)
            .map((token) => {
              const bare = token.replace(/[^\p{L}\p{N}]/gu, "");
              if (keepUpper.has(bare)) return token;
              const fromTitle = titleWords.get(bare.toUpperCase());
              return fromTitle
                ? token.replace(bare, fromTitle)
                : token.toLowerCase();
            })
            .join("")
            .replace(
              /^(\P{L}*)(\p{L})/u,
              (_, p: string, c: string) => `${p}${c.toUpperCase()}`,
            )
        : sentence,
    )
    .join(" ");
};

/** Steam first as the baseline, then other stores, cheapest first. */
function StorePrices({
  prices,
  steamUrl,
  live,
  comparisonFresh,
  collapsed = false,
}: {
  prices: Prices;
  steamUrl: string;
  live: boolean;
  comparisonFresh: boolean;
  /** Owned games tuck the comparison away behind a toggle. */
  collapsed?: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const steamDeal = prices.deals.find((deal) => deal.storeID === "1");
  const steam = steamDeal?.price ?? prices.steamPrice;
  const others = prices.deals.filter((deal) => deal.storeID !== "1");
  // Owned games show the baseline and two cheapest; the rest on request.
  const preview = collapsed ? 2 : 5;
  const visible = showAll ? others : others.slice(0, preview);
  const total = others.length + (steam != null ? 1 : 0);
  // Steam-only: the headline already is Steam's price, and there's nothing
  // to compare it with; a lone "Steam baseline" row would say it a third time.
  if (prices.source === "steam" && others.length === 0) return null;
  return (
    <>
      <ul className="store-prices">
        {steam != null && (
          <li className="store-baseline">
            <a
              href={steamDeal?.url ?? steamUrl}
              target="_blank"
              rel="noreferrer"
            >
              Steam <span className="baseline-tag">baseline</span>
              <span aria-hidden="true"> ↗</span>
            </a>
            <span className="store-price">
              {/* Steam's read can be older than the other stores' offers. */}
              {live && !comparisonFresh && prices.steamCheckedAt && (
                <span className="baseline-age">
                  {lastChecked(prices.steamCheckedAt).replace(
                    "Last checked",
                    "checked",
                  )}
                </span>
              )}
              <strong>{price(steam)}</strong>
            </span>
          </li>
        )}
        {visible.map((deal) => {
          const comparison = comparisonFresh
            ? compareToSteam(deal.price, steam)
            : null;
          return (
            <li key={deal.dealID}>
              <a href={deal.url} target="_blank" rel="noreferrer">
                {storeName(deal.storeID)}
                <span aria-hidden="true"> ↗</span>
              </a>
              <span className="store-price">
                {comparison?.kind === "cheaper" && (
                  <span className="store-saving">
                    −{price(comparison.savingCents / 100)}
                  </span>
                )}
                {live && deal.retailPrice > deal.price && (
                  <s>
                    <span className="sr-only">was </span>
                    {price(deal.retailPrice)}
                  </s>
                )}
                <strong>{price(deal.price)}</strong>
              </span>
            </li>
          );
        })}
      </ul>
      {others.length > preview && (
        <button
          type="button"
          className="text-link"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? "Show fewer stores" : `Compare all ${total} stores`}
        </button>
      )}
    </>
  );
}

/**
 * The game's wide hero art behind the page title. It drifts a little slower
 * than the page as you scroll (transform only; off with reduced motion).
 */
function HeroBackdrop({
  steamAppId,
  fallback,
}: {
  steamAppId: number;
  fallback: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState(libraryHero(steamAppId));
  useEffect(() => {
    const element = frame.current;
    if (
      !element ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let pending = 0;
    const update = () => {
      pending = 0;
      const offset = Math.min(window.scrollY, 600) * 0.18;
      element.style.transform = `translate3d(0, ${offset}px, 0)`;
    };
    const onScroll = () => {
      if (!pending) pending = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(pending);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  return (
    <div className="hero-backdrop" aria-hidden="true">
      <div ref={frame} className="hero-backdrop-frame">
        <Image
          src={src}
          alt=""
          fill
          sizes="(min-width: 1216px) 1168px, 100vw"
          priority
          onError={() => setSrc(fallback)}
        />
      </div>
    </div>
  );
}

/** The game's own logo as the title, with the name kept as text. */
function HeroTitle({
  steamAppId,
  title,
  logo = true,
}: {
  steamAppId: number;
  title: string;
  /** False when Steam has no logo to try (Riot's games). */
  logo?: boolean;
}) {
  // "logo": wide wordmark under a small name; "text": no usable wordmark
  // (missing, or a square emblem that doesn't say the name), so the name
  // itself is the big title.
  const [mode, setMode] = useState<"logo" | "text">(logo ? "logo" : "text");
  const ref = useRef<HTMLImageElement>(null);
  const evaluate = useCallback((image: HTMLImageElement) => {
    // Steam pads wordmarks onto a 640×360 canvas (1.78:1), so only
    // near-square art (emblems) counts as "no usable wordmark".
    setMode(image.naturalWidth < image.naturalHeight * 1.6 ? "text" : "logo");
  }, []);
  useEffect(() => {
    // Cached images can finish before React attaches the load handler.
    const image = ref.current;
    if (image?.complete) {
      if (image.naturalWidth) evaluate(image);
      else setMode("text");
    }
  }, [evaluate]);
  return (
    <h1 className={cn("hero-title", mode === "logo" && "has-logo")}>
      {/* Keyed so the swap inserts a new node rather than moving one. */}
      <span
        key={mode}
        className={mode === "logo" ? "hero-eyebrow" : "hero-name"}
      >
        {title}
      </span>
      {mode === "logo" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          className="hero-logo"
          src={gameLogo(steamAppId)}
          alt=""
          aria-hidden="true"
          onLoad={(event) => evaluate(event.currentTarget)}
          onError={() => setMode("text")}
        />
      )}
    </h1>
  );
}

export function GameHub({ steamAppId }: { steamAppId: number }) {
  const trpc = useTRPC();
  useAmbientTint(steamAppId);
  const connection = usePriceConnection();
  const gamePriceOptions = useGamePriceOptions();
  const input = { steamAppId };
  const game = useQuery(
    trpc.backlog.getGameDetails.queryOptions(input, {
      ...priceExpiryOptions,
      ...priceRefetchOptions,
    }),
  );
  // The initial request includes prices and news. Give each source its own retry.
  const priceCheck = useQuery(gamePriceOptions(steamAppId, false));
  const feedCheck = useQuery(
    trpc.backlog.getSteamFeed.queryOptions(input, { enabled: false }),
  );
  const { items } = useBacklog();
  const item = items.find((value) => value.steamAppId === steamAppId);
  const usingPriceCheck =
    !!priceCheck.data?.prices &&
    (priceCheck.dataUpdatedAt > game.dataUpdatedAt || !game.data?.prices);
  const prices = usingPriceCheck ? priceCheck.data?.prices : game.data?.prices;
  const title =
    (item ? watchTitle(item, prices) : undefined) ??
    featuredGames.find((value) => value.steamAppId === steamAppId)?.title ??
    titleCase(
      game.data?.metadata?.name ??
        game.data?.prices?.title ??
        (game.isPending ? "Loading game…" : `Steam app ${steamAppId}`),
    );
  const priceQuery = usingPriceCheck ? priceCheck : game;
  const state = priceState(prices, {
    fresh: hasFreshPrices(priceQuery, connection),
    now: connection.now,
    pending:
      connection.online &&
      (game.fetchStatus === "fetching" ||
        priceCheck.fetchStatus === "fetching"),
  });
  // One freshness reading per render for the headline, ledger and age label.
  // The shared price clock is advanced at each expiry (usePriceDeadline).
  const reads = priceFreshness(prices, connection.now);
  const pausedUntil = otherStoresPausedUntil([prices], connection.now);
  usePriceDeadline(nextPriceExpiry([prices], connection.now));
  const offer = bestOffer(prices);
  const lowDate =
    prices?.historicalLowSource === "cheapshark" && prices.historicalLowDate
      ? `${lowDateLabel.format(new Date(prices.historicalLowDate))} (CheapShark)`
      : null;
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const description = game.data?.metadata?.short_description
    ?.replace(/<[^>]*>/g, "")
    .trim();
  const steamUrl = `https://store.steampowered.com/app/${steamAppId}/`;
  // Riot's games live on Riot's site, are free, and aren't sold in PC stores.
  const riot = riotGame(steamAppId);
  const feed = feedCheck.data?.available
    ? feedCheck.data
    : (game.data?.feed ?? feedCheck.data);
  const detailsFailed = game.isError || (game.isSuccess && !game.data.metadata);
  const pricesFailed =
    priceQuery.isError ||
    (state === "unavailable" && detailsFailed) ||
    (state === "cached" && prices?.source === "catalog");
  const newsFailed =
    !feed?.available && (feedCheck.isError || feed?.available === false);
  const combinedOutage =
    !riot &&
    connection.online &&
    [detailsFailed, pricesFailed, newsFailed].filter(Boolean).length >= 2;
  const retrying =
    game.isFetching || priceCheck.isFetching || feedCheck.isFetching;
  const gap =
    item && !item.isOwned
      ? targetGap(item, prices, state, alertFor(item, prices, connection.now))
      : null;
  const checkedAt = priceCheckedAt(prices);
  const comparison = steamDelta(prices, state, connection.now);
  const patches = feed?.patchNotes ?? [];
  const events = feed?.events ?? [];
  // Community posts only count when the feed's checkbox is selected.
  const patchCount = patches.some((post) => post.official !== false);
  const eventCount = events.some((post) => post.official !== false);
  const back = item?.isOwned
    ? { href: "/library", label: "Library" }
    : item
      ? { href: "/wishlist", label: "Wishlist" }
      : { href: "/deals", label: "Deals" };
  return (
    <main className="page-shell">
      <section data-reveal className="game-hero">
        <HeroBackdrop
          steamAppId={steamAppId}
          fallback={game.data?.metadata?.header_image ?? headerArt(steamAppId)}
        />
        <div className="hero-body">
          <BackLink fallbackHref={back.href} fallbackLabel={back.label} />
          <HeroTitle
            key={steamAppId}
            steamAppId={steamAppId}
            title={title}
            logo={!riot}
          />
          <div className={cn(styles.heroDetails, "max-w-4xl")}>
            <div
              className={cn(
                "hero-actions flex flex-wrap items-center gap-2",
                !item?.isOwned && !riot && styles.storeActions,
              )}
            >
              {canLaunch(item) ? (
                <LaunchLink
                  steamAppId={steamAppId}
                  title={title}
                  testId="launch-game-btn"
                />
              ) : riot && !item?.isOwned ? (
                <a
                  className="action"
                  href={riot.site}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Play free at Riot Games <span aria-hidden="true">↗</span>
                </a>
              ) : state === "checking" && !item?.isOwned ? (
                <span className={styles.checking}>Checking stores…</span>
              ) : offer && !item?.isOwned ? (
                <a
                  className={cn("action", styles.purchase)}
                  href={offer.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {state === "cached"
                    ? `Check price at ${offer.store}`
                    : offer.price === 0
                      ? `Get it free at ${offer.store}`
                      : `Buy for ${money(offer.price)} at ${offer.store}`}
                  <span aria-hidden="true">↗</span>
                </a>
              ) : null}
              {offer && !item?.isOwned && !riot && comparison && (
                <span className={styles.comparison}>{comparison}</span>
              )}
              <a
                className="action secondary"
                href={riot?.site ?? steamUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {riot ? `${riot.title} site` : "Steam store page"}{" "}
                <span aria-hidden="true">↗</span>
              </a>
            </div>
            <div
              className={cn(
                styles.descriptionSlot,
                item?.isOwned && "max-sm:hidden",
              )}
            >
              {description ? (
                <>
                  <p
                    className="hero-description"
                    id="hero-description"
                    data-expanded={descriptionOpen || undefined}
                  >
                    {sentenceCase(description, title)}
                  </p>
                  {/* The description is clamped to two lines; let it open. */}
                  {description.length > 140 && (
                    <button
                      type="button"
                      className="text-link hero-description-toggle"
                      aria-expanded={descriptionOpen}
                      aria-controls="hero-description"
                      onClick={() => setDescriptionOpen((open) => !open)}
                    >
                      {descriptionOpen ? "Show less" : "Read more"}
                    </button>
                  )}
                </>
              ) : detailsFailed && !combinedOutage ? (
                <p role="alert">
                  Steam details didn’t load.{" "}
                  <button
                    className="text-link"
                    onClick={() => void game.refetch()}
                  >
                    Try again
                  </button>
                </p>
              ) : null}
            </div>
          </div>
          {item?.isOwned && !canLaunch(item) && (
            <p className="hero-meta">
              Plays on {platformNames[itemPlatform(item)]}. Launch it from
              there.
            </p>
          )}
        </div>
      </section>
      <section
        data-reveal
        className="hub-grid md:grid-rows-[auto_1fr] md:[&>.backlog-editor]:col-start-2 md:[&>.backlog-editor]:row-span-2 md:[&>.backlog-editor]:row-start-1"
      >
        {/* Prices lead for every game: that's what Gemuzu adds over Steam. */}
        <div className={cn("panel space-y-4", styles.priceCard)}>
          <div className="section-heading">
            <h2>{riot ? "Price" : "Prices across stores"}</h2>
          </div>
          {combinedOutage && (
            <div className={cn("price-status", styles.outage)}>
              <p role="status">
                Steam isn&apos;t responding. Prices, details and news will load
                when it does.
              </p>
              <button
                type="button"
                className="action secondary"
                disabled={retrying}
                onClick={() =>
                  void Promise.all([
                    game.refetch(),
                    priceCheck.refetch(),
                    feedCheck.refetch(),
                  ])
                }
              >
                {retrying ? "Trying again…" : "Try again"}
              </button>
            </div>
          )}
          {riot ? (
            <div className="space-y-1">
              <p className="hub-price">Free</p>
              <p className="text-muted-foreground text-sm">
                Free to play in the Riot Client. Riot’s games aren’t sold in PC
                stores, so there are no prices to compare.
              </p>
            </div>
          ) : combinedOutage && !offer ? null : !offer &&
            (!connection.online || game.fetchStatus === "paused") ? (
            <p role="status" className="price-status filter-help">
              You’re offline. Prices will load when you reconnect.
            </p>
          ) : pricesFailed && !offer ? (
            <p className="price-status text-sm">
              Couldn’t check store prices.{" "}
              <button className="text-link" onClick={() => void game.refetch()}>
                Try again
              </button>
            </p>
          ) : state === "checking" ? (
            <p role="status" className="price-status">
              Checking stores…
            </p>
          ) : offer && prices ? (
            <>
              <div className="space-y-1">
                <p className="text-muted-foreground text-xs font-medium">
                  {priceLabel(state)}
                </p>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="hub-price">{price(offer.price)}</p>
                  <p className="text-sm font-medium">
                    {comparison ??
                      // Steam-only: the label already says "Steam price".
                      (state === "steam-only" ? null : `at ${offer.store}`)}
                  </p>
                </div>
                {state !== "cached" &&
                  (prices.historicalLow != null || gap) && (
                    <p className="text-muted-foreground text-sm">
                      {[
                        prices.historicalLow != null
                          ? [
                              `${lowLabel(prices)} ${price(prices.historicalLow)}`,
                              lowQualifier(prices) ?? lowDate,
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : null,
                        gap,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
              </div>
              {state !== "cached" ? (
                <PricesChecked at={new Date(checkedAt).getTime()} />
              ) : null}
              {state === "cached" && (
                <p className="price-source-note">
                  {lastChecked(checkedAt)}
                  {connection.online && !combinedOutage && pricesFailed && (
                    <>
                      {" "}
                      ·{" "}
                      <button
                        className="text-link"
                        onClick={() => void game.refetch()}
                      >
                        Try again
                      </button>
                    </>
                  )}
                </p>
              )}
              {state === "steam-only" &&
                (pausedUntil ? (
                  // A retry can't reach paused stores; say when we'll ask.
                  <p className="price-source-note">
                    Other stores are rate-limiting us.{" "}
                    {nextCheckSentence(pausedUntil)}
                  </p>
                ) : (
                  <p className="price-source-note">
                    Other stores couldn’t be checked right now. ·{" "}
                    <button
                      type="button"
                      className="text-link inline-retry"
                      disabled={priceCheck.isFetching}
                      onClick={() => void priceCheck.refetch()}
                    >
                      Try again
                    </button>
                  </p>
                ))}
              {item && !item.isOwned && (
                <LegacyWatchNotice item={item} prices={prices} />
              )}
              <StorePrices
                prices={prices}
                steamUrl={steamUrl}
                live={state !== "cached"}
                comparisonFresh={state !== "cached" && reads.comparison}
                collapsed={item?.isOwned}
              />
            </>
          ) : (
            <p className="text-muted-foreground text-sm">
              No store is listing a price for this game right now.{" "}
              <a
                className="text-link"
                href={steamUrl}
                target="_blank"
                rel="noreferrer"
              >
                Check Steam ↗
              </a>
            </p>
          )}
        </div>

        <BacklogEditor
          steamAppId={steamAppId}
          title={title}
          loading={game.isPending && game.fetchStatus !== "paused" && !item}
        />
        <section
          className={cn(
            "space-y-5 md:col-start-1 md:row-start-2",
            !patches.length && "[&_#tab-patches_.tab-count]:hidden",
            !events.length && "[&_#tab-events_.tab-count]:hidden",
            !patchCount &&
              "[&:not(:has(input:checked))_#tab-patches_.tab-count]:hidden",
            !eventCount &&
              "[&:not(:has(input:checked))_#tab-events_.tab-count]:hidden",
          )}
        >
          <div className="section-heading">
            <h2>Patch notes &amp; events</h2>
          </div>
          {game.fetchStatus === "paused" ? (
            <p role="status" className="filter-help">
              You’re offline. News will load when you reconnect.
            </p>
          ) : game.isPending ? (
            <p role="status">
              {riot ? "Loading Riot news…" : "Loading Steam news…"}
            </p>
          ) : combinedOutage && !feed?.available ? (
            // An illustration and a plain sentence, not a lone line over an
            // empty column.
            <div className="news-outage">
              <EmptyArt name="updates" />
              <p className="text-muted-foreground text-sm">
                Patch notes and events load when Steam responds.
              </p>
            </div>
          ) : (
            <BacklogFeed
              key={steamAppId}
              steamAppId={steamAppId}
              initialFeed={feed}
            />
          )}
        </section>
      </section>
    </main>
  );
}
