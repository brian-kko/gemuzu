import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { initTRPC } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import SuperJSON from "superjson";
import { z } from "zod/v4";

import type {
  SteamDealMatch,
  SteamEditionLookup,
  SteamLookupStatus,
  SteamQuote,
} from "@acme/validators";
import {
  BacklogExportSchema,
  cleanSteamText,
  CollectionFeedInputSchema,
  digestNews,
  GameSearchInputSchema,
  parsePatchNotes,
  PatchNotesInputSchema,
  PriceHistoryInputSchema,
  priceHistorySteps,
  riotGame,
  SearchDealsInputSchema,
  searchRiotGames,
  SteamFeedInputSchema,
  summarizePatch,
  UpsertBacklogItemSchema,
} from "@acme/validators";

import { mockDeals } from "../ux/deal-fixtures";

type Backup = z.infer<typeof BacklogExportSchema>;
const backup: Backup = {
  version: 1,
  exportedAt: "2026-10-22T12:00:00.000Z",
  items: [
    {
      steamAppId: 1091500,
      title: "Cyberpunk 2077",
      isOwned: true,
      amountPaid: 29.99,
    },
  ],
};
const titles: Record<number, string> = {
  1091500: "Cyberpunk 2077",
  1245620: "Elden Ring",
  553850: "Helldivers 2",
  1086940: "Baldur's Gate 3",
  730: "Counter-Strike 2",
  570: "Dota 2",
  1145360: "Hades",
  1422450: "Deadlock",
};
function steamFeed(steamAppId: number) {
  // Riot's games get Riot-sourced posts that open on Riot's site.
  const riot = riotGame(steamAppId);
  const item = {
    steamAppId,
    cleanSummary: "Performance improvements and bug fixes.",
    digest: digestNews("Performance improvements and bug fixes.", ""),
    patchCounts: null,
    url: riot
      ? `${riot.site}/en-us/news/game-updates/patch-notes`
      : `https://store.steampowered.com/news/app/${steamAppId}`,
    publishedAt: new Date("2026-10-22T12:00:00Z"),
    official: true,
    source: riot ? ("riot" as const) : ("steam" as const),
  };
  return {
    available: true,
    patchNotes: [0, 1, 2].map((index) => ({
      ...item,
      id: `patch-${index}`,
      category: "patch_note" as const,
      title: `${titles[steamAppId] ?? riot?.title ?? steamAppId} Patch ${index + 1}`,
    })),
    events: [
      {
        ...item,
        id: "festival",
        category: "event" as const,
        title: "Night City Festival",
        cleanSummary: "Join the limited-time celebration.",
        digest: digestNews(
          "Join the limited-time celebration.",
          "Night City Festival",
        ),
      },
      {
        ...item,
        id: "letter",
        official: false,
        category: "general" as const,
        title: "A letter from the developers",
        cleanSummary: "Thank you for playing.",
        digest: digestNews(
          "Thank you for playing.",
          "A letter from the developers",
        ),
      },
    ],
  };
}
const deals = Array.from({ length: 12 }, (_, index) => ({
  id: `deal-${index}`,
  steamAppId: index === 11 ? null : index === 0 ? 1091500 : 1000 + index,
  title: index === 0 ? "Cyberpunk 2077" : `Featured Game ${index}`,
  cheapestPrice: index === 1 ? 9.99 : 29.99 + index,
  normalPrice: 59.99,
  savingsPercent: index < 2 ? 50 : 30,
  storeId: index % 3 === 0 ? "7" : index % 3 === 1 ? "1" : "25",
  steamRedeemable: index % 3 === 1,
  url: `https://www.cheapshark.com/redirect?dealID=deal-${index}`,
  thumb:
    "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/header.jpg",
}));
const storeLedgerAppId = 424242;

function fixturePrices(steamAppId: number, checkedAt = Date.now()) {
  const prices = {
    title: titles[steamAppId] ?? "Game",
    currentPrice: 19.99,
    historicalLow: 14.99,
    historicalLowSource: "cheapshark",
    steamPrice: 24.99,
    source: "cheapshark",
    verifiedAt: new Date(checkedAt).toISOString(),
    offersCheckedAt: new Date(checkedAt).toISOString(),
    steamCheckedAt: new Date(checkedAt).toISOString(),
    deals: [
      {
        storeID: "1",
        dealID: "steam-deal",
        price: 19.99,
        retailPrice: 59.99,
        savings: 67,
        url: "https://www.cheapshark.com/redirect?dealID=steam-deal",
      },
    ],
  };
  if (steamAppId !== storeLedgerAppId) return prices;
  return {
    ...prices,
    currentPrice: 14.98,
    historicalLow: 0,
    historicalLowDate: "2025-03-12T00:00:00.000Z",
    steamPrice: 19.99,
    deals: [
      {
        storeID: "25",
        dealID: "epic-deal",
        price: 14.98,
        retailPrice: 59.99,
        savings: 75,
        url: "https://www.cheapshark.com/redirect?dealID=epic-deal",
      },
      {
        storeID: "7",
        dealID: "gog-deal",
        price: 19.989,
        retailPrice: 59.99,
        savings: 67,
        url: "https://www.cheapshark.com/redirect?dealID=gog-deal",
      },
      ...prices.deals,
    ],
  };
}
function searchFixtureDeals(input: z.infer<typeof SearchDealsInputSchema>) {
  if ((input?.page ?? 0) > 0) return [];
  let result = deals.filter(
    (deal) =>
      !input?.query ||
      deal.title.toLowerCase().includes(input.query.toLowerCase()),
  );
  if (input?.storeIds?.length)
    result = result.filter((deal) =>
      input.storeIds?.some((id) => id === deal.storeId),
    );
  const maxPrice = input?.maxPrice;
  if (maxPrice !== undefined)
    result = result.filter((deal) => deal.cheapestPrice <= maxPrice);
  if (input?.steamOnly) result = result.filter((deal) => deal.steamRedeemable);
  if (input?.onSale) result = result.filter((deal) => deal.savingsPercent > 0);
  return result;
}

type FixtureQuotes = Record<number, number | SteamQuote>;
const steamQuote = (price: number, checkedAt = Date.now()): SteamQuote => ({
  price,
  checkedAt,
  status: "ok",
});
const fixtureQuote = (quote: number | SteamQuote | undefined) =>
  typeof quote === "number" ? steamQuote(quote) : quote;

async function mockDealResults(
  page: Page,
  offers: ((typeof deals)[number] & {
    source?: "cheapshark" | "steam" | "catalog";
    steamMatch?: SteamDealMatch;
    steamQuote?: SteamQuote;
    steamLookupStatus?: SteamLookupStatus;
    checkedAt?: number;
    storeName?: string;
  })[],
  steamPrices:
    | FixtureQuotes
    | ((ids: number[], packageId?: number) => Promise<FixtureQuotes>),
  live = true,
  followUps: {
    edition?: (title: string) => Promise<SteamEditionLookup>;
    wishlist?: (appId: number) => ReturnType<typeof fixturePrices> | null;
    coverage?: "steam";
    /** Other stores paused after a rate limit until then (epoch ms). */
    pausedUntil?: number;
  } = {},
) {
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      searchDeals: t.procedure
        .input(SearchDealsInputSchema)
        .query(({ input }) => {
          const size = input?.pageSize ?? 60;
          const start = (input?.page ?? 0) * size;
          const coverage = followUps.coverage ?? (live ? "stores" : "saved");
          const visible =
            coverage === "steam" &&
            (start > 0 ||
              (input?.storeIds?.length && !input.storeIds.includes("1")))
              ? []
              : offers.slice(start, start + size);
          return {
            offers: visible.map((offer) => ({
              ...offer,
              checkedAt: live ? (offer.checkedAt ?? Date.now()) : undefined,
              steamQuote:
                offer.steamQuote ??
                (live &&
                typeof steamPrices !== "function" &&
                offer.steamAppId != null
                  ? fixtureQuote(steamPrices[offer.steamAppId])
                  : undefined),
            })),
            live,
            coverage,
            snapshotAt: live ? null : "2026-10-29",
            otherStoresRetryAt:
              coverage !== "stores" && followUps.pausedUntil
                ? new Date(followUps.pausedUntil).toISOString()
                : null,
          };
        }),
      getSteamPrices: t.procedure
        .input(
          z.object({
            steamAppIds: z.array(z.number()),
            packageId: z.number().optional(),
          }),
        )
        .query(async ({ input: { steamAppIds, packageId } }) => {
          const quotes =
            typeof steamPrices === "function"
              ? await steamPrices(steamAppIds, packageId)
              : steamPrices;
          return Object.fromEntries(
            steamAppIds.map((id) => [
              id,
              fixtureQuote(quotes[id]) ?? {
                status: "no-price",
                checkedAt: Date.now(),
              },
            ]),
          );
        }),
      getSteamEditionMatch: t.procedure
        .input(z.object({ title: z.string() }))
        .query(
          ({ input }) =>
            followUps.edition?.(input.title) ?? {
              steamLookupStatus: "none" as const,
            },
        ),
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => ({
          prices: followUps.wishlist
            ? followUps.wishlist(input.steamAppId)
            : fixturePrices(input.steamAppId),
        })),
      getCollectionFeed: t.procedure
        .input(z.unknown())
        .query(() => ({ items: [], unavailable: [] })),
      // Wishlist's chart asks for history after a test navigates there.
      getPriceHistory: t.procedure.input(z.unknown()).query(() => ({
        points: [],
        steps: [],
        observedSince: null,
        allTimeLow: null,
      })),
    }),
  });
  await page.route("**/api/trpc/**", async (route) => {
    const request = route.request();
    const response = await fetchRequestHandler({
      endpoint: "/api/trpc",
      router,
      createContext: () => ({}),
      req: new Request(request.url(), {
        headers: await request.allHeaders(),
      }),
    });
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
}
const patchPost = `[h3]Stratagems[/h3][p][i]AMW-20 APEX[/i][/p][p]Problem we want to solve:[/p][list][*]Demolition strength was too low[/*][/list][p]Changes:[/p][list][*]Decreased caliber from 60 to 20[/*][*]Increased demolition strength to 30[/*][/list][p][i]SG-22 BUSHWACKER[/i][/p][list][*]Increased damage from 405 to 486[/*][/list][h3]Fixes[/h3][list][*]Fixed a crash when joining a squad[/*][/list]`;
const deadlockPatchPost = [
  "[h3]Heroes[/h3][list]",
  "[*]Scorn - Heal from heroes increased from 1.2x to 1.3x[/*]",
  "[*]Sand Blast - T2 slow from -24% Slow and -26% Dash distance to -28% for both[/*]",
  "[*]Radiant Daggers - Range reduced from 30m to 25m (moved to T2)[/*]",
  "[*]Lurking Terrors - Fear buildup time reduced from 2s to 1.75s[/*]",
  "[/list]",
].join("");
const browserErrors = new WeakMap<Page, string[]>();
const wishlistHistoryFixtures = new WeakMap<
  Page,
  { ago: number; price: number; storeId: string }[]
>();
/** Pages whose next price-history request fails (one failure each). */
const failingHistory = new WeakSet<Page>();
/** Pages whose history reads report the snapshot store unavailable. */
const historyUnavailable = new WeakSet<Page>();
/** Pages whose history reads wait until the promise settles. */
const heldHistory = new WeakMap<Page, Promise<void>>();
/** Pages whose history reads keep failing until removed. */
const brokenHistory = new WeakSet<Page>();
/** Per page: how many history reads each game received. */
const historyReads = new WeakMap<Page, Map<number, number>>();
/** Per page: when CheapShark's low was read (epoch ms; default now). */
const historyLowCheckedAt = new WeakMap<Page, () => number>();

// Browser integration uses the actual tRPC serialization protocol with deterministic
// upstream results, so tests do not depend on credentials, PostgreSQL, or live sales.
const priceFixtureTimes = new WeakMap<Page, number>();
const priceFixtureOverrides = new WeakMap<
  Page,
  (
    id: number,
  ) => Omit<
    ReturnType<typeof fixturePrices>,
    "historicalLow" | "historicalLowSource"
  > & { historicalLow: number | null; historicalLowSource: string | null }
>();
const accountSeedFixtures = new WeakMap<Page, Backup["items"]>();
const pricesForPage = (page: Page, id: number) =>
  priceFixtureOverrides.get(page)?.(id) ??
  fixturePrices(id, priceFixtureTimes.get(page));

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("requestfailed", (request) => {
    // React Query cancels unused queries on navigation; these are not API failures.
    if (
      request.url().includes("/api/trpc/") &&
      request.failure()?.errorText !== "net::ERR_ABORTED"
    )
      errors.push(`Failed tRPC request: ${request.url()}`);
  });
  page.on("response", (response) => {
    if (response.url().includes("/api/trpc/") && response.status() >= 400)
      errors.push(`tRPC HTTP ${response.status()}`);
  });
  await page.route("**/api/auth/get-session**", (route) =>
    route.fulfill({ json: null }),
  );
  // Fixture games use made-up Steam IDs whose art doesn't exist. Optimized
  // images are same-origin, so their 404s would count as console errors;
  // these tests don't check artwork, so serve a 1×1 placeholder instead.
  await page.route("**/_next/image**", (route) =>
    route.fulfill({
      contentType: "image/gif",
      body: Buffer.from(
        "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
        "base64",
      ),
    }),
  );
  // Unoptimized images and plain <img> elements use the art resolver directly.
  await page.route("**/api/art/**", (route) =>
    route.fulfill({
      contentType: "image/gif",
      body: Buffer.from(
        "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
        "base64",
      ),
    }),
  );
  let accountItems = structuredClone(backup.items);
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      getBacklog: t.procedure.query(() => {
        accountItems = accountSeedFixtures.get(page) ?? accountItems;
        accountSeedFixtures.delete(page);
        return accountItems.map((item) => ({
          ...item,
          id: `item-${item.steamAppId}`,
          userId: "test-user",
          createdAt: new Date(),
          amountPaid: item.amountPaid ?? null,
          targetPrice: item.targetPrice ?? null,
          completionStatus: item.completionStatus ?? "backlog",
          notifyPatches: item.notifyPatches ?? true,
          notifyEvents: item.notifyEvents ?? true,
          purchaseStore: item.purchaseStore ?? null,
          platform: item.platform ?? null,
        }));
      }),
      exportBacklogJson: t.procedure
        .output(BacklogExportSchema)
        .query(() => ({ ...backup, items: accountItems })),
      importBacklogJson: t.procedure
        .input(BacklogExportSchema)
        .mutation(({ input }) => {
          accountItems = input.items;
          return { imported: input.items.length };
        }),
      importGuestItems: t.procedure
        .input(BacklogExportSchema)
        .mutation(({ input }) => {
          const fresh = input.items.filter(
            (item) =>
              !accountItems.some(
                (value) => value.steamAppId === item.steamAppId,
              ),
          );
          accountItems = [...accountItems, ...fresh];
          return {
            added: fresh.length,
            skipped: input.items.length - fresh.length,
          };
        }),
      searchGames: t.procedure
        .input(GameSearchInputSchema)
        .query(({ input }) => ({
          source: "steam" as const,
          results: [
            ...searchRiotGames(input.query).map((game) => ({
              steamAppId: game.id,
              title: game.title,
              image: "",
              price: 0,
              developer: "Riot Games",
              source: "riot" as const,
            })),
            ...Object.entries(titles)
              .filter(([, title]) =>
                title.toLowerCase().includes(input.query.toLowerCase()),
              )
              .map(([id, title]) => ({
                steamAppId: Number(id),
                title,
                image: "",
                price: 19.99,
              })),
          ],
        })),
      getCollectionFeed: t.procedure
        .input(CollectionFeedInputSchema)
        .query(({ input }) => ({
          unavailable: [],
          items: input.steamAppIds
            .flatMap((id) => {
              const feed = steamFeed(id);
              return [...feed.patchNotes, ...feed.events].map((item) => ({
                ...item,
                id: `${id}-${item.id}`,
              }));
            })
            .filter((item) => item.official)
            .slice(0, input.limit),
        })),
      removeBacklogItem: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .mutation(({ input }) => {
          accountItems = accountItems.filter(
            (item) => item.steamAppId !== input.steamAppId,
          );
          return { removed: input.steamAppId };
        }),
      getPatchNotes: t.procedure
        .input(PatchNotesInputSchema)
        .query(({ input }) => {
          const patch = parsePatchNotes(
            input.steamAppId === 1422450 ? deadlockPatchPost : patchPost,
            "Devoid of Liberty: 7.2.2",
          );
          return {
            steamAppId: input.steamAppId,
            gid: input.gid,
            title: "Devoid of Liberty: 7.2.2",
            url: "https://store.steampowered.com/news/app/553850",
            publishedAt: new Date("2026-10-29T12:00:00Z"),
            patch,
            summary: summarizePatch(patch),
            aiAvailable: true,
          };
        }),
      getPatchAiSummary: t.procedure.input(PatchNotesInputSchema).query(() => ({
        overview: "A small balance patch that makes two Stratagems hit harder.",
        highlights: ["Bushwacker damage up to 486"],
        subjects: [{ name: "AMW-20 APEX", group: "buff" as const }],
      })),
      getSteamPrices: t.procedure
        .input(z.object({ steamAppIds: z.array(z.number()) }))
        .query(({ input }) =>
          Object.fromEntries(
            input.steamAppIds.map((id) => [id, steamQuote(39.99)]),
          ),
        ),
      searchDeals: t.procedure
        .input(SearchDealsInputSchema)
        .query(({ input }) =>
          // "saved" simulates both providers failing.
          input?.query === "saved"
            ? {
                live: false,
                coverage: "saved" as const,
                snapshotAt: "2026-10-29",
                offers: searchFixtureDeals({ ...input, query: "" })
                  .slice(1, 3)
                  .map((deal) => ({ ...deal, source: "catalog" as const })),
              }
            : {
                live: true,
                coverage: "stores" as const,
                snapshotAt: null,
                offers: searchFixtureDeals(input).map((offer) => ({
                  ...offer,
                  checkedAt: Date.now(),
                  steamQuote:
                    offer.steamAppId && offer.storeId !== "1"
                      ? steamQuote(39.99)
                      : undefined,
                })),
              },
        ),

      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => ({
          prices: riotGame(input.steamAppId)
            ? null
            : pricesForPage(page, input.steamAppId),
        })),
      getPriceHistory: t.procedure
        .input(PriceHistoryInputSchema)
        .query(async ({ input }) => {
          const reads = historyReads.get(page) ?? new Map<number, number>();
          historyReads.set(page, reads);
          reads.set(input.steamAppId, (reads.get(input.steamAppId) ?? 0) + 1);
          await heldHistory.get(page);
          if (brokenHistory.has(page))
            throw new Error("Price history unavailable");
          if (failingHistory.has(page)) {
            failingHistory.delete(page);
            throw new Error("Price history unavailable");
          }
          if (historyUnavailable.has(page))
            return {
              points: [],
              steps: [],
              observedSince: null,
              allTimeLow:
                input.steamAppId === 553850
                  ? {
                      price: 17.99,
                      date: new Date(
                        Date.now() - 105 * 86_400_000,
                      ).toISOString(),
                      source: "cheapshark" as const,
                      checkedAt: new Date(
                        historyLowCheckedAt.get(page)?.() ?? Date.now(),
                      ).toISOString(),
                    }
                  : null,
              historyUnavailable: true,
            };
          const date = (ago: number) =>
            new Date(Date.now() - ago * 86_400_000).toISOString();
          const observations = wishlistHistoryFixtures.get(page) ?? [
            { ago: 4, price: 34.99, storeId: "1" },
            { ago: 3, price: 29.99, storeId: "7" },
            { ago: 1, price: 24.99, storeId: "7" },
          ];
          const points =
            input.steamAppId === 553850 ||
            (input.steamAppId === 424243 && wishlistHistoryFixtures.has(page))
              ? observations
                  .filter(({ ago }) => ago < input.days)
                  .map(({ ago, price, storeId }) => ({
                    date: date(ago).slice(0, 10),
                    price,
                    storeId,
                  }))
              : input.steamAppId === 1145360
                ? [{ date: date(0).slice(0, 10), price: 25.99, storeId: "7" }]
                : [];
          return {
            points,
            steps: priceHistorySteps(points),
            observedSince: points[0]?.date ?? null,
            allTimeLow:
              input.steamAppId === 553850
                ? {
                    price: 17.99,
                    date: date(105),
                    source: "cheapshark" as const,
                    checkedAt: new Date(
                      historyLowCheckedAt.get(page)?.() ?? Date.now(),
                    ).toISOString(),
                  }
                : null,
          };
        }),
      upsertBacklogItem: t.procedure
        .input(UpsertBacklogItemSchema)
        .mutation(({ input }) => {
          const previous = accountItems.find(
            (item) => item.steamAppId === input.steamAppId,
          );
          const item = {
            ...previous,
            ...input,
            isOwned: input.isOwned ?? previous?.isOwned ?? false,
            amountPaid: Object.hasOwn(input, "amountPaid")
              ? (input.amountPaid ?? undefined)
              : previous?.amountPaid,
            targetPrice: Object.hasOwn(input, "targetPrice")
              ? (input.targetPrice ?? undefined)
              : previous?.targetPrice,
            purchaseStore: Object.hasOwn(input, "purchaseStore")
              ? (input.purchaseStore ?? undefined)
              : previous?.purchaseStore,
            platform: Object.hasOwn(input, "platform")
              ? (input.platform ?? undefined)
              : previous?.platform,
          };
          accountItems = [
            ...accountItems.filter(
              (value) => value.steamAppId !== item.steamAppId,
            ),
            item,
          ];
          return item;
        }),
      getSteamFeed: t.procedure
        .input(SteamFeedInputSchema)
        .query(({ input }) => steamFeed(input.steamAppId ?? 1091500)),
      getGameDetails: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => ({
          steamAppId: input.steamAppId,
          feed:
            input.steamAppId === storeLedgerAppId
              ? { ...steamFeed(input.steamAppId), patchNotes: [] }
              : steamFeed(input.steamAppId),
          metadata: {
            name:
              titles[input.steamAppId] ??
              riotGame(input.steamAppId)?.title ??
              `Steam App ${input.steamAppId}`,
            short_description: "A world waiting to be explored.",
          },
          // Riot's games aren't sold in PC stores.
          prices: riotGame(input.steamAppId)
            ? null
            : pricesForPage(page, input.steamAppId),
        })),
    }),
  });
  await page.route("**/api/trpc/**", async (route) => {
    const request = route.request();
    const response = await fetchRequestHandler({
      endpoint: "/api/trpc",
      router,
      createContext: () => ({}),
      req: new Request(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
        ...(request.method() === "POST" ? { body: request.postData() } : {}),
      }),
    });
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
});

test.afterEach(({ page }) => {
  expect(
    browserErrors.get(page),
    "Browser console, page errors, and failed tRPC requests",
  ).toEqual([]);
});

test("guest dashboard previews and persistent navigation cover all main routes", async ({
  page,
}) => {
  // The fixture patch notes are dated; pin "now" so they stay inside 30 days.
  priceFixtureTimes.set(page, Date.parse("2026-10-29T12:00:00Z"));
  await page.clock.setFixedTime(new Date("2026-10-29T12:00:00Z"));
  await page.goto("/");
  await expect(page).toHaveTitle("Gemuzu");
  await expect(
    page.getByText("You’re exploring with sample games"),
  ).toBeVisible();
  for (const metric of ["Price alerts", "Total spent", "Spent on unplayed"])
    await expect(
      page.locator(".metric-card dt").getByText(metric, { exact: true }),
    ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Price watch" }),
  ).toBeVisible();
  await expect(page.locator(".watch-row")).toHaveCount(2);
  await expect(page.locator(".page-stat")).toHaveText("1 price alert");
  await expect(
    page.locator(".watch-row").first().locator(".watch-row-meta"),
  ).toContainText("less than Steam");
  await expect(page.getByRole("heading", { name: "Play next" })).toBeVisible();
  await expect(page.locator(".queue-card")).toHaveCount(2);
  const queue = page.getByRole("list", { name: "Up next" });
  await expect(queue.locator(".spotlight-index").first()).toHaveText("01");
  await expect(queue.getByRole("button").first()).toContainText("Elden Ring");
  await expect(queue.getByRole("button", { name: /Cyberpunk/ })).toHaveCount(0);
  await queue.getByRole("button", { name: /Feature Elden Ring/ }).click();
  await expect(
    page
      .locator(".spotlight-feature")
      .getByRole("link", { name: "Elden Ring" }),
  ).toBeFocused();
  await expect(queue.getByRole("button").first()).toContainText(
    "Cyberpunk 2077",
  );
  await expect(
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "What changed" }) })
      .getByRole("article"),
  ).toHaveCount(4);
  await expect(page.locator(".news-game").first()).toBeVisible();
  for (const [id, path, heading] of [
    ["deals", "/deals", "Deals"],
    ["library", "/library", "Library"],
    ["wishlist", "/wishlist", "Wishlist"],
    ["updates", "/updates", "Updates"],
    ["home", "/", "Home"],
  ]) {
    await page.getByTestId(`nav-${id}`).click();
    await expect(page).toHaveURL(path ?? "/");
    await expect(
      page.getByRole("heading", { level: 1, name: heading, exact: true }),
    ).toBeVisible();
    await expect(page.getByText("PC Companion: Web URI Mode")).toHaveCount(0);
  }
});

test("empty mastheads collapse to their title blocks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const masthead = page.locator(".page-heading");
  // Home keeps its counts line (24px) reserved; see home.css.
  const expectCompactMasthead = async (reserved = 0) => {
    await expect(masthead.locator(".cover-deck")).toHaveCount(0);
    await expect(masthead).toHaveCSS("padding-right", "0px");
    const headingHeight = await masthead.evaluate(
      (element) => element.getBoundingClientRect().height,
    );
    const titleHeight = await masthead
      .locator(".page-heading-content")
      .evaluate((element) => element.getBoundingClientRect().height);
    expect(headingHeight).toBeLessThanOrEqual(titleHeight + 48 + reserved);
  };

  await page.goto("/library");
  await page.getByRole("button", { name: "Clear sample games" }).click();
  await expect(page.getByText(/^Your library is empty/)).toBeVisible();
  await expectCompactMasthead();
  const gap = await page.locator(".collection-toolbar").evaluate((toolbar) => {
    const description = document.querySelector(".page-description");
    if (!description) throw new Error("Library description is missing");
    return (
      toolbar.getBoundingClientRect().top -
      description.getBoundingClientRect().bottom
    );
  });
  expect(gap).toBeLessThanOrEqual(40);

  for (const [path, emptyCopy] of [
    ["/wishlist", /^Your wishlist is empty/],
    ["/updates", /^Add games to your library or wishlist/],
  ] as const) {
    await page.goto(path);
    await expect(page.getByText(emptyCopy)).toBeVisible();
    await expectCompactMasthead();
  }
  await page.goto("/");
  await expect(page.getByText(/^Nothing in progress/)).toBeVisible();
  await expectCompactMasthead(24);

  await page.goto("/deals?q=deckless");
  await expect(
    page.getByText(/^No store has a deal on “deckless”/),
  ).toBeVisible();
  const radar = masthead.locator(".price-radar");
  await expect(radar).toHaveCount(0);
  await expectCompactMasthead();

  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: false,
    });
    window.dispatchEvent(new Event("offline"));
  });
  await page.getByTestId("deal-search-input").fill("offline deckless");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("Deals need a connection.")).toBeVisible();
  await expect(radar).toHaveCount(0);
  await expectCompactMasthead();
});

for (const width of [390, 1440]) {
  test(`empty Home stays compact and hides zero nav badges at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.addInitScript(() => {
      localStorage.setItem(
        "backlog-guest-v1",
        JSON.stringify({
          version: 1,
          exportedAt: "2026-10-22T12:00:00.000Z",
          items: [],
        }),
      );
    });
    await page.goto("/");
    const guest = page.getByRole("complementary", { name: "Guest mode" });
    await expect(guest).toContainText("Your games are saved in this browser");
    await expect(
      page.getByRole("link", { name: "Set a target on a wishlist game" }),
    ).toBeVisible();
    for (const name of ["library", "wishlist"]) {
      await expect(
        page.getByTestId(`nav-${name}`).locator(".nav-count"),
      ).toHaveCount(0);
    }
    const gap = await guest.evaluate((element) => {
      const description = document.querySelector(".page-description");
      if (!description) throw new Error("Home description is missing");
      return (
        element.getBoundingClientRect().top -
        description.getBoundingClientRect().bottom
      );
    });
    // The counts line keeps its 24px (it holds the server's sample counts),
    // so the guest strip sits one line lower than a bare heading would.
    expect(gap).toBeLessThanOrEqual(80);
    const cls = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let total = 0;
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (
                "hadRecentInput" in entry &&
                !entry.hadRecentInput &&
                "value" in entry &&
                typeof entry.value === "number"
              ) {
                total += entry.value;
              }
            }
          });
          observer.observe({ type: "layout-shift", buffered: true });
          setTimeout(() => {
            observer.disconnect();
            resolve(total);
          }, 300);
        }),
    );
    expect(cls).toBeLessThan(0.1);
  });
}

test("empty-state illustration motion starts and finishes at rest", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/wishlist");
  await page.getByRole("button", { name: "Clear sample games" }).click();
  const art = page.locator('.empty-art[data-art="wishlist"]');
  await expect(art).toBeVisible();
  await expect(art).toHaveAttribute("aria-hidden", "true");
  const poses = await art.evaluate((element) =>
    element.getAnimations({ subtree: true }).map((animation) => {
      const effect = animation.effect;
      if (!(effect instanceof KeyframeEffect) || !effect.target)
        throw new Error("Empty-state animation target is missing");
      const target = effect.target;
      const atRest = () => {
        const { transform, opacity } = getComputedStyle(target);
        return (
          opacity === "1" &&
          (transform === "none" || new DOMMatrixReadOnly(transform).isIdentity)
        );
      };
      const { endTime } = effect.getComputedTiming();
      if (typeof endTime !== "number")
        throw new Error("Empty-state animation should have a time duration");
      animation.pause();
      effect.updateTiming({ fill: "both" });
      animation.currentTime = 0;
      const startsAtRest = atRest();
      animation.currentTime = endTime;
      return { startsAtRest, endsAtRest: atRest() };
    }),
  );
  expect(poses).toEqual(
    Array.from({ length: 2 }, () => ({ startsAtRest: true, endsAtRest: true })),
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(art.locator(".ea-tag")).toHaveCSS("animation-name", "none");
  await expect(art.locator(".ea-target")).toHaveCSS("animation-name", "none");
});

test("Library and Wishlist card borders change instantly while art can move", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const path of ["/library", "/wishlist"]) {
    await page.goto(path);
    const card = page.locator(".game-card").first();
    await card.hover();
    await expect(card).toHaveCSS("transition-duration", "0s");
    await expect(card.locator(".game-art")).toHaveCSS(
      "transition-property",
      "transform",
    );
  }
});

test("Library deck links follow the visual order and open from the keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/library");
  const deck = page.getByRole("group", { name: "Library games", exact: true });
  const links = deck.getByRole("link");
  const titles = ["Cyberpunk 2077", "Elden Ring", "Baldur's Gate 3"];
  await expect(links).toHaveCount(titles.length);
  await expect(deck.getByRole("img")).toHaveCount(0);
  await expect(
    page.getByText("Steam · not confirmed · Paid $29.99", { exact: true }),
  ).toBeVisible();
  const leftEdges = await links.evaluateAll((elements) =>
    elements.map((element) => element.getBoundingClientRect().left),
  );
  expect(leftEdges).toEqual([...leftEdges].sort((a, b) => a - b));
  const firstCard = deck.locator(".deck-card").first();
  const restingTransform = await firstCard.evaluate(
    (element) => getComputedStyle(element).transform,
  );
  await page.locator("#main").focus();
  for (const [index, title] of titles.entries()) {
    await page.keyboard.press("Tab");
    const link = links.nth(index);
    await expect(link).toHaveAccessibleName(title);
    await expect(link).toBeFocused();
    await expect(deck.locator(".deck-card").nth(index)).toHaveCSS(
      "outline-width",
      "3px",
    );
    if (index === 0) {
      await expect(firstCard).not.toHaveCSS("transform", restingTransform);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(firstCard).toHaveCSS("outline-width", "3px");
      await expect(firstCard).toHaveCSS("transform", restingTransform);
    }
  }
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/game/1086940");
});

test("Library deck cards press in, and the hand holds still for reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const motion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto("/library");
    const deck = page.getByRole("group", {
      name: "Library games",
      exact: true,
    });
    await expect(deck.getByRole("link")).toHaveCount(3);
    const outer = deck.locator(".deck-card").last();
    const resting = await outer.evaluate(
      (element) => getComputedStyle(element).transform,
    );
    // Point at the first card's exposed sliver: the hand fans out, unless
    // motion is reduced, where it would only snap.
    const point = await deck.evaluate((element) => {
      const hit = element.querySelector(".deck-hit");
      if (!hit) throw new Error("Missing the first card");
      const box = hit.getBoundingClientRect();
      for (let y = box.top + box.height / 3; y < box.bottom; y += 8)
        for (let x = box.left; x < box.right; x += 4)
          if (document.elementFromPoint(x, y) === hit) return { x, y };
      throw new Error("The first card has no exposed sliver");
    });
    await page.mouse.move(point.x, point.y);
    await expect(deck.locator(".deck-card").first()).toHaveClass(/is-active/);
    if (motion === "reduce")
      await expect(outer).toHaveCSS("transform", resting);
    else await expect(outer).not.toHaveCSS("transform", resting);
    // Holding the press sinks the art (released elsewhere, so no click).
    await page.mouse.down();
    await expect(deck.locator(".deck-card").first().locator("img")).toHaveCSS(
      "scale",
      motion === "reduce" ? "none" : "0.98",
    );
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
});

test("Library deck follows the status filter and search", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/library");
  const deck = page.getByRole("group", { name: "Library games", exact: true });
  const links = deck.getByRole("link");
  const filters = page.getByRole("group", { name: "Filter by status" });
  const search = page.getByPlaceholder("Find in your library…");
  const rising = () =>
    deck.evaluate((element) =>
      [...element.querySelectorAll(".deck-card")].flatMap((card) =>
        card
          .getAnimations()
          .some(
            (animation) =>
              animation instanceof CSSTransition &&
              animation.transitionProperty === "translate",
          )
          ? [card.nextElementSibling?.getAttribute("title")]
          : [],
      ),
    );
  await expect(links).toHaveCount(3);
  await expect(deck).toHaveAttribute("data-live", "");
  // The cards painted with the page don't rise in.
  expect(await rising()).toEqual([]);

  await filters.getByRole("button", { name: /^Completed/ }).click();
  await expect(links).toHaveCount(1);
  await expect(links).toHaveAccessibleName("Baldur's Gate 3");

  // Games that rejoin the hand rise into place; the one already there doesn't.
  await page.addStyleTag({
    content: ".deck-card { transition-duration: 10s !important; }",
  });
  await filters.getByRole("button", { name: /^All/ }).click();
  await expect(links).toHaveCount(3);
  expect(await rising()).toEqual(["Cyberpunk 2077", "Elden Ring"]);
  await page.reload();

  // Nothing matches: the hand sinks behind the toolbar instead of leaving.
  await search.fill("zzz");
  await expect(deck).toHaveAttribute("data-muted", "");
  // Inert: its links can't be focused or tapped (role queries still see them).
  await expect(deck).toHaveAttribute("inert", "");
  await expect(deck.locator(".deck-card")).toHaveCount(3);
  await expect(deck.locator(".deck-card").first()).toHaveCSS(
    "translate",
    /^0px \d/,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(deck.locator(".deck-card").first()).toHaveCSS(
    "translate",
    "none",
  );
  await search.fill("");
  await expect(deck).not.toHaveAttribute("data-muted");
  await expect(deck).not.toHaveAttribute("inert");
  await expect(links).toHaveCount(3);
});

test.describe("touch", () => {
  test.use({ viewport: { width: 840, height: 900 }, hasTouch: true });
  test("the first tap on a Library deck card lifts it and the second opens it", async ({
    page,
  }) => {
    await page.goto("/library");
    const deck = page.getByRole("group", { name: "Library games" });
    await expect(deck.getByRole("link")).toHaveCount(3);
    const lifted = deck.locator(".deck-slot:has(.is-active) .deck-hit");
    // Cards overlap: tap the part of each one that's exposed.
    const tap = async (title: string) => {
      const point = await deck.evaluate((element, name) => {
        const hit = element.querySelector(`.deck-hit[title="${name}"]`);
        if (!hit) throw new Error(`No deck card for ${name}`);
        const box = hit.getBoundingClientRect();
        for (let y = box.top + box.height / 3; y < box.bottom; y += 8)
          for (let x = box.left; x < box.right; x += 4)
            if (document.elementFromPoint(x, y) === hit) return { x, y };
        throw new Error(`${name} has no exposed sliver`);
      }, title);
      await page.touchscreen.tap(point.x, point.y);
    };
    await tap("Elden Ring");
    await expect(page).toHaveURL("/library");
    await expect(lifted).toHaveAttribute("title", "Elden Ring");
    await tap("Cyberpunk 2077");
    await expect(page).toHaveURL("/library");
    await expect(lifted).toHaveAttribute("title", "Cyberpunk 2077");
    await tap("Cyberpunk 2077");
    await expect(page).toHaveURL("/game/1091500");
  });
});

test("a full Library hand lifts its outer card without clipping it", async ({
  page,
}) => {
  const games: [number, string][] = [
    [1091500, "Cyberpunk 2077"],
    [1245620, "Elden Ring"],
    [1086940, "Baldur's Gate 3"],
    [553850, "Helldivers 2"],
    [1145360, "Hades"],
    [1174180, "Red Dead Redemption 2"],
    [292030, "The Witcher 3"],
    [413150, "Stardew Valley"],
  ];
  await page.addInitScript((games) => {
    localStorage.setItem(
      "backlog-guest-v1",
      JSON.stringify({
        version: 1,
        exportedAt: "2026-12-01T12:00:00.000Z",
        items: games.map(([steamAppId, title]) => ({
          steamAppId,
          title,
          isOwned: true,
          notifyPatches: true,
          notifyEvents: false,
        })),
      }),
    );
  }, games);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const width of [1024, 1200, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/library");
    const deck = page.getByRole("group", { name: "Library games" });
    await expect(deck.getByRole("link")).toHaveCount(7);
    const last = deck.getByRole("link").last();
    const box = await last.boundingBox();
    if (!box) throw new Error("Missing the outer card");
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2);
    const card = deck.locator(".deck-card.is-active");
    await expect(card).toHaveCount(1);
    await card.evaluate((element) =>
      Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      ),
    );
    // The lifted card's ring (9px) and outline (3px) stay inside the box that
    // clips the hand, and the page never scrolls sideways.
    const [cardRight, clipRight, overflow] = await page.evaluate(() => [
      document.querySelector(".deck-card.is-active")?.getBoundingClientRect()
        .right ?? Infinity,
      document.querySelector(".deck-fade")?.getBoundingClientRect().right ?? 0,
      document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ]);
    expect(cardRight + 12, `${width}px`).toBeLessThanOrEqual(clipRight);
    expect(overflow).toBe(0);
    await page.mouse.move(0, 0);
  }
});

test("compact masthead decks clear the heading and wrapped navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 840, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/library");
  const deck = page.getByRole("group", { name: "Library games" });
  await expect(deck.getByRole("link")).toHaveCount(3);
  await expect(deck.locator(".deck-card").first()).toHaveCSS("width", "110px");
  await expect(deck.locator(".deck-card").first()).toHaveCSS("height", "165px");
  await expect(page.locator(".deck-fade")).toHaveCSS("bottom", "0px");
  await expect(page.locator(".deck-fade")).toHaveCSS(
    "mask-image",
    /linear-gradient/,
  );
  for (const width of [768, 840, 1023]) {
    await page.setViewportSize({ width, height: 900 });
    await deck.getByRole("link").last().hover();
    await expect(deck.locator(".deck-card").last()).toHaveCSS(
      "outline-width",
      "3px",
    );
    await deck.evaluate(async (element) => {
      await Promise.all(
        element
          .getAnimations({ subtree: true })
          .map((animation) => animation.finished.catch(() => undefined)),
      );
    });
    const content = await page.locator(".page-heading-content").boundingBox();
    const nav = await page.locator(".site-nav").boundingBox();
    if (!content || !nav) throw new Error("Library masthead or nav is missing");
    const boxes = await deck.locator(".deck-card").evaluateAll((elements) =>
      elements.map((element) => {
        const { left, top } = element.getBoundingClientRect();
        return { left, top };
      }),
    );
    expect(Math.min(...boxes.map(({ left }) => left))).toBeGreaterThan(
      content.x + content.width,
    );
    expect(Math.min(...boxes.map(({ top }) => top))).toBeGreaterThan(
      nav.y + nav.height,
    );
    expect(
      await page.evaluate(() => {
        const { clientWidth, scrollWidth } = document.documentElement;
        return scrollWidth - clientWidth;
      }),
    ).toBe(0);
  }
  await page.setViewportSize({ width: 767, height: 900 });
  await expect(deck).toBeHidden();
});

test("narrow pages keep navigation and content inside the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const path of ["/", "/library", "/wishlist", "/deals", "/updates"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      path,
    ).toBeLessThanOrEqual(320);
    if (path === "/updates")
      await expect(
        page.getByRole("combobox", { name: "Show news for" }),
      ).toBeVisible();
  }
});

test("clearing sample games keeps games the guest added", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add game" }).first().click();
  await page.getByRole("dialog").getByLabel("Search games").fill("Dota");
  await page
    .getByRole("button", {
      name: "I own it: add Dota 2 to library",
      exact: true,
    })
    .click();
  await expect(page.getByText("✓ In library")).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Clear sample games", exact: true })
    .click();
  await expect(
    page.getByText("Your games are saved in this browser"),
  ).toBeVisible();
  await page.getByTestId("nav-library").click();
  await expect(page.getByTestId("library-card")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Dota 2", exact: true }),
  ).toBeVisible();
  // An empty wishlist shows no count badge.
  await expect(page.getByTestId("nav-wishlist")).not.toContainText("0");
});

test("deals stack filters, show stores, sort offers, and save a wishlist", async ({
  page,
}) => {
  await page.goto("/deals");
  // Owned games are hidden by default; the sample library owns Cyberpunk 2077.
  await expect(page.getByTestId("deal-card")).toHaveCount(11);
  const count = page.locator(".result-count");
  await expect(count).toContainText("1 you own is hidden · Show");
  await count.getByRole("button", { name: "Show", exact: true }).click();
  await expect(page.getByTestId("deal-card")).toHaveCount(12);
  await expect(page).toHaveURL(/owned=show/);
  await page.goto("/deals");
  await expect(page.getByTestId("deal-card")).toHaveCount(11);
  const featured = page.locator(".deal-featured");
  await expect(featured.getByRole("heading")).toHaveText("Featured Game 2");
  await expect(featured.locator(".deal-featured-eyebrow")).toHaveText(
    "Biggest saving vs Steam",
  );
  await expect(featured.locator(".deal-price")).toHaveText("$31.99");
  // The billboard uses the wide hero art (header as its fallback).
  await expect(featured.locator(".game-art")).toHaveAttribute(
    "src",
    new RegExp(`/api/art/${deals[2]?.steamAppId}/(hero|header)$`),
  );
  await expect(featured.locator(".steam-line")).toContainText(
    "Steam $39.99 · save $8.00 (−20%)",
  );
  await expect(page.locator(".deal-grid .deal-featured")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "On sale at Steam" }),
  ).toBeVisible();
  const unmatched = page
    .getByTestId("deal-card")
    .filter({ hasText: "Featured Game 11" });
  await expect(unmatched).toHaveClass("deal-row");
  await expect(
    unmatched.getByText("No Steam match", { exact: true }),
  ).toBeVisible();
  await expect(
    unmatched.getByRole("button", {
      name: "Find Featured Game 11 on Steam",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Under $15", exact: true }).click();
  await expect(page.getByTestId("deal-card")).toHaveCount(1);
  await page.getByRole("button", { name: "50%+ off", exact: true }).click();
  await expect(page.getByTestId("deal-card")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Under $15", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "50%+ off", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Activates on Steam", exact: true })
    .click();
  await expect(page.getByTestId("deal-card")).toHaveCount(1);
  await page.getByLabel("Sort deals", { exact: true }).selectOption("price");
  await page.reload();
  await expect(page.getByTestId("deal-card")).toHaveCount(1);
  await expect(page.getByLabel("Sort deals", { exact: true })).toHaveValue(
    "price",
  );
  await page
    .getByRole("button", { name: "Reset filters", exact: true })
    .click();
  await expect(page.getByTestId("deal-card")).toHaveCount(11);
  await page.locator(".store-picker summary").click();
  await page.getByLabel("GOG store", { exact: true }).check();
  await expect(page.getByTestId("deal-card")).toHaveCount(3);
  await page.getByLabel("Steam store", { exact: true }).check();
  await expect(page.getByTestId("deal-card")).toHaveCount(7);
  await page.getByLabel("Steam store", { exact: true }).uncheck();
  await expect(page.getByTestId("deal-card")).toHaveCount(3);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "All deals", exact: true }).click();
  await page.getByTestId("deal-search-input").fill("Featured Game 1");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const card = page.getByTestId("deal-card").filter({
    has: page.getByRole("heading", { name: "Featured Game 1", exact: true }),
  });
  await card
    .getByRole("button", { name: "Track Featured Game 1", exact: true })
    .click();
  await card.getByRole("button", { name: "+ Wishlist", exact: true }).click();
  await expect(
    card.getByRole("link", { name: "Wishlisted", exact: true }),
  ).toBeVisible();
  // Wishlisting never invents a target; the card asks for one instead.
  await expect(
    card.getByLabel("Target price for Featured Game 1", { exact: true }),
  ).toHaveValue("");
  await page.getByTestId("nav-wishlist").click();
  await expect(
    page.getByRole("heading", { name: "Featured Game 1", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Featured Game 1", exact: true }),
  ).toBeVisible();
});

test.describe("phone Deals presets", () => {
  test.use({ hasTouch: true });

  test("keep a faded edge and let the last chip scroll fully into view", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/deals");
    const scroller = page.getByRole("group", { name: "Quick filters" });
    const last = scroller.getByRole("button", { name: "Activates on Steam" });
    await expect(scroller).toHaveCSS("padding-inline-end", "16px");
    await expect(scroller).toHaveCSS("mask-image", /16px/);
    const chipBounds = await scroller.getByRole("button").evaluateAll((chips) =>
      chips.map((chip) => {
        const { top, height } = chip.getBoundingClientRect();
        return { top, height };
      }),
    );
    expect(chipBounds).toHaveLength(4);
    for (const chip of chipBounds) {
      expect(chip.height).toBeGreaterThanOrEqual(44);
      expect(chip.top).toBe(chipBounds[0]?.top);
    }
    const scrollerBounds = await scroller.boundingBox();
    const start = await last.boundingBox();
    if (!scrollerBounds || !start) throw new Error("Preset chips are missing");
    const rightEdge = scrollerBounds.x + scrollerBounds.width;
    expect(start.x + start.width).toBeGreaterThan(rightEdge);
    await scroller.evaluate(
      (element) => (element.scrollLeft = element.scrollWidth),
    );
    const end = await last.boundingBox();
    if (!end) throw new Error("Steam preset is missing");
    expect(end.x).toBeGreaterThanOrEqual(scrollerBounds.x);
    expect(rightEdge - (end.x + end.width)).toBeCloseTo(16, 0);
    await last.tap();
    await expect(last).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("phone Deals title targets", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("opens FEZ from both edges of its title link", async ({ page }) => {
    const offers = deals.slice(1, 2).map((deal) => ({
      ...deal,
      title: "FEZ",
      storeId: "7",
      steamQuote: { status: "no-price" as const, checkedAt: Date.now() },
    }));
    await mockDealResults(page, offers, {});
    // Only the tap target is under test; stub the game page it opens.
    await page.route(/\/game\/1001(\?.*)?$/, (route) =>
      route.fulfill({ contentType: "text/html", body: "<main>FEZ</main>" }),
    );
    for (const edge of ["left", "right"] as const) {
      await page.goto("/deals");
      const title = page.getByRole("link", { name: "FEZ", exact: true });
      await expect(title).toHaveCSS("display", "inline-flex");
      // Centre it: the phone tab bar is fixed over the bottom of the page.
      await title.evaluate((element) =>
        element.scrollIntoView({ block: "center" }),
      );
      const target = await title.boundingBox();
      if (!target) throw new Error("FEZ title target is missing");
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
      await page.touchscreen.tap(
        target.x + (edge === "left" ? 2 : target.width - 2),
        target.y + target.height / 2,
      );
      await expect(page).toHaveURL(/\/game\/1001$/);
    }
  });
});

for (const [steamPrice, copy] of [
  [35, "1 beat Steam · 1 of 2 compared"],
  [25, "0 beat Steam · 1 of 2 compared"],
] as const) {
  test(`Deals masthead reads "${copy}"`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const offers = deals.slice(1, 3).map((deal, index) => ({
      ...deal,
      title: index === 0 ? "Matched game" : "Store-only edition",
      steamAppId: index === 0 ? 1001 : null,
      storeId: "25",
      cheapestPrice: 29.99,
    }));
    await mockDealResults(page, offers, { 1001: steamPrice });
    await page.goto("/deals");
    const stat = page.locator(".deals-stat-coverage");
    await expect(stat).toHaveText(copy);
    if (steamPrice === 35) await expect(stat.locator("strong")).toHaveText("1");
    const radar = page.getByRole("group", { name: /^Price Radar:/ });
    if (steamPrice === 35) {
      await expect(radar.locator(".price-radar-coverage")).toHaveText(copy);
      await expect(radar).toContainText("1 can’t compare");
      // The contact and the "Biggest saving" link to the same deal.
      await expect(radar.getByRole("link")).toHaveCount(2);
      await expect(radar.locator(".hud-radar-best-value")).toContainText(
        "Matched game",
      );
    } else {
      await expect(radar).toHaveCount(0);
      await expect(page.locator(".page-heading-visual")).toHaveCount(0);
    }
  });
}

test("Deals radar plots verified savings, title matches and ties", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const offers = deals.slice(1, 8).map((deal, index) => ({
    ...deal,
    steamAppId: [1, 4].includes(index) ? null : deal.steamAppId,
    title:
      [
        "Hades",
        "Deluxe Edition",
        "Steam Tie",
        "Pricier Offer",
        "Unknown Edition",
        "Saved Offer",
        "Steam's own offer",
      ][index] ?? deal.title,
    cheapestPrice: index === 2 ? 24.99 : 9.99,
    storeId: index === 6 ? "1" : "7",
    steamMatch:
      index === 1
        ? {
            steamAppId: 424242,
            quote: steamQuote(19.99),
            matchedBy: "title" as const,
          }
        : undefined,
    source: index === 5 ? ("catalog" as const) : ("cheapshark" as const),
  }));
  await mockDealResults(page, offers, {
    1001: 24.99,
    1003: 24.99,
    1004: 8.99,
    1006: 24.99,
    1007: 29.99,
  });
  await page.goto("/deals");

  const radar = page.getByRole("group", {
    name: "Price Radar: 2 deals below Steam, use arrow keys",
  });
  const hades = radar.getByRole("link", {
    name: "Hades: $9.99 at GOG, $15.00 less than Steam",
  });
  const edition = radar.getByRole("link", {
    name: "Deluxe Edition: $9.99 at GOG, $10.00 less than Steam (matched by title)",
  });
  const tie = radar.getByRole("link", {
    name: "Steam Tie: $24.99 at GOG, same price as Steam",
  });
  const coverage = "2 beat Steam · 4 of 7 compared";
  await expect(page.locator(".deals-stat-coverage")).toHaveText(coverage);
  await expect(radar.locator(".price-radar-coverage")).toHaveText(coverage);
  await expect(radar).toContainText(
    "1 same as Steam · 1 cheaper at Steam · 1 Steam sale · 2 can’t compare",
  );
  await expect(
    radar.getByRole("link", { name: /Steam's own offer/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "On sale at Steam" }),
  ).toBeVisible();
  await expect(radar.getByRole("link")).toHaveCount(4);
  await expect(radar.locator(".hud-radar-best-value")).toHaveAttribute(
    "href",
    "#offer-deal-1",
  );
  // Contacts jump to their deal card; the biggest dollar saving is marked.
  await expect(hades).toHaveAttribute("href", "#offer-deal-1");
  await expect(hades).toHaveAttribute("data-best", "true");
  await expect(radar.locator(".hud-radar-best")).toHaveText(
    "Biggest saving$15.00 · Hades",
  );
  await expect(edition).toHaveAttribute("href", "#offer-deal-2");
  await expect(edition).toHaveAttribute("data-match", "title");
  await expect(tie).toHaveAttribute("data-saving", "tie");
  const tabStops = radar.locator('a[tabindex="0"]');
  await expect(tabStops).toHaveCount(1);
  await expect(hades).toHaveAttribute("tabindex", "0");
  await hades.focus();
  await expect(radar.locator(".price-radar-detail")).toHaveText(
    "Hades: $9.99 at GOG, $15.00 less than Steam",
  );
  await page.keyboard.press("ArrowRight");
  await expect(edition).toBeFocused();
  await expect(tabStops).toHaveCount(1);
  await expect(edition).toHaveAttribute("tabindex", "0");
  await page.keyboard.press("ArrowLeft");
  await expect(hades).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("deal-search-input")).toBeFocused();
  await edition.press("Enter");
  // Choosing a contact brings its deal card into view and focuses it.
  await expect(
    page.locator("#offer-deal-2").getByRole("link").first(),
  ).toBeFocused();
  await expect(page.locator("#offer-deal-2")).toBeInViewport();
  // A split window stacks the radar under the heading, at full size.
  await page.setViewportSize({ width: 840, height: 900 });
  await expect(radar).toBeVisible();
  await expect(page.locator(".hud-radar-canvas")).toHaveCSS("width", "216px");
  // Measured in one pass: the earlier jump may still be scrolling.
  const [headingBottom, radarTop] = await page.evaluate(() => [
    document.querySelector(".page-heading-content")?.getBoundingClientRect()
      .bottom ?? 0,
    document.querySelector(".hud-radar")?.getBoundingClientRect().top ?? 0,
  ]);
  expect(radarTop).toBeGreaterThanOrEqual(headingBottom);
  await page.setViewportSize({ width: 600, height: 900 });
  await expect(radar).toBeHidden();
  await expect(page.locator(".deals-stat-coverage")).toHaveText(coverage);
});

/** Where a radar contact sits on screen, from its link's polar data. */
async function contactPoint(page: Page, name: RegExp) {
  const link = page
    .getByRole("group", { name: /^Price Radar:/ })
    .getByRole("link", { name });
  const angle = Number(await link.getAttribute("data-angle"));
  const radius = Number(await link.getAttribute("data-radius"));
  const box = await page.locator(".hud-radar-canvas").boundingBox();
  if (!box) throw new Error("Radar canvas missing");
  const half = box.width / 2;
  return {
    x: box.x + half + Math.cos(angle) * radius * (half - 16),
    y: box.y + half + Math.sin(angle) * radius * (half - 16),
  };
}

const radarOffers = () =>
  deals.slice(1, 3).map((deal, index) => ({
    ...deal,
    title: index === 0 ? "Hades" : "Celeste",
    cheapestPrice: 9.99,
    storeId: "7",
    source: "cheapshark" as const,
  }));

test("Deals radar replays its sweep and ripple on every page load, not on in-app visits", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockDealResults(page, radarOffers(), { 1001: 24.99, 1002: 19.99 });
  const radar = page.locator(".hud-radar");
  const ripple = page.locator(".radar-ping-layer");
  for (const load of ["first visit", "refresh"]) {
    if (load === "first visit") await page.goto("/deals");
    else await page.reload();
    await expect(radar, load).toHaveAttribute("data-sweep", "play");
    await expect(ripple, load).toHaveCount(1);
    // The ripple clears itself once its rings have faded.
    await expect(ripple, load).toHaveCount(0, { timeout: 5_000 });
  }
  // Let the sweep finish, then come back through the navbar: no replay.
  await page.waitForTimeout(2_000);
  await page.getByTestId("nav-home").click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByTestId("nav-deals").click();
  await expect(radar).toHaveAttribute("data-sweep", "done");
  await expect(ripple).toHaveCount(0);
});

test.describe("Deals radar on touch", () => {
  test.use({ viewport: { width: 1024, height: 900 }, hasTouch: true });

  test("the first tap inspects a contact, the second jumps", async ({
    page,
  }) => {
    await mockDealResults(page, radarOffers(), { 1001: 24.99, 1002: 19.99 });
    await page.goto("/deals");
    const readout = page.locator(".hud-radar-readout");
    await expect(readout).toContainText("Biggest saving");
    const hades = await contactPoint(page, /^Hades:/);
    await page.touchscreen.tap(hades.x, hades.y);
    await expect(readout).toContainText("Contact locked");
    await expect(readout.locator(".hud-radar-title")).toHaveText("Hades");
    await expect(readout).toContainText("−$15.00 (60%)");
    await expect(page.locator("#offer-deal-1")).toHaveAttribute(
      "data-radar-active",
      "",
    );
    // Nothing jumped yet: the card's link isn't focused.
    const cardLink = page.locator("#offer-deal-1").getByRole("link").first();
    await expect(cardLink).not.toBeFocused();
    await page.touchscreen.tap(hades.x, hades.y);
    await expect(cardLink).toBeFocused();
  });

  test("View deal jumps from the inspected contact", async ({ page }) => {
    await mockDealResults(page, radarOffers(), { 1001: 24.99, 1002: 19.99 });
    await page.goto("/deals");
    const celeste = await contactPoint(page, /^Celeste:/);
    await page.touchscreen.tap(celeste.x, celeste.y);
    await page.getByRole("button", { name: "View deal ↓" }).tap();
    await expect(
      page.locator("#offer-deal-2").getByRole("link").first(),
    ).toBeFocused();
  });
});

test("Deals radar keeps the lock on the last hovered contact until it's dismissed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockDealResults(page, radarOffers(), { 1001: 24.99, 1002: 19.99 });
  await page.goto("/deals");
  const readout = page.locator(".hud-radar-readout");
  const title = readout.locator(".hud-radar-title");
  const hades = await contactPoint(page, /^Hades:/);
  const celeste = await contactPoint(page, /^Celeste:/);
  await page.mouse.move(hades.x, hades.y);
  await expect(title).toHaveText("Hades");
  // Leaving the radar keeps the lock (and the card outline) where it was.
  await page.mouse.move(40, 600);
  await page.waitForTimeout(300);
  await expect(title).toHaveText("Hades");
  await expect(page.locator("#offer-deal-1")).toHaveAttribute(
    "data-radar-active",
    "",
  );
  await page.mouse.move(celeste.x, celeste.y);
  await expect(title).toHaveText("Celeste");
  // The close button returns to the summary.
  await readout
    .getByRole("button", { name: "Back to the radar summary" })
    .click();
  await expect(readout.locator(".hud-radar-contact")).toHaveCount(0);
  await expect(readout.locator(".hud-radar-summary")).toBeVisible();
  // So does Escape from the keyboard, and a click on empty radar space.
  const radar = page.getByRole("group", { name: /^Price Radar:/ });
  await radar.getByRole("link", { name: /^Hades:/ }).focus();
  await expect(title).toHaveText("Hades");
  await page.keyboard.press("Escape");
  await expect(readout.locator(".hud-radar-contact")).toHaveCount(0);
  await page.mouse.move(hades.x, hades.y);
  await expect(title).toHaveText("Hades");
  const scope = await page.locator(".hud-radar-scope").boundingBox();
  if (!scope) throw new Error("Radar scope missing");
  await page.mouse.click(scope.x + scope.width / 2 + 2, scope.y + 4);
  await expect(readout.locator(".hud-radar-contact")).toHaveCount(0);
});

test("Deals radar sweeps and pings again when the filters are reset", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockDealResults(page, radarOffers(), { 1001: 24.99, 1002: 19.99 });
  await page.goto("/deals");
  const ripple = page.locator(".radar-ping-layer");
  await expect(ripple).toHaveCount(1);
  await expect(ripple).toHaveCount(0, { timeout: 5_000 });
  await page.waitForTimeout(1_000);
  // Another filter change doesn't ping.
  await page.getByRole("button", { name: "Under $15" }).click();
  await expect(page.locator(".hud-radar")).toBeVisible();
  await page.waitForTimeout(1_500);
  await expect(ripple).toHaveCount(0);
  await page.getByRole("button", { name: "Reset filters" }).first().click();
  await expect(page.locator(".hud-radar")).toHaveAttribute(
    "data-sweep",
    "play",
  );
  await expect(ripple).toHaveCount(1);
});

test("Deals radar: a mouse click on a contact jumps straight to its deal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockDealResults(page, radarOffers(), { 1001: 24.99, 1002: 19.99 });
  await page.goto("/deals");
  const hades = await contactPoint(page, /^Hades:/);
  await page.mouse.move(hades.x, hades.y);
  await expect(page.locator(".hud-radar-readout")).toContainText(
    "Contact locked",
  );
  await page.mouse.click(hades.x, hades.y);
  await expect(
    page.locator("#offer-deal-1").getByRole("link").first(),
  ).toBeFocused();
});

for (const width of [768, 1024, 1440]) {
  test(`Deals aligns ledger prices and actions at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const longTitle = "One Punch Man: A Hero Nobody Knows Deluxe Edition";
    const offers = Array.from({ length: 24 }, (_, index) => ({
      id: `comparison-${index}`,
      title: index === 1 ? longTitle : `Comparison fixture ${index}`,
      steamAppId: 2000 + index,
      storeId: index === 0 ? "1" : "25",
      cheapestPrice: index === 23 ? 0 : 25 + index / 100,
      normalPrice: 50,
      savingsPercent: 50,
      thumb: "",
      url: `https://example.com/comparison-${index}`,
      steamRedeemable: true,
      source: "cheapshark" as const,
    }));
    await mockDealResults(
      page,
      offers,
      Object.fromEntries(offers.map(({ steamAppId }) => [steamAppId, 50])),
    );
    await page.goto("/deals");
    await expect(page.locator(".page-stat span:visible")).toHaveText(
      "23 beat Steam · 23 of 24 compared",
    );
    const cards = page.getByTestId("deal-card");
    await expect(cards).toHaveCount(24);
    await expect(page.locator(".deal-grid > .deal-card")).toHaveCount(3);
    if (width === 768) {
      const title = page.locator(".deal-grid").getByRole("heading", {
        name: longTitle,
        exact: true,
      });
      await expect(title).toHaveCSS("-webkit-line-clamp", "3");
      expect(
        await title.evaluate(
          (element) => element.scrollHeight <= element.clientHeight + 1,
        ),
      ).toBe(true);
    }
    await expect(cards.first().getByRole("heading")).toHaveText(
      "Comparison fixture 23",
    );
    await expect(cards.first().locator(".deal-price")).toHaveText("Free");
    await expect(cards.last().getByRole("heading")).toHaveText(
      "Comparison fixture 0",
    );
    await expect(page.locator(".deal-price-meta s")).toHaveCount(0);
    const rows = page.locator(".deal-row");
    await expect(rows).toHaveCount(20);
    const bounds = await rows.evaluateAll((elements) =>
      elements.map((element) => ({
        height: element.getBoundingClientRect().height,
        offer: element.querySelector(".deal-row-price")?.getBoundingClientRect()
          .right,
        steam: element
          .querySelector(".deal-steam-quote")
          ?.getBoundingClientRect().right,
        saving: element
          .querySelector(".deal-steam-result")
          ?.getBoundingClientRect().right,
        actions: element.querySelector(".deal-actions")?.getBoundingClientRect()
          .left,
        buy: element.querySelector(".deal-buy")?.getBoundingClientRect().width,
      })),
    );
    for (const { height, offer, steam, saving, actions, buy } of bounds) {
      expect(height).toBeLessThanOrEqual(72);
      expect([offer, steam, saving, actions]).toEqual([
        bounds[0]?.offer,
        bounds[0]?.steam,
        bounds[0]?.saving,
        bounds[0]?.actions,
      ]);
      expect(buy).toBe(104);
    }
    if (width === 1440)
      expect(
        (await page.locator(".deal-results").boundingBox())?.height,
      ).toBeLessThanOrEqual(2400);
  });
}

for (const width of [768, 840, 1024, 1280, 1440]) {
  test.describe(`uncompared Deals at ${width}px`, () => {
    const hasTouch = width === 768 || width === 1280;
    test.use({ viewport: { width, height: 900 }, hasTouch });

    for (const coverage of ["stores", "saved"] as const) {
      test(`keeps ${coverage} store names readable with room for Find or Track`, async ({
        page,
      }) => {
        const saved = coverage === "saved";
        const stores = ["3", "25", "23", "15"];
        const storeLabels = [
          "Green Man Gaming",
          "Epic Games Store",
          "GameBillet",
          "Fanatical",
        ];
        // The review's default mix puts four of the 12 compared offers above the ledger.
        const offers = Array.from({ length: 24 }, (_, index) => ({
          id: `ledger-${index}`,
          title:
            index === 13 ? "MAFIA HOTEL" : `Deluxe Edition fixture ${index}`,
          steamAppId: index < 18 ? 3000 + index : null,
          storeId: stores[index % stores.length] ?? "3",
          storeName: storeLabels[index % stores.length],
          source: saved ? ("catalog" as const) : ("cheapshark" as const),
          cheapestPrice: index === 13 ? 0 : 5,
          normalPrice: 20,
          savingsPercent: 75,
          steamRedeemable: false,
          url: `https://example.com/ledger-${index}`,
          thumb: "",
          steamQuote:
            !saved && index < 12
              ? steamQuote(20)
              : !saved && index < 18
                ? { status: "no-price" as const, checkedAt: Date.now() }
                : undefined,
        }));
        await mockDealResults(page, offers, {}, !saved);
        await page.goto("/deals");
        const ledger = page.locator(".deal-ledger-rows");
        const divider = ledger.getByRole("heading", {
          name: "No Steam comparison · 12 offers",
        });
        if (!saved) {
          await expect(divider).toBeVisible();
          await expect(
            ledger.locator(".deal-row:not([data-uncompared])"),
          ).toHaveCount(8);
          const free = page.locator("#offer-ledger-13");
          await expect(free.locator(".deal-price")).toHaveText("Free");
          await expect(free.locator(".deal-buy-full").first()).toHaveText(
            "Get at Epic Games Store",
          );
        }
        const rows = ledger.locator(".deal-row[data-uncompared]");
        await expect(rows).toHaveCount(saved ? 24 : 12);
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        const bounds = await rows.evaluateAll((elements) =>
          elements.map((row) => {
            const buy = row.querySelector(".deal-buy");
            const label = buy?.querySelector(".deal-buy-full");
            const arrow = buy?.lastElementChild;
            const next = row.querySelector(".deal-find, .track-toggle-button");
            if (!buy || !label || !arrow || !next)
              throw new Error("Uncompared row actions are missing");
            const buyBox = buy.getBoundingClientRect();
            const nextBox = next.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(label);
            const labelBox = range.getBoundingClientRect();
            const arrowBox = arrow.getBoundingClientRect();
            return {
              // Distinct line tops: one line may span several inline boxes.
              lines: new Set(
                [...range.getClientRects()]
                  .filter((rect) => rect.width > 0)
                  .map((rect) => Math.round(rect.top)),
              ).size,
              labelFits:
                label.scrollWidth <= label.clientWidth &&
                labelBox.right <= label.getBoundingClientRect().right + 1,
              text: label.textContent.trim(),
              arrowFits: arrowBox.right <= buyBox.right,
              gap: nextBox.left - buyBox.right,
              smallestTarget: Math.min(
                buyBox.width,
                buyBox.height,
                nextBox.width,
                nextBox.height,
              ),
            };
          }),
        );
        for (const row of bounds) {
          expect(row.lines).toBe(1);
          expect(row.labelFits).toBe(true);
          expect(row.arrowFits).toBe(true);
          expect(row.gap).toBeGreaterThanOrEqual(8);
          expect(row.text).not.toContain("…");
          if (hasTouch) expect(row.smallestTarget).toBeGreaterThanOrEqual(44);
        }
        for (const store of storeLabels)
          expect(bounds.some(({ text }) => text.endsWith(store))).toBe(true);
        if (width === 1440 && !saved) {
          const ledgerBox = await ledger.boundingBox();
          const dividerBox = await divider.boundingBox();
          if (!ledgerBox || !dividerBox)
            throw new Error("Deals ledger is missing");
          const tierHeight = ledgerBox.y + ledgerBox.height - dividerBox.y;
          expect(tierHeight / ledgerBox.height).toBeLessThanOrEqual(0.4);
        }
      });
    }
  });
}

test("Deals shows stale editions without savings and buys the cheaper Steam package", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const now = Date.now();
  await page.clock.setFixedTime(now);
  const offers = deals.slice(1, 3).map((deal, index) => ({
    ...deal,
    steamAppId: null,
    title: index === 0 ? "Stale Deluxe Edition" : "Current Deluxe Edition",
    storeId: "7",
    cheapestPrice: index === 0 ? 4.99 : 35,
    steamMatch: {
      steamAppId: 424242 + index,
      packageId: 5100 + index,
      quote: steamQuote(
        index === 0 ? 99.99 : 25,
        index === 0 ? now - 3 * 60 * 60_000 : now,
      ),
      matchedBy: "edition-package" as const,
      baseTitle: index === 0 ? "Stale Game" : "Current Game",
    },
  }));
  await mockDealResults(page, offers, {});
  await page.goto("/deals");

  const cards = page.getByTestId("deal-card");
  const stale = cards.filter({ hasText: "Stale Deluxe Edition" });
  await expect(stale.locator(".deal-steam-quote")).toContainText(
    "Steam edition $99.99 · checked 3 h ago",
    { useInnerText: true },
  );
  await expect(stale.locator(".deal-saving, .deal-ribbon")).toHaveCount(0);
  await expect(
    stale.getByRole("link", {
      name: "Buy Stale Deluxe Edition at GOG (opens store)",
    }),
  ).toHaveAttribute("href", offers[0]?.url ?? "");
  await expect(page.locator(".price-radar-link")).toHaveCount(0);
  const current = cards.filter({ hasText: "Current Deluxe Edition" });
  await expect(
    current.getByText("Steam is cheaper", { exact: true }),
  ).toBeVisible();
  await expect(
    current.getByRole("link", {
      name: "Buy Current Deluxe Edition at Steam (opens store)",
    }),
  ).toHaveAttribute("href", "https://store.steampowered.com/sub/5101/");
  await expect(
    current.getByRole("link", { name: /^\$35\.00 at GOG/ }),
  ).toHaveAttribute("href", offers[1]?.url ?? "");
  const wishlistAction = current.getByRole("button", {
    name: "Wishlist base game Current Game",
    exact: true,
  });
  await expect(wishlistAction).toHaveText("+ Wishlist base game");
  await wishlistAction.click();
  const target = current.getByLabel("Target price for Current Game", {
    exact: true,
  });
  await expect(target).toBeVisible();
  await page.getByTestId("nav-wishlist").click();
  await expect(
    page.getByRole("link", { name: "Current Game", exact: true }),
  ).toHaveAttribute("href", "/game/424243");
  await expect(
    page.getByText("Current Deluxe Edition", { exact: true }),
  ).toHaveCount(0);
});

for (const width of [840, 1024, 1440]) {
  test(`Deals keeps inset billboard art clear of its actions at ${width}px in light mode`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => localStorage.setItem("theme-mode", "light"));
    await page.route("**/api/art/424242/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="460" height="215"/>',
      }),
    );
    const offers = deals.slice(2, 3).map((deal) => ({
      ...deal,
      storeId: "7",
      steamAppId: null,
      thumb: "/api/art/424242/header",
      steamMatch: {
        steamAppId: 424242,
        quote: steamQuote(99.99),
        matchedBy: "title" as const,
      },
    }));
    await mockDealResults(page, offers, {});
    await page.goto("/deals");
    const bill = page.locator(".deal-featured");
    const art = bill.locator(".game-art");
    const wishlist = bill.getByRole("button", {
      name: "+ Wishlist",
      exact: true,
    });
    await expect(page.locator("html")).toHaveClass(/\blight\b/);
    await expect(art).toHaveCSS("background-image", "none");
    await expect(wishlist).toHaveCSS("color", "rgb(242, 244, 235)");
    await expect(wishlist).toHaveCSS("background-color", "rgb(32, 36, 28)");
    if (width === 840) {
      await expect(art).toHaveCSS("opacity", "0.3");
      // The radar stacks under the heading in a split window.
      await expect(page.locator(".price-radar")).toBeVisible();
    } else {
      const artBounds = await art.boundingBox();
      const actionsBounds = await bill.locator(".deal-actions").boundingBox();
      if (!artBounds || !actionsBounds)
        throw new Error("Billboard layout missing");
      expect(artBounds.width).toBeLessThanOrEqual(200);
      expect(
        artBounds.x - actionsBounds.x - actionsBounds.width,
      ).toBeGreaterThanOrEqual(23);
      const plot = await page.locator(".price-radar-plot").boundingBox();
      expect(plot?.width).toBeGreaterThanOrEqual(200);
      await expect(page.locator(".price-radar-sector")).toHaveCSS(
        "font-size",
        "12px",
      );
      await expect(page.locator(".price-radar-legend")).toHaveCSS(
        "font-size",
        "12px",
      );
    }
  });
}

test("Deals expires direct Steam quotes while the page stays open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  await mockDealResults(page, deals.slice(2, 3), { 1002: 39.99 });
  await page.goto("/deals");
  const offer = page.getByTestId("deal-card");
  await expect(offer.locator(".deal-saving")).toContainText("save $8.00");
  await page.clock.fastForward(5 * 60_000 + 30_000);
  // After five minutes the whole offer is stale, so it carries its check time.
  await expect(offer.locator(".steam-line")).toContainText(/checked/i);
  await expect(offer.locator(".deal-saving, .deal-ribbon")).toHaveCount(0);
  await expect(page.locator(".price-radar")).toHaveCount(0);
});

test("Deals ranks the first 60 offers before picking a display batch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const offers = Array.from({ length: 61 }, (_, index) => ({
    id: `pool-${index}`,
    steamAppId:
      (index >= 55 && index < 58) || index === 60 ? 2000 + index : null,
    title: `Pool offer ${index}`,
    cheapestPrice: 10 + index / 100,
    normalPrice: 40,
    savingsPercent: 75,
    storeId: "25",
    steamRedeemable: false,
    url: "https://example.com/offer",
    thumb: "",
  }));
  await mockDealResults(page, offers, {
    2055: 30,
    2056: 50,
    2057: 40,
    2060: 42,
  });
  await page.goto("/deals");

  const cards = page.getByTestId("deal-card");
  await expect(page.locator(".deal-featured h2")).toHaveText("Pool offer 56");
  await expect(page.locator(".deal-grid .deal-title")).toHaveText([
    "Pool offer 57",
    "Pool offer 55",
  ]);
  await expect(cards).toHaveCount(24);
  const loadMore = page.getByRole("button", { name: "Load more deals" });
  await loadMore.click();
  await expect(cards).toHaveCount(48);
  await loadMore.click();
  await expect(cards).toHaveCount(61);
  await expect(loadMore).toHaveCount(0);
  await expect(page.locator(".deal-row .deal-title").first()).toHaveText(
    "Pool offer 60",
  );
  await expect(page.locator(".deal-uncompared-divider")).toHaveText(
    "No Steam comparison · 57 offers",
  );
});

test("Deals rejects cached savings when either upstream check is five minutes old", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const now = Date.now();
  await page.clock.setFixedTime(now);
  const offers = deals.slice(2, 4).map((deal, index) => ({
    ...deal,
    cheapestPrice: 4.99,
    checkedAt: index === 0 ? now : now - 5 * 60_000,
    steamQuote: steamQuote(99.99, index === 0 ? now - 9 * 60_000 : now),
  }));
  await mockDealResults(page, offers, {});
  await page.goto("/deals");
  await expect(page.getByTestId("deal-card")).toHaveCount(2);
  await expect(page.locator(".prices-checked")).toHaveText(
    "Prices checked 9 min ago · USD",
  );
  await expect(page.locator(".deal-steam-age")).toHaveText([
    /checked 9 min ago/,
    /checked 5 min ago/,
  ]);
  await expect(
    page.locator(".deal-featured, .deal-saving, .deal-ribbon, .price-radar"),
  ).toHaveCount(0);
  await expect(page.locator(".deals-stat-coverage")).toHaveText(
    "0 beat Steam · 0 of 2 compared",
  );
});

test("Deals reports Steam statuses and retries only the unavailable quote", async ({
  page,
}) => {
  const now = Date.now();
  const offers = deals.slice(2, 5).map((deal, index) => ({
    ...deal,
    storeId: "7",
    steamAppId: index === 2 ? null : deal.steamAppId,
    steamQuote:
      index === 0
        ? ({ status: "unavailable", checkedAt: now } as const)
        : index === 1
          ? ({ status: "no-price", checkedAt: now } as const)
          : undefined,
  }));
  const checks: number[][] = [];
  await mockDealResults(page, offers, (ids) => {
    checks.push(ids);
    return Promise.resolve({ 1002: 39.99 });
  });
  await page.goto("/deals");
  const rows = page.locator(".deal-row");
  const headings = offers.map(({ title }) => title);
  await expect(rows.getByRole("heading")).toHaveText(headings);
  await expect(rows.nth(1).locator(".deal-status-full")).toHaveText(
    "Not sold on Steam",
  );
  await expect(rows.nth(2).locator(".deal-status-full")).toHaveText(
    "No Steam match",
    { useInnerText: true },
  );
  await expect(rows.first().locator(".steam-line")).toContainText(
    "Steam price unavailable · Retry",
  );
  await expect(
    rows
      .first()
      .getByRole("link", { name: "Buy Featured Game 2 at GOG (opens store)" }),
  ).toBeVisible();
  await expect(
    rows
      .first()
      .getByRole("button", { name: "Track Featured Game 2", exact: true }),
  ).toBeVisible();
  await expect(
    rows.last().getByRole("button", {
      name: "Find Featured Game 4 on Steam",
      exact: true,
    }),
  ).toBeVisible();
  expect(checks).toEqual([]);
  await rows
    .first()
    .getByRole("button", { name: /^Retry the Steam check for / })
    .click();
  await expect(rows.first().locator(".deal-saving")).toHaveText("save $8.00");
  await expect(rows.getByRole("heading")).toHaveText(headings);
  expect(checks).toEqual([[1002]]);
});

test("Deals recovers a pending edition by title and holds its row after interaction", async ({
  page,
}) => {
  let release: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requests: string[] = [];
  const offers = deals.slice(2, 5).map((deal, index) => ({
    ...deal,
    steamAppId: index === 0 ? deal.steamAppId : null,
    storeId: "7",
    steamQuote: index === 0 ? steamQuote(39.99) : undefined,
    steamLookupStatus: index === 1 ? ("pending" as const) : undefined,
  }));
  await mockDealResults(page, offers, {}, true, {
    edition: async (title) => {
      requests.push(title);
      await ready;
      return {
        steamLookupStatus: "matched",
        steamMatch: {
          matchedBy: "edition-package",
          steamAppId: 424243,
          packageId: 1001,
          baseTitle: "Example",
          quote: steamQuote(99.99),
        },
      };
    },
  });
  await page.goto("/deals");
  const rows = page.locator(".deal-row");
  const recovering = rows.filter({ hasText: "Featured Game 3" });
  try {
    await expect(recovering.locator(".deal-steam-quote")).toHaveText(
      /Checking Steam…$/,
    );
    await expect(
      recovering.getByRole("link", {
        name: "Buy Featured Game 3 at GOG (opens store)",
      }),
    ).toHaveAttribute("href", offers[1]?.url ?? "");
    await expect(rows.locator(".deal-title")).toHaveText([
      "Featured Game 3",
      "Featured Game 4",
    ]);
    await page.getByTestId("deal-search-input").click();
  } finally {
    release();
  }
  await expect(recovering.locator(".deal-steam-amount")).toContainText(
    "$99.99",
  );
  await expect(recovering).toHaveAttribute("data-deal-key", "pkg-1001");
  await expect(
    recovering.getByRole("button", {
      name: "Track Featured Game 3",
      exact: true,
    }),
  ).toBeVisible();
  await expect(rows.locator(".deal-title")).toHaveText([
    "Featured Game 3",
    "Featured Game 4",
  ]);
  await expect(page.locator(".deal-featured .deal-title")).toHaveText(
    "Featured Game 2",
  );
  expect(requests).toEqual(["featured game 3"]);
});

test("Deals gives up a pending edition with backoff and retries that title", async ({
  page,
}) => {
  await page.clock.install();
  let recover = false;
  const requests: string[] = [];
  const offers = deals.slice(2, 4).map((deal, index) => ({
    ...deal,
    steamAppId: index === 0 ? deal.steamAppId : null,
    storeId: "7",
    steamQuote: index === 0 ? steamQuote(39.99) : undefined,
    steamLookupStatus: index === 1 ? ("pending" as const) : undefined,
  }));
  await mockDealResults(page, offers, {}, true, {
    edition: (title) => {
      requests.push(title);
      return Promise.resolve(
        recover
          ? {
              steamLookupStatus: "matched",
              steamMatch: {
                matchedBy: "title",
                steamAppId: 424243,
                quote: steamQuote(49.99),
              },
            }
          : { steamLookupStatus: "pending" },
      );
    },
  });
  await page.goto("/deals");
  const row = page.locator(".deal-row");
  await expect(row).toContainText("Checking Steam…");
  await expect.poll(() => requests.length).toBe(1);
  await page.clock.fastForward(1500);
  await expect.poll(() => requests.length).toBe(2);
  await page.clock.fastForward(4000);
  await expect(row).toContainText("Still checking Steam · Retry");
  expect(requests).toHaveLength(3);
  await expect(
    row.getByRole("link", { name: "Buy Featured Game 3 at GOG (opens store)" }),
  ).toBeVisible();
  await expect(row.getByText("No Steam match", { exact: true })).toHaveCount(0);
  recover = true;
  await row
    .getByRole("button", { name: /^Retry the Steam check for / })
    .click();
  await expect(row.locator(".deal-saving")).toHaveText("save $17.00");
  expect(requests).toEqual(Array.from({ length: 4 }, () => "featured game 3"));
});

for (const interacted of [false, true]) {
  test(`Deals handles late ledger savings ${interacted ? "after interaction" : "before interaction"}`, async ({
    page,
  }) => {
    let release: () => void = () => undefined;
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    const offers = deals.slice(2, 6).map((deal, index) => ({
      ...deal,
      steamAppId: index === 2 ? null : deal.steamAppId,
      steamQuote:
        index === 0
          ? steamQuote(39.99)
          : index === 1
            ? ({ status: "no-price", checkedAt: Date.now() } as const)
            : undefined,
      storeId: "7",
    }));
    const checks: number[][] = [];
    await mockDealResults(page, offers, async (ids) => {
      checks.push(ids);
      await ready;
      return { 1005: 60 };
    });
    await page.goto("/deals");
    const rows = page.locator(".deal-row");
    const headings = rows.locator(".deal-title");
    const featured = page.locator(".deal-featured");
    const original = ["Featured Game 3", "Featured Game 5", "Featured Game 4"];
    try {
      await expect(featured.locator(".deal-title")).toHaveText(
        "Featured Game 2",
      );
      await expect(headings).toHaveText(original);
      await expect(rows.nth(1).locator(".deal-steam-quote")).toHaveText(
        /Checking Steam…$/,
      );
      if (interacted) await page.getByTestId("deal-search-input").click();
    } finally {
      release();
    }
    await expect(rows.locator(".deal-saving")).toHaveText("save $25.01");
    await expect(featured.locator(".deal-title")).toHaveText("Featured Game 2");
    await expect(headings).toHaveText(
      interacted
        ? original
        : ["Featured Game 5", "Featured Game 3", "Featured Game 4"],
    );
    await expect(rows.last().locator(".deal-status-full")).toHaveText(
      "No Steam match",
      { useInnerText: true },
    );
    expect(checks).toEqual([[1005]]);
  });
}

test("Deals keeps the phone billboard title full width and names unknown stores", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const offers = deals.slice(2, 5).map((deal, index) => ({
    ...deal,
    title:
      [
        "SYNDUALITY: Echo of Ada Deluxe Edition",
        "Listed retailer",
        "Domain retailer",
      ][index] ?? deal.title,
    storeId: "90",
    storeName: index === 1 ? "Listed Store" : undefined,
    steamAppId: index === 2 ? null : deal.steamAppId,
    url: "https://www.example.com/offer",
  }));
  await mockDealResults(page, offers, {
    1002: 69.99,
    1003: { status: "no-price", checkedAt: Date.now() },
  });
  await page.goto("/deals");
  const billboard = page.locator(".deal-featured");
  await expect(billboard.getByText("Biggest saving vs Steam")).toBeVisible();
  const title = billboard.locator(".deal-title");
  await expect(title).toHaveCSS("overflow-wrap", "normal");
  await expect(title).toHaveCSS("-webkit-line-clamp", "3");
  expect(
    await title.evaluate((element) => element.clientWidth),
  ).toBeGreaterThanOrEqual(300);
  await expect(
    page.getByRole("link", {
      name: "Buy Listed retailer at Listed Store (opens store)",
    }),
  ).toBeVisible();
  const track = page.getByRole("button", {
    name: "Track Listed retailer",
    exact: true,
  });
  await expect(track).toHaveCSS("width", "44px");
  await expect(track).toHaveCSS("height", "44px");
  await expect(track.locator("svg")).toBeVisible();
  await expect(
    page.getByRole("link", {
      name: "Buy Domain retailer at example.com (opens store)",
    }),
  ).toBeVisible();
});

for (const width of [390, 840, 1024]) {
  test(`deals contain missing-art thumbnails at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/art/1002/**", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"/>',
      }),
    );
    const editionTitles = [
      "Dead Space Digital Deluxe Edition",
      "LEGO Star Wars: The Skywalker Saga Galactic Edition",
    ];
    const offers = deals.slice(1, 3).map((deal, index) => ({
      ...deal,
      title: editionTitles[index] ?? deal.title,
      steamAppId: index === 0 ? null : deal.steamAppId,
      storeId: "25",
      cheapestPrice: 6.99,
      thumb: "",
    }));
    await mockDealResults(page, offers, {});
    await page.goto("/deals");
    const rows = page.locator(".deal-row");
    await expect(rows.getByRole("heading")).toHaveText([
      editionTitles[1] ?? "",
      editionTitles[0] ?? "",
    ]);
    // No Steam app and no store art: the store's initials, not a glyph.
    const tile = rows
      .filter({
        has: page.getByRole("heading", {
          name: editionTitles[0],
          exact: true,
        }),
      })
      .locator(".deal-store-tile");
    await expect(tile).toHaveText("EGS");
    await expect(tile).toHaveCSS("width", "64px");
    for (const title of editionTitles.slice(1)) {
      const row = rows.filter({
        has: page.getByRole("heading", { name: title, exact: true }),
      });
      const art = row.getByRole("img", { name: title, exact: true });
      await expect(art).toHaveClass(/\bartwork-placeholder\b/);
      await expect(art.locator("span")).toHaveCSS("display", "none");
      await expect(art).toHaveCSS("padding", "0px");
      await expect(art).toHaveCSS("background-size", "22px 22px, auto");
      await expect(art).toHaveCSS("width", "64px");
      await expect(art).toHaveCSS("height", "30px");
      expect(
        await art.evaluate(
          (tile) =>
            tile.scrollHeight <= tile.clientHeight &&
            tile.scrollWidth <= tile.clientWidth,
        ),
      ).toBe(true);
    }
  });
}

test("deal controls change color instantly and the Library masthead drifts in 250ms", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/deals");
  const nav = page.getByTestId("nav-deals");
  await expect(nav).toHaveCSS("transition-duration", "0s");
  await expect(
    page.getByRole("button", { name: "Under $15", exact: true }),
  ).toHaveCSS("transition-duration", "0s");
  await expect(page.getByTestId("deal-card").first()).toBeVisible();
  await page.locator(".store-picker summary").click();
  await expect(
    page.getByRole("button", { name: "All stores", exact: true }),
  ).toHaveCSS("transition-duration", "0s");
  await page.goto("/library");
  await expect(page.locator(".cover-mosaic-hero")).toHaveCSS(
    "transition-property",
    "transform",
  );
  await expect(page.locator(".cover-mosaic-hero")).toHaveCSS(
    "transition-duration",
    "0.25s",
  );
});

for (const width of [768, 840, 1024, 1440]) {
  test(`a singleton matched deal stays compact at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const offers = deals.slice(1, 3).map((deal, index) => ({
      ...deal,
      title: index === 0 ? "SULFUR" : "Featured saving",
      cheapestPrice: index === 0 ? 28.78 : 25.54,
      normalPrice: 49.98,
      storeId: "3",
    }));
    await mockDealResults(page, offers, { 1001: 28.78, 1002: 31.49 });
    await page.goto("/deals");
    const card = page.locator(".deal-grid > .deal-card:only-child");
    await expect(card.getByRole("heading")).toHaveText("SULFUR");
    await expect(card.getByText("Same price", { exact: true })).toBeVisible();
    await expect(
      card.getByRole("button", { name: "Track SULFUR", exact: true }),
    ).toBeHidden();
    await expect(
      card.getByRole("button", { name: "+ Wishlist", exact: true }),
    ).toBeVisible();
    const bounds = await card.boundingBox();
    expect(bounds?.width).toBe(
      (await page.locator(".deal-grid").boundingBox())?.width,
    );
    expect(bounds?.height).toBeLessThanOrEqual(220);
  });
}

test("a featured deal without real artwork keeps its price and Steam saving", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.route("**/api/art/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"/>',
    }),
  );
  const offers = deals.slice(2, 3).map((deal) => ({ ...deal, thumb: "" }));
  await mockDealResults(page, offers, { 1002: 39.99 });
  await page.goto("/deals");
  const featured = page.locator(".deal-featured");
  await expect(featured).toHaveClass(/\bno-art\b/);
  await expect(featured.locator(".deal-art")).toBeHidden();
  await expect(featured.getByRole("heading")).toHaveText("Featured Game 2");
  await expect(featured.locator(".deal-price")).toHaveText("$31.99");
  await expect(featured.locator(".steam-line")).toContainText(
    "Steam $39.99 · save $8.00 (−20%)",
  );
  const bounds = await featured.boundingBox();
  expect(bounds?.height).toBeGreaterThanOrEqual(180);
  expect(bounds?.height).toBeLessThanOrEqual(220);
});

for (const scenario of ["epic", "steam", "cached-zero", "unknown"] as const) {
  test(`free deal follow-up preserves ${scenario} availability`, async ({
    page,
  }, testInfo) => {
    const cached = scenario === "cached-zero";
    const storeId =
      scenario === "steam" ? "1" : scenario === "unknown" ? "" : "25";
    const url =
      scenario === "steam"
        ? "https://store.steampowered.com/app/1001"
        : "https://store.epicgames.com/en-US/p/free-fixture";
    const offers = deals.slice(1, 2).map((deal) => ({
      ...deal,
      title: "Free fixture",
      cheapestPrice: 0,
      normalPrice: 3.99,
      savingsPercent: 100,
      storeId,
      url,
      source: cached
        ? ("catalog" as const)
        : scenario === "steam"
          ? ("steam" as const)
          : ("cheapshark" as const),
    }));
    await mockDealResults(page, offers, {}, !cached);
    await page.goto("/deals");
    const card = page.getByTestId("deal-card");
    await expect(card.locator(".deal-price")).toHaveText("Free");
    await card
      .getByRole("button", { name: "Track Free fixture", exact: true })
      .click();
    await card.getByRole("button", { name: "+ Wishlist", exact: true }).click();
    const followUp = card.locator(".track-actions");
    await expect(
      followUp.getByRole("link", { name: "Wishlisted", exact: true }),
    ).toBeVisible();
    const availability = followUp.getByRole("link", {
      name:
        cached || scenario === "unknown"
          ? "Check availability"
          : `Get it free at ${scenario === "steam" ? "Steam" : "Epic Games Store"}`,
    });
    await expect(availability).toBeVisible();
    await expect(availability).toHaveAttribute("href", url);
    if (cached || scenario === "unknown") {
      await expect(
        followUp.getByRole("link", { name: /Get it free/ }),
      ).toHaveCount(0);
    } else {
      await expect(
        followUp.getByText("Free right now; nothing to wait for"),
      ).toBeVisible();
    }
    await expect(page.getByLabel(/Target price for/)).toHaveCount(0);
    await expect(page.getByText("$0.00", { exact: false })).toHaveCount(0);
    await testInfo.attach(`free-follow-up-${scenario}`, {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
  });
}

test("guest library launches, filters, exports valid JSON, and imports backups", async ({
  page,
}) => {
  await page.goto("/library");
  await expect(page.getByText("Showing sample games.")).toBeVisible();
  await expect(page.getByTestId("library-card")).toHaveCount(3);
  await expect(
    page.getByRole("link", { name: "Launch Cyberpunk 2077 in Steam" }),
  ).toHaveAttribute("href", "steam://rungameid/1091500");
  // Card launch buttons are secondary (outlined), not the filled accent.
  await expect(
    page.getByRole("link", { name: "Launch Cyberpunk 2077 in Steam" }),
  ).toHaveClass(/(^|\s)secondary(\s|$)/);
  await page
    .getByRole("group", { name: "Filter by status" })
    .getByRole("button", { name: /Completed/ })
    .click();
  await expect(page).toHaveURL(/status=completed/);
  await expect(page.getByTestId("library-card")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "Baldur's Gate 3", exact: true }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-json-btn").click();
  const download = await downloadPromise;
  const file = await download.path();
  if (!file) throw new Error("Backup was not downloaded");
  const payload = BacklogExportSchema.parse(
    JSON.parse(await readFile(file, "utf8")),
  );
  expect(payload.items.filter((item) => item.isOwned)).toHaveLength(3);
  expect(payload.items.some((item) => item.title === "Cyberpunk 2077")).toBe(
    true,
  );
  payload.items.push({
    steamAppId: 730,
    title: "Counter-Strike 2",
    isOwned: true,
    amountPaid: 0,
    purchaseStore: "steam",
  });
  await page.getByLabel("Import JSON", { exact: true }).setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(payload)),
  });
  await expect(page.locator(".backup-panel").getByRole("status")).toHaveText(
    "Backup restored.",
  );
  await page
    .getByRole("group", { name: "Filter by status" })
    .getByRole("button", { name: /All/ })
    .click();
  await expect(page.getByTestId("library-card")).toHaveCount(4);
  await page.reload();
  await expect(page.getByTestId("library-card")).toHaveCount(4);
  await expect(
    page
      .getByTestId("library-card")
      .filter({ hasText: "Counter-Strike 2" })
      .getByText("Steam · not confirmed · Got it free at Steam", {
        exact: true,
      }),
  ).toBeVisible();
  // Table view is remembered and sortable.
  await page.getByRole("button", { name: "Table", exact: true }).click();
  await expect(page.locator(".ledger-table")).toBeVisible();
  await expect(page.locator(".card-grid")).toBeHidden();
  await page.getByRole("button", { name: /^Paid/ }).click();
  await expect(
    page.locator(".ledger-table tbody tr").first().getByRole("rowheader"),
  ).toContainText("Baldur's Gate 3");
  await page.reload();
  await expect(page.locator(".ledger-table")).toBeVisible();
});

test("updates merge your games, filter by game, and keep tabs keyboard friendly", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-29T12:00:00Z"));
  await page.goto("/updates");
  const feed = page.getByRole("tabpanel");
  // All my games: official posts from every collection game, each labelled.
  await expect(
    feed.getByRole("heading", { name: "Cyberpunk 2077 Patch 1", exact: true }),
  ).toBeVisible();
  await expect(
    feed.getByRole("heading", { name: "Elden Ring Patch 1", exact: true }),
  ).toBeVisible();
  await expect(feed.locator(".news-game").first()).toBeVisible();
  await expect(feed.locator('[data-category="patch_note"]')).toHaveCount(0);
  await expect(feed.locator(".news-topics").first().locator("li")).toHaveText([
    "Performance",
    "Bug fixes",
  ]);
  await expect(feed.locator(".news-lead").first()).toHaveText(
    "Performance improvements and bug fixes.",
  );
  const gameCount = await page.locator(".updates-filter .pill-count").count();
  await expect(page.locator(".updates-count-help")).toHaveText(
    "Patch notes in the last 30 days",
  );
  await expect(page.locator(".page-stat")).toHaveText(
    `${gameCount * 3} patches in the last 30 days`,
  );
  await expect(
    page.getByTestId("tab-patches").locator(".tab-count"),
  ).toHaveText(String(gameCount * 3));
  await expect(page.locator(".updates-count-period")).toHaveText(
    Array.from({ length: gameCount }, () => "in 30 days"),
  );
  await expect(feed.locator(".news-patch-summary")).toHaveCount(0);
  await page.getByTestId("tab-events").click();
  await expect(page.getByTestId("tab-events")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.locator(".updates-count-help")).toHaveText(
    "Events in the last 30 days",
  );
  await expect(page.locator(".page-stat")).toHaveText(
    `${gameCount} events in the last 30 days`,
  );
  await expect(page.getByTestId("tab-events").locator(".tab-count")).toHaveText(
    String(gameCount),
  );
  await expect(
    page.locator('.updates-filter [id^="updates-count-"]'),
  ).toHaveText(
    Array.from({ length: gameCount }, () => "1 event in the last 30 days"),
  );
  await expect(
    feed.getByRole("heading", { name: "Night City Festival" }).first(),
  ).toBeVisible();
  await expect(feed.locator('[data-category="event"]').first()).toHaveText(
    "Event",
  );
  await expect(feed.locator(".news-lead").first()).toHaveText(
    "Join the limited-time celebration.",
  );
  await page.getByTestId("tab-events").press("ArrowLeft");
  await expect(page.getByTestId("tab-patches")).toBeFocused();
  await page.getByRole("button", { name: "Elden Ring", exact: true }).click();
  await expect(page).toHaveURL(/game=1245620/);
  await expect(
    page.getByRole("heading", { name: "Elden Ring Patch 1", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Cyberpunk 2077 Patch 1", exact: true }),
  ).toHaveCount(0);
  await page.getByTestId("tab-events").click();
  await expect(
    page.getByRole("heading", { name: "A letter from the developers" }),
  ).toHaveCount(0);
  await page
    .getByLabel("Include community and press posts", { exact: true })
    .check();
  await expect(
    page.getByRole("heading", { name: "A letter from the developers" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Elden Ring", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  // The tab is part of the URL, so a reload keeps Events.
  await expect(page.getByTestId("tab-events")).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("the Updates header traces 30 days of posts and jumps to one", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-29T12:00:00Z"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/updates");
  const trace = page.getByRole("group", { name: /^Posts in the last 30 days/ });
  const posts = trace
    .getByRole("list", { name: "Timeline posts" })
    .getByRole("button");
  await expect(posts.first()).toBeAttached();
  const count = await posts.count();
  // Each day stacks up to five blips; "+n" stands for the rest.
  const shown = await trace.locator(".updates-timeline-blip").count();
  const more = await trace
    .locator(".updates-timeline-more")
    .evaluateAll((spans) =>
      spans.reduce((sum, span) => sum + Number(span.textContent.slice(1)), 0),
    );
  expect(shown + more).toBe(count);
  // One tab stop (the latest post); arrows walk the trace.
  await expect(trace.locator('button[tabindex="0"]')).toHaveCount(1);
  await trace.locator('button[tabindex="0"]').focus();
  const readout = trace.locator(".updates-timeline-post[data-locked]");
  await expect(readout).toBeVisible();
  await expect(trace.locator(".is-locked")).toHaveCount(1);
  await page.keyboard.press("ArrowLeft");
  // The lock follows focus, including onto a day's "+n".
  await expect(trace.locator(".is-locked")).toHaveCount(1);
  const picked = trace.locator("button:focus");
  const name = (await picked.textContent()) ?? "";
  const title = await readout.locator(".updates-timeline-title").textContent();
  expect(name).toContain(title ?? "-");
  // Enter shows the post in the feed, switching tabs when it's the other kind.
  await page.keyboard.press("Enter");
  const flashed = page.locator(".news-entry[data-flash]");
  await expect(flashed).toHaveCount(1);
  await expect(flashed).toContainText(title ?? "-");
  await expect(flashed).toBeInViewport();
});

test("updates count recent categories and link classified patch summaries", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-29T12:00:00Z"));
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      getCollectionFeed: t.procedure
        .input(CollectionFeedInputSchema)
        .query(({ input }) => ({
          unavailable: [],
          items: input.steamAppIds.flatMap((id) => {
            const feed = steamFeed(id);
            return [
              ...feed.patchNotes.map((item, index) => {
                const contents =
                  index === 0
                    ? `INCOMING TRANSMISSION FROM SUPER EARTH HIGH COMMAND. ${"Our scientists have a problem to solve. ".repeat(12)}${patchPost}`
                    : index === 1
                      ? "[p]This hotfix aims to resolve one of the main crashes we have seen.[/p][h2]🔧 Fixes[/h2][b]Crash Fixes[/b][list][*]Fixed a crash that would occur when another player joined or left the squad.[/*][*]Fixed a menu bug.[/*][*]Fixed matchmaking.[/*][*]Adjusted the settings menu.[/*][/list][p]🧠 Known Issues[/p][list][*]Crashes can still occur on exit.[/*][/list]"
                      : `The operation begins tomorrow ${"with reinforcements ".repeat(12)}. 🧠 Known Issues`;
                const patch = parsePatchNotes(contents, item.title);
                return {
                  ...item,
                  id: `${id}${index}`,
                  cleanSummary: index === 2 ? contents : item.cleanSummary,
                  // Match the server's compact digest and counts serialization.
                  digest: digestNews(
                    cleanSteamText(contents),
                    item.title,
                    patch,
                  ),
                  patchCounts: summarizePatch(patch).counts,
                  publishedAt: new Date(
                    index === 2
                      ? "2026-09-01T12:00:00Z"
                      : "2026-10-22T12:00:00Z",
                  ),
                };
              }),
              ...feed.events.filter((item) => item.official && id !== 1245620),
            ];
          }),
        })),
      // The collection feed is batched with the price checks.
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => ({ prices: fixturePrices(input.steamAppId) })),
    }),
  });
  await page.route("**/api/trpc/**", async (route) => {
    const request = route.request();
    if (!new URL(request.url()).pathname.includes("backlog.getCollectionFeed"))
      return route.fallback();
    const response = await fetchRequestHandler({
      endpoint: "/api/trpc",
      router,
      createContext: () => ({}),
      req: new Request(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
      }),
    });
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
  await page.goto("/updates");
  const feed = page.getByRole("tabpanel");
  const detailed = feed.getByRole("article").filter({
    has: page.getByRole("heading", {
      name: "Cyberpunk 2077 Patch 1",
      exact: true,
    }),
  });
  await expect(detailed.locator(".news-patch-count")).toHaveText([
    "▼ 1 nerf",
    "▲ 2 buffs",
    // Fixes get their own chip, matching the patch reader's legend.
    "✓ 1 fix",
  ]);
  await expect(detailed.locator(".news-lead")).toHaveText(
    "AMW-20 APEX: Decreased caliber from 60 to 20",
  );
  await expect(
    detailed.locator(".news-digest-meta .news-topics li"),
  ).toHaveText(["Crash fixes", "Bug fixes"]);
  const fixes = feed.getByRole("article").filter({
    has: page.getByRole("heading", {
      name: "Cyberpunk 2077 Patch 2",
      exact: true,
    }),
  });
  await expect(fixes.locator(".news-patch-count")).toHaveText([
    "↻ 1 change",
    "✓ 3 fixes",
  ]);
  await expect(fixes.locator(".news-lead")).toHaveText(
    "Fixed a crash that would occur when another player joined or left the squad.",
  );
  const fallback = feed.getByRole("article").filter({
    has: page.getByRole("heading", {
      name: "Cyberpunk 2077 Patch 3",
      exact: true,
    }),
  });
  const fallbackLead = await fallback.locator(".news-lead").innerText();
  expect(fallbackLead.length).toBeLessThanOrEqual(140);
  expect(fallbackLead).toMatch(/^The operation begins tomorrow /);
  expect(fallbackLead).not.toContain("Known Issues");
  await expect(
    feed
      .locator(".news-patch-count")
      .filter({ hasText: /\b0 (nerfs|buffs|changes|fixes)\b/ }),
  ).toHaveCount(0);
  await expect(detailed.locator(".news-patch-summary")).toHaveAttribute(
    "href",
    "/patch/1091500/10915000",
  );
  await expect(
    detailed.getByRole("link", { name: /^Read patch notes\b/ }),
  ).toHaveAttribute("href", "/patch/1091500/10915000");
  const gameCount = await page.locator(".updates-filter .pill-count").count();
  await expect(feed.locator(".news-patch-summary")).toHaveCount(gameCount * 2);
  await expect(page.locator(".page-stat")).toHaveText(
    `${gameCount * 2} patches in the last 30 days`,
  );
  await expect(
    page.getByTestId("tab-patches").locator(".tab-count"),
  ).toHaveText(String(gameCount * 2));
  await expect(
    page.locator('.updates-filter [id^="updates-count-"]'),
  ).toHaveText(
    Array.from(
      { length: gameCount },
      () => "2 patch notes in the last 30 days",
    ),
  );
  // The count excludes older posts without removing their date group.
  await expect(
    feed.getByRole("heading", { name: "Last 6 months" }),
  ).toBeVisible();
  await page.getByTestId("tab-events").click();
  await expect(page.locator(".page-stat")).toHaveText(
    `${gameCount - 1} events in the last 30 days`,
  );
  const emptyGame = page.getByRole("button", {
    name: "Elden Ring",
    exact: true,
  });
  await expect(emptyGame.locator(".pill-count")).toBeEmpty();
  await expect(emptyGame).toHaveAccessibleDescription(
    "0 events in the last 30 days",
  );
  await expect(emptyGame.locator(".pill-count")).toHaveCSS(
    "visibility",
    "hidden",
  );
  await expect(
    page.locator('.updates-filter .pill-count:not([data-empty="true"])'),
  ).toHaveCount(gameCount - 1);
  await expect(feed.locator(".news-patch-summary")).toHaveCount(0);
});

test("dynamic game hub displays prices, news, tracking and desktop launch", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__TAURI__ = {
      core: {
        invoke: (command, args) => {
          sessionStorage.setItem("launch", JSON.stringify({ command, args }));
          return Promise.resolve();
        },
      },
    };
  });
  await page.goto("/game/1091500");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Cyberpunk 2077",
  );
  await expect(page.getByText("Desktop Connected")).toBeVisible();
  // Decorative hero art behind the title; the name stays readable as text.
  await expect(page.locator(".hero-backdrop img")).toHaveAttribute(
    "src",
    // Served through the image optimizer, so the Steam URL is encoded.
    /1091500(\/|%2F)(library_hero\.jpg|header\.jpg|hero|header)/,
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Cyberpunk 2077",
  );
  await expect(page.getByTestId("launch-game-btn")).toHaveAttribute(
    "href",
    "steam://rungameid/1091500",
  );
  await page.getByTestId("launch-game-btn").click();
  expect(
    await page.evaluate(
      () => JSON.parse(sessionStorage.getItem("launch") ?? "null") as unknown,
    ),
  ).toEqual({
    command: "plugin:opener|open_url",
    args: { url: "steam://rungameid/1091500" },
  });
  await expect(
    page.getByRole("heading", { name: "Prices across stores" }),
  ).toBeVisible();
  await expect(page.getByText("$5.00 less than Steam")).toBeVisible();
  // Owned games show the Steam baseline and the cheapest stores only.
  await expect(page.getByText("baseline")).toBeVisible();
  await page.getByTestId("tab-events").click();
  await expect(
    page.getByRole("heading", { name: "Night City Festival" }),
  ).toBeVisible();
  await page
    .getByLabel("Completion status", { exact: true })
    .selectOption("completed");
  await expect(page.locator(".save-feedback")).toHaveText("Saved.");
  // Key sellers activate on Steam, so launching stays available.
  await page.getByLabel("Bought from").selectOption("gamebillet");
  await expect(page.getByTestId("launch-game-btn")).toBeVisible();
  // Games that run in another launcher can't be launched through Steam.
  await page.getByLabel("Bought from").selectOption("gog");
  await expect(page.getByTestId("launch-game-btn")).toHaveCount(0);
  await expect(
    page.getByText("Plays on GOG Galaxy. Launch it from there."),
  ).toBeVisible();
  await page.getByTestId("nav-library").click();
  await page
    .getByRole("group", { name: "Filter by status" })
    .getByRole("button", { name: /Completed/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Cyberpunk 2077", exact: true }),
  ).toBeVisible();
  // Editing a sample made it the user's own and dropped its invented price.
  await expect(
    page.getByText("GOG Galaxy · not confirmed · Price not recorded at GOG"),
  ).toBeVisible();
});

test("launching shows the cartridge seat, the light and a status, then settles", async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    window.__TAURI__ = {
      core: {
        invoke: (command, args) => {
          sessionStorage.setItem("launch", JSON.stringify({ command, args }));
          return Promise.resolve();
        },
      },
    };
  });
  await page.goto("/game/1091500");
  await expect(page.getByText("Desktop Connected")).toBeVisible();
  const link = page.getByTestId("launch-game-btn");
  const led = link.locator(".launch-led");
  const status = page.locator("#launch-status");
  await expect(link).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const before = await link.boundingBox();
  expect(before).not.toBeNull();

  await link.click();
  await expect(link).toHaveAttribute("data-launching", "true");
  await expect(status).toHaveText("Opening Steam to launch Cyberpunk 2077");
  await expect
    .poll(() => led.evaluate((element) => getComputedStyle(element).opacity))
    .toBe("1");
  const after = await link.boundingBox();
  expect(after?.width).toBe(before?.width);
  expect(after?.height).toBe(before?.height);

  await page.clock.fastForward(2500);
  await expect(link).not.toHaveAttribute("data-launching");
  await expect(status).toBeEmpty();
});

test("game store prices compare whole cents and show a free historical low", async ({
  page,
}) => {
  await page.goto(`/game/${storeLedgerAppId}`);
  const ledger = page.locator(".store-prices");
  await expect(ledger.locator(".store-baseline strong")).toHaveText("$19.99");
  const gog = ledger.getByRole("listitem").filter({
    has: page.getByRole("link", { name: "GOG", exact: true }),
  });
  await expect(gog.locator("strong")).toHaveText("$19.99");
  await expect(gog.locator(".store-saving")).toHaveCount(0);
  await expect(ledger.locator(".store-saving")).toHaveText("−$5.01");
  await expect(
    page.getByText("Lowest ever Free · Mar 2025 (CheapShark)", { exact: true }),
  ).toBeVisible();
});

test("game news hides empty tab counts and keeps positive counts", async ({
  page,
}) => {
  await page.goto(`/game/${storeLedgerAppId}`);
  const patches = page.getByTestId("tab-patches");
  await expect(patches).toHaveAccessibleName("Patch notes");
  await expect(patches.locator(".tab-count")).toHaveCount(0);
  await expect(page.getByRole("tabpanel")).toContainText("No patch notes");
  await expect(page.getByTestId("tab-events").locator(".tab-count")).toHaveText(
    "1",
  );
});

test("Game Hub consolidates an outage and retries details, prices and news", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let available = false;
  const checked = new Set<string>();
  const t = initTRPC.create({ transformer: SuperJSON });
  const feed = () => ({
    available,
    patchNotes: [],
    events: available ? steamFeed(1091500).events : [],
  });
  const router = t.router({
    backlog: t.router({
      getCollectionFeed: t.procedure
        .input(z.unknown())
        .query(() => ({ items: [], unavailable: [] })),
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => {
          checked.add("prices");
          return { prices: available ? fixturePrices(input.steamAppId) : null };
        }),
      getSteamFeed: t.procedure.input(SteamFeedInputSchema).query(() => {
        checked.add("news");
        return feed();
      }),
      getGameDetails: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => {
          checked.add("details");
          return {
            steamAppId: input.steamAppId,
            metadata: available
              ? {
                  name: "Cyberpunk 2077",
                  short_description: "A world waiting to be explored.",
                }
              : null,
            prices: available ? fixturePrices(input.steamAppId) : null,
            feed: feed(),
          };
        }),
    }),
  });
  await page.route("**/api/trpc/**", async (route) => {
    const response = await fetchRequestHandler({
      endpoint: "/api/trpc",
      router,
      createContext: () => ({}),
      // Keep the client's headers (trpc-accept asks for a streamed batch).
      req: new Request(route.request().url(), {
        headers: await route.request().allHeaders(),
      }),
    });
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
  await page.goto("/game/1091500");
  const retry = page.getByRole("button", { name: "Try again", exact: true });
  const priceCard = page.locator(".hub-grid > .panel").filter({
    has: page.getByRole("heading", { name: "Prices across stores" }),
  });
  const status = priceCard.locator(".price-status");
  await expect(status.getByRole("status")).toHaveText(
    "Steam isn't responding. Prices, details and news will load when it does.",
  );
  await expect(status.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(retry).toHaveCount(1);
  await expect(page.locator("main > aside.offline-panel")).toHaveCount(0);
  await expect(
    page.getByText("Patch notes and events load when Steam responds.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Steam store page", exact: true }),
  ).toHaveCount(1);
  await page.setViewportSize({ width: 840, height: 900 });
  const prices = await priceCard.boundingBox();
  const news = await page
    .getByRole("heading", { name: "Patch notes & events" })
    .boundingBox();
  if (!prices || !news)
    throw new Error("Price card or news heading is missing");
  expect(news.x).toBeLessThanOrEqual(prices.x);
  expect(news.y - (prices.y + prices.height)).toBeLessThanOrEqual(20);
  await page.setViewportSize({ width: 390, height: 844 });
  const retryBox = await retry.boundingBox();
  if (!retryBox) throw new Error("Price retry is missing");
  expect(retryBox.y).toBeGreaterThanOrEqual(0);
  expect(retryBox.y + retryBox.height).toBeLessThan(844);

  await page.setViewportSize({ width: 840, height: 900 });
  checked.clear();
  available = true;
  await retry.click();
  await expect
    .poll(() => [...checked].sort())
    .toEqual(["details", "news", "prices"]);
  await expect(page.getByText("A world waiting to be explored.")).toBeVisible();
  await expect(page.getByText("$5.00 less than Steam")).toBeVisible();
  await expect(
    page.getByTestId("tab-patches").locator(".tab-count"),
  ).toBeHidden();
  await expect(
    page.getByTestId("tab-events").locator(".tab-count"),
  ).toBeVisible();
  await expect(retry).toHaveCount(0);
});

for (const width of [1024, 1440]) {
  for (const { appId, title, logoWidth, logoHeight, hasLogo } of [
    {
      appId: 1091500,
      title: "Cyberpunk 2077",
      logoWidth: 360,
      logoHeight: 100,
      hasLogo: true,
    },
    {
      appId: 1422450,
      title: "Deadlock",
      logoWidth: 160,
      logoHeight: 160,
      hasLogo: false,
    },
  ]) {
    test(`${title} hero evaluates preloaded logos at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.route("**/logo.png", (route) =>
        route.fulfill({
          contentType: "image/svg+xml",
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="${logoWidth}" height="${logoHeight}"><rect width="100%" height="100%" fill="white"/></svg>`,
        }),
      );
      // Hold hydration until the SSR image has loaded: no React load event.
      let hydrate: () => void = () => undefined;
      const scriptsReady = new Promise<void>((resolve) => {
        hydrate = resolve;
      });
      await page.route("**/_next/static/**/*.js", async (route) => {
        await scriptsReady;
        await route.continue();
      });
      try {
        await page.goto(`/game/${appId}`, { waitUntil: "commit" });
        await expect
          .poll(() =>
            page
              .locator(".hero-logo")
              .evaluate((image) =>
                image instanceof HTMLImageElement && image.complete
                  ? image.naturalWidth
                  : 0,
              ),
          )
          .toBe(logoWidth);
      } finally {
        hydrate();
      }
      const heading = page.locator(".hero-title");
      await expect(heading).toHaveText(title);
      if (hasLogo) await expect(heading).toHaveClass(/has-logo/);
      else await expect(heading).not.toHaveClass(/has-logo/);

      for (const viewport of [width, 840, 768, 390]) {
        await page.setViewportSize({ width: viewport, height: 900 });
        const back = page.locator(".hero-body .back-link");
        await expect(back).toHaveCSS("position", "static");
        // Measured once layout settles after the resize (fonts, logo).
        await expect
          .poll(async () => {
            const backBottom = await back.evaluate(
              (element) => element.getBoundingClientRect().bottom,
            );
            const titleTop = await heading
              .locator(":scope > span")
              .evaluate((element) => element.getBoundingClientRect().top);
            return titleTop - backBottom;
          })
          .toBeGreaterThanOrEqual(24);
      }
      // Also exercise normal loading after the hydration gate is open.
      await page.reload();
      await expect(heading).toHaveText(title);
      if (hasLogo) await expect(heading).toHaveClass(/has-logo/);
      else await expect(heading).not.toHaveClass(/has-logo/);
    });
  }
}

test.describe("touch detail back links", () => {
  test.use({ hasTouch: true });
  // Three widths × three detail pages, each reached from Updates.
  test.describe.configure({ timeout: 90_000 });

  for (const theme of ["dark", "light"]) {
    test(`keep their name, arrow gap and heading clearance in ${theme} theme`, async ({
      page,
    }) => {
      await page.addInitScript(
        (mode) => localStorage.setItem("theme-mode", mode),
        theme,
      );
      for (const width of [390, 768, 840]) {
        await page.setViewportSize({ width, height: 900 });
        for (const path of [
          "/game/1091500",
          "/game/1422450",
          "/patch/1422450/1847920302234123",
        ]) {
          // Arrive from Updates each time so the back link names it; wait
          // until Updates has recorded itself in the in-app history.
          await page.goto("/updates");
          await page.waitForFunction(() =>
            sessionStorage.getItem("gemuzu-nav")?.includes('"/updates"'),
          );
          await page.goto(path);
          const back = page.locator("main .back-link");
          await expect(back).toHaveAccessibleName("Back to Updates");
          await expect(back).toHaveCSS("display", /^(inline-)?flex$/);
          await expect
            .poll(() =>
              back.evaluate(
                (element) => element.getBoundingClientRect().height,
              ),
            )
            .toBeGreaterThanOrEqual(44);
          await expect
            .poll(() =>
              back.evaluate((element) => {
                const [arrow, label] = element.children;
                if (!arrow || !label) return 0;
                return (
                  label.getBoundingClientRect().left -
                  arrow.getBoundingClientRect().right
                );
              }),
            )
            .toBeGreaterThanOrEqual(6);
          await expect
            .poll(async () => {
              const backBottom = await back.evaluate(
                (element) => element.getBoundingClientRect().bottom,
              );
              const titleTop = await page
                .locator(".hero-title > span, .patch-hero .patch-game")
                .evaluate((element) => element.getBoundingClientRect().top);
              return titleTop - backBottom;
            })
            .toBeGreaterThanOrEqual(24);
          await back.click();
          await expect(page).toHaveURL(/\/updates$/);
        }
      }
    });
  }
});

for (const theme of ["dark", "light"]) {
  test(`wrapped game navigation has a solid readable surface in ${theme} theme`, async ({
    page,
  }) => {
    await page.addInitScript(
      (mode) => localStorage.setItem("theme-mode", mode),
      theme,
    );
    await page.goto("/game/1091500");
    const nav = page.locator(".site-nav");
    for (const width of [640, 768, 840, 1023]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(nav).toHaveCSS("background-color", "rgb(18, 20, 17)");
      const contrasts = await nav.evaluate((element) => {
        const luminance = (color: string) => {
          const [red = 0, green = 0, blue = 0] = (color.match(/[\d.]+/g) ?? [])
            .slice(0, 3)
            .map((channel) => {
              const value = Number(channel) / 255;
              return value <= 0.04045
                ? value / 12.92
                : ((value + 0.055) / 1.055) ** 2.4;
            });
          return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        };
        const surface = luminance(getComputedStyle(element).backgroundColor);
        return [
          ...element.querySelectorAll(
            ".brand, .nav-link, .nav-count, .nav-controls .action",
          ),
        ].map((label) => {
          const style = getComputedStyle(label);
          const background = label.matches(
            ".nav-count, .action:not(.secondary)",
          )
            ? luminance(style.backgroundColor)
            : surface;
          const foreground = luminance(style.color);
          return (
            (Math.max(foreground, background) + 0.05) /
            (Math.min(foreground, background) + 0.05)
          );
        });
      });
      for (const contrast of contrasts)
        expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(nav).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  });
}

test("phone navigation badges clear the Library and Wishlist icons", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/library");
  for (const name of ["library", "wishlist"]) {
    const badge = page.getByTestId(`nav-${name}`).locator(".nav-count");
    await expect(badge).toBeVisible();
    const gap = await badge.evaluate((element) => {
      const icon = element.parentElement?.querySelector("svg");
      if (!icon) throw new Error("Navigation icon is missing");
      return (
        element.getBoundingClientRect().left -
        icon.getBoundingClientRect().right
      );
    });
    expect(gap).toBeGreaterThanOrEqual(1);
  }
});

test("games you don't own offer buying instead of launching", async ({
  page,
}) => {
  await page.goto("/game/553850");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Helldivers 2",
  );
  await expect(page.getByTestId("launch-game-btn")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Buy for $19.99 at Steam" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^(Back to )?Wishlist$/ }),
  ).toBeVisible();
});

test("wishlist targets persist in guest mode and drive alerts", async ({
  page,
}) => {
  await page.goto("/wishlist");
  const watch = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Helldivers 2", exact: true }),
  });
  await expect(watch.locator('[data-alert-state="TARGET_MET"]')).toBeVisible();
  await expect(
    watch.getByText("$5.01 under your target, worth buying"),
  ).toBeVisible();
  await expect(watch.locator(".watch-steam-comparison")).toBeEmpty();
  await expect(watch.locator(".watch-steam-comparison")).toBeHidden();
  await expect(watch.locator(".watch-source")).toHaveText(
    "Only Steam listed a price",
  );
  await expect(
    watch.getByRole("link", { name: "Buy at Steam" }),
  ).toHaveAttribute("href", /dealID=steam-deal/);
  await expect(watch.locator(".watch-buy")).not.toHaveClass(/secondary/);
  await expect(watch.locator(".price-track")).toBeVisible();
  await expect(page.getByText("1 of 2 at your price")).toBeVisible();
  await expect(page.getByText("1 game worth buying now.")).toBeVisible();
  // The badge keeps counting games; the alert is a separate dot.
  await expect(page.getByTestId("nav-wishlist")).toContainText(
    "2 wishlisted games, 1 price alert",
  );
  await expect(
    page.getByTestId("nav-wishlist").locator(".nav-alert-dot"),
  ).toBeVisible();
  await expect(watch.locator('[data-field="target"]')).toContainText("$25.00");
  await page
    .getByRole("button", { name: "Edit target price for Helldivers 2" })
    .click();
  await page
    .getByLabel("Target price for Helldivers 2", { exact: true })
    .fill("5");
  await page
    .getByLabel("Target price for Helldivers 2", { exact: true })
    .press("Tab");
  await expect(watch.locator('[data-alert-state="WAIT"]')).toBeVisible();
  await expect(watch.locator(".watch-buy")).toHaveClass(/secondary/);
  await expect(
    page.getByText("Nothing has hit your targets yet."),
  ).toBeVisible();
  await expect(page.getByTestId("nav-wishlist")).toContainText(
    "2 wishlisted games",
  );
  await expect(
    page.getByTestId("nav-wishlist").locator(".nav-alert-dot"),
  ).toHaveCount(0);
  await page.reload();
  await expect(watch.locator('[data-field="target"]')).toContainText("$5.00");
  await expect(page.getByRole("switch")).toHaveCount(0);
});

async function seedWishlistWatch(
  page: Page,
  targetPrice: number,
  hadesTarget?: number,
) {
  await page.addInitScript(
    ({ targetPrice, hadesTarget }) => {
      if (localStorage.getItem("backlog-guest-v1")) return;
      localStorage.setItem(
        "backlog-guest-v1",
        JSON.stringify({
          version: 1,
          exportedAt: "2026-10-22T12:00:00.000Z",
          items: [
            {
              steamAppId: 553850,
              title: "Helldivers 2",
              isOwned: false,
              targetPrice,
            },
            ...(hadesTarget === undefined
              ? []
              : [
                  {
                    steamAppId: 1145360,
                    title: "Hades",
                    isOwned: false,
                    targetPrice: hadesTarget,
                  },
                ]),
          ],
        }),
      );
    },
    { targetPrice, hadesTarget },
  );
}

test("Wishlist features the game with the most consecutive observations and honors game selection", async ({
  page,
}) => {
  await seedWishlistWatch(page, 100, 10);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const game = gauge.getByRole("combobox", { name: "Game" });
  const low = gauge.locator(".target-cells-low");

  // Hades is closer to its target, but only Helldivers has consecutive observations.
  await expect(game).toHaveValue("553850");
  await expect(low).toHaveText(
    /^Lowest ever \$17\.99 · \w+ \d{4} \(CheapShark\)$/,
  );
  await game.selectOption({ label: "Hades" });
  await expect(
    gauge.getByText("$9.99 above your target", { exact: true }),
  ).toBeVisible();
  await expect(gauge.getByText("Target $10.00", { exact: true })).toBeVisible();
  await expect(low).toBeEmpty();
  await game.selectOption({ label: "Helldivers 2" });
  await expect(low).toHaveText(
    /^Lowest ever \$17\.99 · \w+ \d{4} \(CheapShark\)$/,
  );
});

test("Wishlist keeps today's stored low when the live price rises", async ({
  page,
}) => {
  await seedWishlistWatch(page, 10);
  wishlistHistoryFixtures.set(page, [
    { ago: 1, price: 8, storeId: "1" },
    { ago: 0, price: 4.99, storeId: "1" },
  ]);
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    return {
      ...prices,
      currentPrice: 9.99,
      historicalLow: null,
      historicalLowSource: null,
      deals: prices.deals.map((deal) => ({ ...deal, price: 9.99 })),
    };
  });
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "$9.99 at Steam",
  );
  const low = page.locator(".watch-secondary > div").filter({
    has: page.getByText("Lowest seen", { exact: true }),
  });
  await expect(low.locator("dd")).toHaveText(/^\$4\.99 · since /);
});

test("Wishlist keeps nearby gauge labels separate and inside the masthead at every width", async ({
  page,
}) => {
  await seedWishlistWatch(page, 20.99);
  wishlistHistoryFixtures.set(page, [
    { ago: 13, price: 20, storeId: "1" },
    { ago: 12, price: 20, storeId: "1" },
  ]);
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    return {
      ...prices,
      currentPrice: 20.99,
      steamPrice: 69.99,
      historicalLow: null,
      historicalLowSource: null,
      deals: prices.deals.map((deal) => ({ ...deal, price: 20.99 })),
    };
  });
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(page.getByText(/^History unavailable$/i)).toHaveCount(0);
  await expect(page.getByText("Lowest seen", { exact: true })).toBeVisible();
  await expect(
    page.locator(".watch-secondary").getByText(/^\$20\.00 · since /),
  ).toBeVisible();
  await expect(gauge.getByText("Target $20.99", { exact: true })).toBeVisible();
  await expect(gauge.getByText("Steam $69.99", { exact: true })).toBeVisible();
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "$20.99 at Steam",
  );
  await expect(gauge.locator(".target-cells-low")).toContainText(
    "Lowest ever $17.99",
  );

  for (const width of [390, 840, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(
        () =>
          gauge.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            const track = element
              .querySelector(".target-cells-row")
              ?.getBoundingClientRect();
            const now = element
              .querySelector(".target-cells-now-label")
              ?.getBoundingClientRect();
            const target = element
              .querySelector(".target-cells-target-label")
              ?.getBoundingClientRect();
            const low = element
              .querySelector(".target-cells-low")
              ?.getBoundingClientRect();
            // The target label sits above the cells; Now and the low below.
            if (
              !track ||
              !now ||
              !target ||
              !low ||
              target.bottom > track.top ||
              now.top < track.bottom ||
              low.top < track.bottom
            )
              return false;

            const labels = Array.from(
              element.querySelectorAll(".target-cells-label"),
              (label) => label.getBoundingClientRect(),
            );
            return labels.every(
              (label, index) =>
                label.left >= bounds.left &&
                label.right <= bounds.right &&
                label.top >= bounds.top &&
                label.bottom <= bounds.bottom &&
                labels
                  .slice(index + 1)
                  .every(
                    (other) =>
                      label.right <= other.left ||
                      label.left >= other.right ||
                      label.bottom <= other.top ||
                      label.top >= other.bottom,
                  ),
            );
          }),
        { message: `Price watch labels clear at ${width}px` },
      )
      .toBe(true);
  }
});

for (const width of [390, 840, 1024, 1440]) {
  test(`Wishlist masthead holds its height across gauge states at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await seedWishlistWatch(page, 25);
    wishlistHistoryFixtures.set(page, []);
    let storesAvailable = false;
    let releasePrices = () => undefined as void;
    const pricesHeld = new Promise<void>(
      (resolve) => (releasePrices = resolve),
    );
    const t = initTRPC.create({ transformer: SuperJSON });
    const router = t.router({
      backlog: t.router({
        getGamePrices: t.procedure
          .input(z.unknown())
          .query(() => ({ prices: null })),
        getCollectionFeed: t.procedure
          .input(z.unknown())
          .query(() => ({ items: [], unavailable: [] })),
      }),
    });
    await page.route("**/api/trpc/**getGamePrices**", async (route) => {
      if (storesAvailable) return route.fallback();
      await pricesHeld;
      const request = route.request();
      const response = await fetchRequestHandler({
        endpoint: "/api/trpc",
        router,
        createContext: () => ({}),
        req: new Request(request.url(), {
          headers: await request.allHeaders(),
        }),
      });
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    });
    const gauge = page.getByRole("group", { name: "Price watch" });
    const gaugeTrack = gauge.locator(".target-cells-row");
    const height = () =>
      page.locator(".page-heading").evaluate(async (element) => {
        await document.fonts.ready;
        return element.getBoundingClientRect().height;
      });
    const heights: number[] = [];
    try {
      await page.goto("/wishlist", { waitUntil: "domcontentloaded" });
      await expect(gauge).toHaveAttribute("aria-busy", "true");
      await expect(gauge.getByText("Checking…", { exact: true })).toBeVisible();
      await expect(gaugeTrack).toBeVisible();
      await expect(
        gaugeTrack.locator(
          ".target-cells-handle, .target-cells-now, .target-cells-steam",
        ),
      ).toHaveCount(0);
      heights.push(await height());
    } finally {
      releasePrices();
    }
    await expect(gauge).toHaveAttribute("aria-busy", "false");
    await expect(gauge.getByRole("status")).toHaveText(
      "Your $25.00 target is saved",
    );
    await expect(gaugeTrack).toBeVisible();
    const slider = gauge.getByRole("slider", { name: "Target price" });
    await expect(slider).toHaveAttribute("aria-valuetext", "$25.00 target");
    await expect(
      gauge.getByText("Target $25.00", { exact: true }),
    ).toBeVisible();
    await expect(gaugeTrack.locator(".target-cells-handle")).toHaveCount(1);
    await expect(gaugeTrack.locator(".target-cells-now")).toHaveCount(0);
    heights.push(await height());

    storesAvailable = true;
    // The summary row owns the page's one retry.
    await page
      .locator(".checked-at")
      .getByRole("button", { name: "Try again" })
      .click();
    await expect(gauge.locator(".target-cells-price")).toHaveText(
      "$19.99 at Steam",
    );
    await expect(gauge).toHaveAttribute("aria-busy", "false");
    heights.push(await height());

    wishlistHistoryFixtures.set(page, [
      { ago: 13, price: 30, storeId: "1" },
      { ago: 12, price: 30, storeId: "1" },
    ]);
    await page.reload();
    await expect(gauge.locator(".target-cells-low")).toContainText(
      "Lowest ever $17.99",
    );
    await expect(gauge).toHaveAttribute("aria-busy", "false");
    heights.push(await height());
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(4);
  });
}

test("Wishlist reports partial target coverage and retries only failed checks without shifting the summary", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "backlog-guest-v1",
      JSON.stringify({
        version: 1,
        exportedAt: new Date().toISOString(),
        items: [
          {
            steamAppId: 553850,
            title: "Helldivers 2",
            isOwned: false,
            targetPrice: 5,
          },
          {
            steamAppId: 1145360,
            title: "Hades",
            isOwned: false,
            targetPrice: 10,
          },
        ],
      }),
    ),
  );
  const calls = new Map<number, number>();
  let recovered = false;
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      getCollectionFeed: t.procedure
        .input(z.unknown())
        .query(() => ({ items: [], unavailable: [] })),
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input: { steamAppId } }) => {
          calls.set(steamAppId, (calls.get(steamAppId) ?? 0) + 1);
          return {
            prices:
              steamAppId === 1145360 && !recovered
                ? null
                : fixturePrices(steamAppId),
          };
        }),
    }),
  });
  await page.route("**/api/trpc/**getGamePrices**", async (route) => {
    const request = route.request();
    const response = await fetchRequestHandler({
      endpoint: "/api/trpc",
      router,
      createContext: () => ({}),
      req: new Request(request.url(), { headers: await request.allHeaders() }),
    });
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
  await page.goto("/wishlist");
  const summary = page.locator(".summary-row");
  await expect(summary.locator(".summary-line")).toHaveText(
    "No target hits among 1 of 2 games checked; Hades couldn’t be checked.",
  );
  await expect(
    summary.getByText("Nothing has hit your targets yet."),
  ).toHaveCount(0);
  const successfulCalls = calls.get(553850);
  const failedCalls = calls.get(1145360) ?? 0;
  for (const width of [390, 840, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      summary.getByRole("button", { name: "Try again" }),
    ).toBeVisible();
  }
  const height = await summary.evaluate(
    (element) => element.getBoundingClientRect().height,
  );
  recovered = true;
  await summary.getByRole("button", { name: "Try again" }).click();
  await expect(summary.locator(".summary-line")).toHaveText(
    "Nothing has hit your targets yet.",
  );
  await expect(
    summary.getByRole("button", { name: "Check prices now" }),
  ).toBeVisible();
  expect(calls.get(553850)).toBe(successfulCalls);
  expect(calls.get(1145360)).toBe(failedCalls + 1);
  expect(
    await summary.evaluate((element) => element.getBoundingClientRect().height),
  ).toBe(height);
});

test("wishlist shows skeleton cards in title order and fills them in place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  let releaseHistory = () => undefined as void;
  const historyHeld = new Promise<void>(
    (resolve) => (releaseHistory = resolve),
  );
  await page.route("**/api/trpc/**getGamePrices**", async (route) => {
    await held;
    await route.fallback();
  });
  await page.route("**/api/trpc/**getPriceHistory**", async (route) => {
    await historyHeld;
    await route.fallback();
  });
  await page.goto("/wishlist", { waitUntil: "domcontentloaded" });
  const cards = page
    .getByRole("region", { name: "Saved games" })
    .locator(".watch-card");
  const titles = cards.getByRole("heading");
  const watch = cards.filter({
    has: page.getByRole("heading", { name: "Helldivers 2", exact: true }),
  });
  const gauge = page.getByRole("group", { name: "Price watch" });
  const gaugeHeight = () =>
    gauge.evaluate((element) => element.getBoundingClientRect().height);
  const cardPositions = () =>
    cards.evaluateAll((elements) =>
      elements.map((element) => {
        const { x, y, height } = element.getBoundingClientRect();
        return { x, y: y + window.scrollY, height };
      }),
    );
  let loadingPositions: Awaited<ReturnType<typeof cardPositions>> = [];
  let loadingGaugeHeight = 0;
  try {
    await expect(titles).toHaveText(["Hades", "Helldivers 2"]);
    await expect(cards.locator(".watch-current-price")).toHaveText(["", ""]);
    await expect(cards.locator(".watch-skeleton-price")).toHaveCount(2);
    await expect(watch.locator('[data-field="target"]')).toContainText(
      "$25.00",
    );
    await expect(
      watch.locator('[data-field="target"] .watch-skeleton'),
    ).toHaveCount(0);
    await expect(gauge).toHaveAttribute("aria-busy", "true");
    await expect(gauge.locator(".target-cells-row")).toBeVisible();
    loadingGaugeHeight = await gaugeHeight();
    await expect(watch.locator(".watch-skeleton-price")).toBeVisible();
    await expect(cards.first().locator(".watch-skeleton-price")).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    loadingPositions = await cardPositions();
    release();
    await expect(gauge.locator(".target-cells-price")).toHaveText(
      "$19.99 at Steam",
    );
    await expect(gauge.locator(".target-cells-low")).toBeEmpty();
  } finally {
    release();
    releaseHistory();
  }
  await expect(watch.locator('[data-alert-state="TARGET_MET"]')).toBeVisible();
  await expect(gauge.locator(".target-cells-low")).toContainText(
    "Lowest ever $17.99",
  );
  expect(
    Math.abs((await gaugeHeight()) - loadingGaugeHeight),
  ).toBeLessThanOrEqual(4);
  await expect(titles).toHaveText(["Hades", "Helldivers 2"]);
  await expect(cards.locator(".watch-skeleton-price")).toHaveCount(0);
  const loadedPositions = await cardPositions();
  expect(loadedPositions).toHaveLength(loadingPositions.length);
  for (const [index, loaded] of loadedPositions.entries()) {
    const pending = loadingPositions[index];
    expect(pending).toBeDefined();
    if (!pending) continue;
    expect(loaded.height).toBeLessThanOrEqual(440);
    expect(Math.abs(loaded.x - pending.x)).toBeLessThanOrEqual(1);
    // Phone cards size to their content: a card never grows when it fills
    // in, and may lose only the comparison line a Steam-only listing hides
    // (20px + gap), rather than keep it as a blank tail.
    expect(loaded.height).toBeLessThanOrEqual(pending.height + 1);
    expect(pending.height - loaded.height).toBeLessThanOrEqual(24);
  }
  await page.getByLabel("Sort wishlist").selectOption("alerts");
  await expect(titles).toHaveText(["Helldivers 2", "Hades"]);
});

for (const scenario of [
  "unavailable",
  "unavailable-with-history",
  "offline",
  "partial",
  "lowest",
  "free",
  "cached-free",
] as const) {
  test(`wishlist handles ${scenario} prices honestly`, async ({ page }) => {
    const outage =
      scenario === "unavailable" || scenario === "unavailable-with-history";
    let recovered = false;
    if (scenario === "unavailable") wishlistHistoryFixtures.set(page, []);
    const t = initTRPC.create({ transformer: SuperJSON });
    const router = t.router({
      backlog: t.router({
        // The navbar's unread-news check is batched with price requests.
        getCollectionFeed: t.procedure
          .input(z.unknown())
          .query(() => ({ items: [], unavailable: [] })),
        getPriceHistory: t.procedure.input(z.unknown()).query(() => ({
          points: [],
          steps: [],
          observedSince: null,
          allTimeLow: null,
        })),
        getGamePrices: t.procedure
          .input(z.object({ steamAppId: z.number() }))
          .query(({ input }) => ({
            prices:
              (outage && !recovered) ||
              scenario === "offline" ||
              (scenario === "partial" && input.steamAppId === 1145360)
                ? null
                : scenario === "lowest" && input.steamAppId === 553850
                  ? {
                      ...fixturePrices(input.steamAppId),
                      currentPrice: 25.57,
                      historicalLow: 25.57,
                      steamPrice: 39.99,
                    }
                  : scenario === "partial" || scenario === "lowest" || recovered
                    ? fixturePrices(input.steamAppId)
                    : {
                        ...fixturePrices(input.steamAppId),
                        currentPrice: 0,
                        historicalLow: null,
                        historicalLowSource: null,
                        source: scenario === "free" ? "steam" : "catalog",
                        deals: fixturePrices(input.steamAppId).deals.map(
                          (deal) => ({
                            ...deal,
                            price: 0,
                          }),
                        ),
                      },
          })),
      }),
    });
    await page.route("**/api/trpc/**getGamePrices**", async (route) => {
      const request = route.request();
      const response = await fetchRequestHandler({
        endpoint: "/api/trpc",
        router,
        createContext: () => ({}),
        req: new Request(request.url(), {
          headers: await request.allHeaders(),
        }),
      });
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    });
    await page.goto("/wishlist");
    const cards = page.locator(".watch-card");
    if (scenario === "offline") {
      // Keep requests deterministic while sending the browser's real connection events.
      await page.evaluate(() => {
        Object.defineProperty(navigator, "onLine", {
          configurable: true,
          get: () => false,
        });
        window.dispatchEvent(new Event("offline"));
      });
      await expect(page.locator(".page-stat")).toHaveText(
        "Prices refresh when you reconnect",
      );
      const gauge = page.getByRole("group", { name: "Price watch" });
      await expect(
        gauge.getByText("Target $25.00", { exact: true }),
      ).toBeVisible();
      await expect(gauge.getByRole("status")).toHaveText(
        "Offline · your $25.00 target is saved",
      );
      await expect(gauge.locator(".target-cells-now")).toHaveCount(0);
      await expect(gauge).not.toContainText("reconnect");
      // The missing-price message is one compact line.
      const missing = await cards
        .first()
        .locator(".watch-current-price")
        .boundingBox();
      expect(missing?.height ?? 0).toBeLessThanOrEqual(22);
      await expect(
        page.getByRole("button", { name: /^(Check prices now|Try again)/ }),
      ).toHaveCount(0);
      const watch = cards.filter({
        has: page.getByRole("heading", { name: "Helldivers 2", exact: true }),
      });
      await expect(watch.locator(".watch-decision")).toHaveText("Target saved");
      await expect(watch.locator('[data-field="target"]')).toContainText(
        "$25.00",
      );
      await expect(watch.locator(".watch-steam-comparison")).toBeEmpty();
      await expect(watch).not.toContainText(
        /try checking|Couldn’t check|Stores didn’t respond/i,
      );
      await expect(watch.locator(".watch-current-price")).toHaveText(
        "Offline · price unavailable",
      );
      await expect(page.locator(".summary-line")).toHaveText(
        "You’re offline. Reconnect to check prices.",
      );
      await page.evaluate(() => {
        Object.defineProperty(navigator, "onLine", {
          configurable: true,
          get: () => true,
        });
        window.dispatchEvent(new Event("online"));
      });
      // Checks that failed while offline offer "Try again" on reconnect.
      await expect(
        page
          .locator(".checked-at")
          .getByRole("button", { name: /^(Check prices now|Try again)$/ }),
      ).toBeVisible();
    } else if (outage || scenario === "partial") {
      await expect(
        page.getByText(
          outage ? "Prices unavailable" : "1 at your price · 1 unchecked",
          { exact: true },
        ),
      ).toBeVisible();
      const gauge = page.getByRole("group", { name: "Price watch" });
      if (scenario === "unavailable") {
        await expect(gauge.getByRole("status")).toHaveText(
          "Your $25.00 target is saved",
        );
        await expect(gauge.locator(".target-cells-row")).toBeVisible();
        await expect(gauge.locator(".target-cells-handle")).toHaveCount(1);
        await expect(gauge.locator(".target-cells-handle")).toBeVisible();
        await expect(gauge.locator(".target-cells-now")).toHaveCount(0);
        // The summary row owns the page's retry.
        await expect(
          gauge.getByRole("button", { name: "Try again" }),
        ).toHaveCount(0);
      }
      if (outage) {
        await expect(page.locator(".summary-line")).toHaveText(
          "Couldn’t reach the stores just now.",
        );
        await expect(
          page
            .locator(".checked-at")
            .getByRole("button", { name: "Try again" }),
        ).toBeVisible();
      }
      const unchecked = outage
        ? cards.first()
        : cards.filter({
            has: page.getByRole("heading", { name: "Hades", exact: true }),
          });
      await expect(unchecked.getByText("History unavailable")).toHaveCount(0);
      // The track slot stays mounted (so nothing moves). When no game could
      // be checked the page says so once; a single failed game gets its own
      // note and retry.
      await expect(unchecked.locator(".watch-buy-placeholder")).toHaveCount(0);
      // No price: a target-only track fills the reserved slot.
      await expect(
        unchecked.locator('.watch-track-slot [data-mark="target"]').first(),
      ).toBeAttached();
      await expect(
        unchecked.locator('.watch-track-slot [data-mark="now"]'),
      ).toHaveCount(0);
      if (outage) {
        await expect(unchecked.locator(".watch-source")).toBeEmpty();
        await expect(
          page.getByRole("button", { name: /^Try again/ }),
        ).toHaveCount(1);
      } else {
        await expect(unchecked.locator(".watch-source")).toContainText(
          "Stores didn’t respond",
        );
      }
      await expect(unchecked.locator('[data-field="target"]')).toBeVisible();
      const own = unchecked.getByRole("button", { name: "I own this" });
      await expect(own).toHaveClass(/\bcol-span-full\b/);
      await expect(own).toHaveClass(/\bsecondary\b/);
      await expect(unchecked.locator(".watch-decision")).toHaveText(
        outage ? "Target saved" : "No price for this game · Target saved",
      );
      await expect(unchecked.locator(".watch-current-price")).toHaveText(
        "Price unavailable",
      );
      await expect(unchecked.locator(".watch-steam-comparison")).toBeEmpty();
      await expect(
        unchecked.locator('[data-alert-state="UNKNOWN"]'),
      ).toBeVisible();
      if (scenario === "unavailable-with-history") {
        const low = gauge.locator(".target-cells-low");
        await expect(low).toContainText("Previously recorded low $17.99");
        await expect(gauge.locator(".target-cells-now")).toHaveCount(0);
        await expect(gauge.getByText(/^Now /)).toHaveCount(0);
        const gaugeHeight = (await gauge.boundingBox())?.height;
        recovered = true;
        await page
          .locator(".checked-at")
          .getByRole("button", { name: "Try again" })
          .click();
        await expect(gauge.locator(".target-cells-price")).toHaveText(
          "$19.99 at Steam",
        );
        await expect(low).toContainText("Lowest ever $17.99");
        expect((await gauge.boundingBox())?.height).toBe(gaugeHeight);
      }
    } else if (scenario === "lowest") {
      const watch = cards.filter({ hasText: "Helldivers 2" });
      await expect(page.locator(".page-stat")).toHaveText("1 price alert");
      await expect(
        watch.locator('[data-alert-state="ALL_TIME_LOW"]'),
      ).toHaveText("Lowest ever · $0.57 above your target");
      await page.getByTestId("nav-home").click();
      await expect(
        page.locator(".watch-row").filter({ hasText: "Helldivers 2" }),
      ).toContainText("Lowest ever · $0.57 above your target");
    } else {
      const watch = cards.filter({
        has: page.getByRole("heading", { name: "Helldivers 2", exact: true }),
      });
      await expect(watch.locator(".watch-current-price")).toHaveText("Free");
      await expect(watch.locator('[data-field="target"]')).toContainText(
        "$25.00",
      );
      if (scenario === "free") {
        const gauge = page.getByRole("group", { name: "Price watch" });
        await expect(gauge.locator(".target-cells-price")).toHaveText(
          "Free at Steam",
        );
        await expect(gauge.getByRole("slider")).toHaveCount(0);
        await expect(gauge).not.toContainText(/your target/i);
        await expect(
          watch.getByText("Free right now", { exact: true }),
        ).toBeVisible();
        await expect(
          watch.getByRole("link", { name: "Get it free at Steam" }),
        ).toBeVisible();
        await expect(watch.locator(".watch-buy")).not.toHaveClass(/secondary/);
        await expect(watch.locator('[data-field="target"]')).toBeHidden();
        await expect(
          watch.locator('.price-track [data-mark="target"]'),
        ).toHaveCount(0);
        await page.getByTestId("nav-home").click();
        const row = page
          .locator(".watch-row")
          .filter({ hasText: "Helldivers 2" });
        await expect(
          row.getByText("Free right now", { exact: true }),
        ).toHaveCount(1);
        await expect(row.getByText("Waiting for a drop")).toHaveCount(0);
      } else {
        await expect(watch.getByText(/^Last checked /)).toBeVisible();
        await expect(
          watch.getByRole("link", { name: "Check price at Steam" }),
        ).toBeVisible();
        await expect(watch.locator(".watch-buy")).toHaveClass(/secondary/);
      }
    }
  });
}

test("retained prices stay stale until a successful refresh after reconnect", async ({
  page,
}) => {
  let available = true;
  let checks = 0;
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      getCollectionFeed: t.procedure
        .input(z.unknown())
        .query(() => ({ items: [], unavailable: [] })),
      getPriceHistory: t.procedure.input(z.unknown()).query(() => ({
        points: [],
        steps: [],
        observedSince: null,
        allTimeLow: null,
      })),
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => {
          const prices = fixturePrices(input.steamAppId);
          if (input.steamAppId !== 553850) return { prices };
          checks += 1;
          return {
            prices: available
              ? {
                  ...prices,
                  currentPrice: 32.99,
                  historicalLow: 32.99,
                  steamPrice: 39.99,
                  deals: prices.deals.map((deal) => ({
                    ...deal,
                    price: 32.99,
                  })),
                }
              : null,
          };
        }),
    }),
  });
  await page.route("**/api/trpc/**getGamePrices**", async (route) => {
    const response = await fetchRequestHandler({
      endpoint: "/api/trpc",
      router,
      createContext: () => ({}),
      // Keep the client's headers (trpc-accept asks for a streamed batch).
      req: new Request(route.request().url(), {
        headers: await route.request().allHeaders(),
      }),
    });
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
  const setOnline = (online: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(navigator, "onLine", { configurable: true, value });
      window.dispatchEvent(new Event(value ? "online" : "offline"));
    }, online);

  await page.goto("/");
  const home = page.locator(".watch-row").filter({ hasText: "Helldivers 2" });
  await expect(home).toContainText("$7.00 less than Steam");
  await expect(home.locator('[data-alert-state="ALL_TIME_LOW"]')).toBeVisible();
  await setOnline(false);
  await expect(home).toContainText("$32.99");
  await expect(home.getByText(/^Last checked /)).toBeVisible();
  const checked = await home.getByText(/^Last checked /).textContent();
  await expect(home).not.toContainText("less than Steam");

  await page.getByTestId("nav-wishlist").click();
  const watch = page.locator(".watch-card").filter({ hasText: "Helldivers 2" });
  await expect(watch.locator(".watch-source")).toHaveText(checked ?? "");
  await expect(
    watch.getByRole("link", { name: "Check price at Steam" }),
  ).toBeVisible();
  await expect(
    watch.locator(
      '[data-alert-state="TARGET_MET"], [data-alert-state="ALL_TIME_LOW"]',
    ),
  ).toHaveCount(0);
  available = false;
  const beforeReconnect = checks;
  await setOnline(true);
  await expect.poll(() => checks).toBeGreaterThan(beforeReconnect);
  const refresh = page.getByRole("button", { name: "Try again" });
  await expect(refresh).toBeEnabled();
  await expect(watch.locator(".watch-source")).toHaveText(checked ?? "");
  await expect(watch.locator(".watch-steam-comparison")).toBeEmpty();

  available = true;
  await refresh.click();
  await expect(watch.locator(".watch-source")).toHaveText(
    "Only Steam listed a price",
  );
  await expect(watch.locator(".watch-steam-comparison")).toBeEmpty();
});

const sessionCookie = {
  name: "better-auth.session_token",
  value: "playwright-session",
  url: "http://localhost:3000",
};
const signedInSession = {
  user: {
    id: "test-user",
    name: "Test Player",
    email: "player@example.com",
    emailVerified: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  session: {
    id: "test-session",
    userId: "test-user",
    token: "test-token",
    expiresAt: "2099-01-01T00:00:00.000Z",
  },
};

test("signed in library uses account data and exports the server backup", async ({
  page,
}) => {
  await page.route("**/api/auth/get-session**", (route) =>
    route.fulfill({ json: signedInSession }),
  );
  // Signed-in browsers always carry the session cookie; the server uses it to
  // decide whether to wait for the session before rendering.
  await page.context().addCookies([sessionCookie]);
  await page.goto("/library");
  await expect(page.getByTestId("library-card")).toHaveCount(1);
  await expect(page.getByText("Showing sample games.")).toHaveCount(0);
  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-json-btn").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("gemuzu-2026-10-22.json");
  const path = await download.path();
  if (!path) throw new Error("Missing download");
  expect(
    BacklogExportSchema.parse(JSON.parse(await readFile(path, "utf8"))),
  ).toEqual(backup);
  await page.getByTestId("nav-deals").click();
  // Hiding owned games is the default, so Cyberpunk is filtered out.
  await expect(page.getByTestId("deal-card")).toHaveCount(11);
  const owned = page.getByTestId("deal-card").filter({
    has: page.getByRole("heading", { name: "Featured Game 1", exact: true }),
  });
  // Steam's own sales sit in the compact ledger, with ownership under Track.
  await owned.getByRole("button", { name: "Track" }).click();
  await owned.getByRole("button", { name: "I own this", exact: true }).click();
  // The card stays put so purchase details can be added; nothing is assumed.
  await expect(page.getByTestId("deal-card")).toHaveCount(11);
  await expect(owned.getByText("Added to your library")).toBeVisible();
  await expect(
    owned.getByLabel("Amount paid for Featured Game 1", { exact: true }),
  ).toHaveValue("");
  await owned
    .getByRole("button", { name: /I paid \$9\.99 at Steam: use this/ })
    .click();
  await expect(
    owned.getByLabel("Amount paid for Featured Game 1", { exact: true }),
  ).toHaveValue("9.99");
  await page.getByTestId("nav-library").click();
  await expect(page.getByTestId("library-card")).toHaveCount(2);
  await page
    .getByTestId("library-card")
    .filter({ hasText: "Cyberpunk 2077" })
    .getByRole("link", { name: "View game", exact: true })
    .click();
  await page.getByLabel("Amount paid", { exact: true }).fill("12.34");
  await page.getByLabel("Amount paid", { exact: true }).press("Tab");
  await expect(page.locator(".save-feedback")).toHaveText("Saved.");
  await page
    .getByLabel("Completion status", { exact: true })
    .selectOption("completed");
  await expect(
    page.getByLabel("Completion status", { exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: /Watch the price/ }).click();
  await expect(page.getByTestId("nav-library")).toContainText("1");
  await page.getByLabel("Target price", { exact: true }).fill("7.50");
  await page.getByLabel("Target price", { exact: true }).press("Tab");
  await expect(page.getByRole("button", { name: /I own it/ })).toBeEnabled();
  await page.getByTestId("nav-wishlist").click();
  await expect(page.locator('.watch-card [data-field="target"]')).toContainText(
    "$7.50",
  );
  await page
    .getByRole("button", { name: "Edit target price for Cyberpunk 2077" })
    .click();
  await page
    .getByLabel("Target price for Cyberpunk 2077", { exact: true })
    .fill("");
  await page
    .getByLabel("Target price for Cyberpunk 2077", { exact: true })
    .press("Tab");
  // A blank field clears the target, and says so (M2.8d).
  await expect(page.locator(".watch-card .save-feedback")).toHaveText(
    "Target cleared.",
  );
  await page.reload();
  await expect(page.locator('.watch-card [data-field="target"]')).toContainText(
    "None",
  );
  await expect(
    page.getByRole("button", { name: "Edit target price for Cyberpunk 2077" }),
  ).toHaveText("Set target");
  await page.getByRole("link", { name: "View game", exact: true }).click();
  await page.getByRole("button", { name: /I own it/ }).click();
  await expect(page.getByLabel("Amount paid", { exact: true })).toHaveValue(
    "12.34",
  );
  await expect(
    page.getByLabel("Completion status", { exact: true }),
  ).toHaveValue("completed");
});

test("signing in offers to move guest games without overwriting account games", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Add game" }).first().click();
  await page.getByRole("dialog").getByLabel("Search games").fill("Dota");
  await page
    .getByRole("button", {
      name: "I own it: add Dota 2 to library",
      exact: true,
    })
    .click();
  await expect(page.getByText("✓ In library")).toBeVisible();
  await page.route("**/api/auth/get-session**", (route) =>
    route.fulfill({ json: signedInSession }),
  );
  // Signed-in browsers always carry the session cookie; the server uses it to
  // decide whether to wait for the session before rendering.
  await page.context().addCookies([sessionCookie]);
  await page.goto("/library");
  await expect(page.getByTestId("library-card")).toHaveCount(1);
  await expect(
    page.getByText("You have 1 game saved in this browser."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Add to account", exact: true })
    .click();
  await expect(page.getByText("Added 1 game to your account.")).toBeVisible();
  await expect(page.getByTestId("library-card")).toHaveCount(2);
  await expect(
    page.getByRole("heading", { name: "Dota 2", exact: true }),
  ).toBeVisible();
});

test("Game Hub ownership, completion and prices persist across pages with live nav counts", async ({
  page,
}) => {
  await page.goto("/game/1091500");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Cyberpunk 2077",
  );
  await expect(
    page.getByRole("link", { name: "Steam store page", exact: true }),
  ).toHaveAttribute("href", "https://store.steampowered.com/app/1091500/");
  await expect(
    page.getByText("Lowest ever $14.99", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /^(Back to )?Library$/ }),
  ).toBeVisible();
  await expect(page.getByTestId("nav-library")).toContainText("3");
  await page.getByLabel("Amount paid", { exact: true }).fill("12.34");
  await page.getByLabel("Amount paid", { exact: true }).press("Tab");
  await expect(page.locator(".save-feedback")).toHaveText("Saved.");
  await page
    .getByLabel("Completion status", { exact: true })
    .selectOption("completed");
  await page.getByTestId("nav-library").click();
  const card = page.getByTestId("library-card").filter({
    has: page.getByRole("heading", { name: "Cyberpunk 2077", exact: true }),
  });
  await expect(card.getByText("Paid $12.34")).toBeVisible();
  await expect(
    card
      .getByRole("group", { name: "Status for Cyberpunk 2077" })
      .getByRole("button", { name: "Completed" }),
  ).toHaveAttribute("aria-pressed", "true");
  await card.getByRole("link", { name: "View game", exact: true }).click();
  await page.getByRole("button", { name: /Watch the price/ }).click();
  await expect(page.getByTestId("nav-library")).toContainText("2");
  await page.getByLabel("Target price", { exact: true }).fill("7.50");
  await page.getByLabel("Target price", { exact: true }).press("Tab");
  await expect(
    page.getByLabel("Completion status", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Watch the price/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("nav-wishlist").click();
  const watch = page.getByRole("article").filter({ hasText: "Cyberpunk 2077" });
  await expect(watch.locator('[data-field="target"]')).toContainText("$7.50");
  await page.reload();
  await expect(watch.locator('[data-field="target"]')).toContainText("$7.50");
  await page.getByTestId("nav-home").click();
  await expect(
    page.locator(".metric-card").filter({ hasText: "Total spent" }),
  ).toContainText("$99.98");
  await expect(page.locator(".collection-counts")).toContainText("0 playing");
  await expect(
    page.locator(".metric-card").filter({ hasText: "Spent on unplayed" }),
  ).toContainText("1 unplayed game");
});

test("Home and Library share purchase-price coverage and count a recorded zero", async ({
  page,
}) => {
  const items: Backup["items"] = [
    { steamAppId: 1091500, title: "Cyberpunk 2077", isOwned: true },
    { steamAppId: 1245620, title: "Elden Ring", isOwned: true },
    { steamAppId: 1086940, title: "Baldur's Gate 3", isOwned: true },
  ];
  await page.addInitScript((games) => {
    if (localStorage.getItem("backlog-guest-v1")) return;
    localStorage.setItem(
      "backlog-guest-v1",
      JSON.stringify({
        version: 1,
        exportedAt: "2026-10-22T12:00:00.000Z",
        items: games,
      }),
    );
  }, items);

  await page.goto("/");
  const spent = page.locator(".metric-card").filter({ hasText: "Total spent" });
  const unplayed = page
    .locator(".metric-card")
    .filter({ hasText: /Spent on unplayed/ });
  for (const destination of ["nav-home", "nav-library"]) {
    await page.getByTestId(destination).click();
    for (const metric of [spent, unplayed]) {
      await expect(metric.getByRole("link")).toHaveText("—");
      await expect(metric).toContainText("No purchase price recorded");
    }
  }
  for (const [appId, amount] of [
    [1091500, "0"],
    [1245620, "12.34"],
  ] as const) {
    await page.goto(`/game/${appId}`);
    // The field remounts when the saved collection loads, which can swallow
    // input typed just before it; retry the edit until it saves.
    const field = page.getByLabel("Amount paid", { exact: true });
    await expect(async () => {
      await field.fill(amount);
      await field.press("Tab");
      await expect(page.locator(".save-feedback")).toHaveText("Saved.", {
        timeout: 2000,
      });
    }).toPass({ timeout: 15_000 });
  }
  await page.getByTestId("nav-library").click();
  await expect(page.getByText(/Got it free/)).toBeVisible();
  for (const destination of ["nav-library", "nav-home"]) {
    await page.getByTestId(destination).click();
    for (const metric of [spent, unplayed]) {
      await expect(metric.getByRole("link")).toHaveText("$12.34");
      await expect(metric).toContainText("2 of 3 prices recorded");
    }
  }
});

test("library search, removal undo, and owning a wishlist game keep purchase data honest", async ({
  page,
}) => {
  await page.goto("/library");
  await page.getByLabel("Find in your library", { exact: true }).fill("Elden");
  await expect(page.getByTestId("library-card")).toHaveCount(1);
  await page
    .getByRole("button", {
      name: "Remove Elden Ring from collection",
      exact: true,
    })
    .click();
  await expect(page.getByTestId("library-card")).toHaveCount(0);
  await expect(
    page.getByText("Removed Elden Ring.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByTestId("library-card")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Edit purchase details for Elden Ring" })
    .click();
  await expect(
    page.getByLabel("Amount paid for Elden Ring", { exact: true }),
  ).toHaveValue("39.99");
  await page.getByTestId("nav-wishlist").click();
  await page.getByLabel("Find in your wishlist", { exact: true }).fill("Hades");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("button", { name: "I own this", exact: true }).click();
  await page.getByTestId("nav-library").click();
  await page.getByLabel("Find in your library", { exact: true }).fill("Hades");
  await expect(
    page.getByText("Steam · not confirmed · Price not recorded", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByTestId("nav-home").click();
  await expect(
    page.locator(".metric-card").filter({ hasText: "Total spent" }),
  ).toContainText("$129.97");
  await expect(
    page.locator(".metric-card").filter({ hasText: "Total spent" }),
  ).toContainText("3 of 4 prices recorded");
});

test("deal filters survive refresh and more batches load on demand", async ({
  page,
}) => {
  await page.goto("/deals");
  await expect(page.getByTestId("deal-card")).toHaveCount(11);
  await page.locator(".more-filters summary").click();
  await page.getByLabel("Hide games I already own", { exact: true }).uncheck();
  await expect(page.getByTestId("deal-card")).toHaveCount(12);
  await expect(page).toHaveURL(/owned=show/);
  await page.reload();
  await expect(
    page.getByLabel("Hide games I already own", { exact: true }),
  ).not.toBeChecked();
  await expect(page.getByTestId("deal-card")).toHaveCount(12);
  await page.getByLabel("Offers per page", { exact: true }).selectOption("12");
  await expect(page.getByText("12 games", { exact: true })).toBeVisible();
  // The wider request already found the end of the fixture catalog.
  await expect(
    page.getByRole("button", { name: "Load more deals", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByTestId("deal-card")).toHaveCount(12);
});

for (const signedIn of [false, true]) {
  test(`${signedIn ? "account" : "guest"} Game Hub serializes price blur, membership changes and removal undo`, async ({
    page,
  }) => {
    if (signedIn) await page.context().addCookies([sessionCookie]);
    if (signedIn)
      await page.route("**/api/auth/get-session**", (route) =>
        route.fulfill({
          json: {
            user: {
              id: "test-user",
              name: "Test Player",
              email: "player@example.com",
              emailVerified: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            session: {
              id: "test-session",
              userId: "test-user",
              token: "test-token",
              expiresAt: "2099-01-01T00:00:00.000Z",
            },
          },
        }),
      );
    const publicRequests: string[] = [];
    page.on("request", (request) => {
      if (
        // Edits must not refetch game details or news. (Moving a game to the
        // wishlist legitimately starts a price check for it.)
        /\/api\/trpc\/.*backlog\.(getGameDetails|getSteamFeed)/.test(
          request.url(),
        )
      )
        publicRequests.push(request.url());
    });
    await page.goto("/game/1091500");
    await expect(page.getByLabel("Amount paid", { exact: true })).toHaveValue(
      "29.99",
    );
    await expect(
      page
        .getByRole("combobox", { name: /^Plays on/ })
        .locator("option:checked"),
    ).toHaveText("Steam · not confirmed");
    await expect(
      page.getByText("Lowest ever $14.99", { exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Amount paid", { exact: true })).toBeEnabled();
    const initialRequests = publicRequests.length;
    await page.getByLabel("Amount paid", { exact: true }).fill("18.25");
    // Clicking directly blurs the field and changes membership in the same gesture.
    await page.getByRole("button", { name: /Watch the price/ }).click();
    await expect(
      page.getByLabel("Target price", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByLabel("Completion status", { exact: true }),
    ).toHaveCount(0);
    await page.getByLabel("Target price", { exact: true }).fill("7.50");
    await page.getByRole("button", { name: /I own it/ }).click();
    await expect(page.getByLabel("Amount paid", { exact: true })).toHaveValue(
      "18.25",
    );
    await expect(page.locator(".save-state")).toContainText("Saved");
    expect(publicRequests).toHaveLength(initialRequests);
    await page.getByLabel("Amount paid", { exact: true }).fill("19.25");
    await page
      .getByRole("button", {
        name: "Remove Cyberpunk 2077 from collection",
        exact: true,
      })
      .click();
    await expect(
      page.getByText("Removed Cyberpunk 2077.", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByLabel("Amount paid", { exact: true })).toHaveValue(
      "19.25",
    );
    await page.reload();
    await expect(page.getByLabel("Amount paid", { exact: true })).toHaveValue(
      "19.25",
    );
    await page.getByRole("button", { name: /Watch the price/ }).click();
    await expect(page.getByLabel("Target price", { exact: true })).toHaveValue(
      "7.5",
    );
  });
}

test.describe("phone layout", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("phone Deals rows use two-line titles and compact comparison ledgers", async ({
    page,
  }) => {
    const offers = deals.slice(1, 3).map((deal, index) => ({
      ...deal,
      title:
        index === 0
          ? "LEGO Star Wars: The Skywalker Saga Galactic Edition"
          : "Need for Speed Heat Deluxe Edition",
      steamAppId: index === 0 ? 1001 : null,
      storeId: "3",
      cheapestPrice: index === 0 ? 6.99 : 0,
      normalPrice: 3.99,
    }));
    await mockDealResults(page, offers, {});
    await page.goto("/deals");
    const rows = page.locator(".deal-row");
    await expect(rows).toHaveCount(2);
    await expect(rows.last().locator(".deal-ledger")).toHaveCSS(
      "min-height",
      "0px",
    );
    await expect(rows.first().getByRole("heading")).toHaveText(
      offers[0]?.title ?? "",
    );
    await expect(rows.nth(1).locator(".deal-price")).toHaveText("Free");
    const bounds = await rows.evaluateAll((elements) =>
      elements.map((element) => {
        const title = element.querySelector(".deal-title");
        const titleLink = title?.querySelector("a");
        const heading = element
          .querySelector(".deal-row-heading")
          ?.getBoundingClientRect();
        const price = element
          .querySelector(".deal-row-price")
          ?.getBoundingClientRect();
        const art = element
          .querySelector(".deal-row-art")
          ?.getBoundingClientRect();
        return {
          titleHeight: title?.getBoundingClientRect().height,
          titleLinkDisplay: titleLink
            ? getComputedStyle(titleLink).display
            : null,
          headingBottom: heading?.bottom,
          priceTop: price?.top,
          rowHeight: element.getBoundingClientRect().height,
          artWidth: art?.width,
          actionsHeight: element
            .querySelector(".deal-buy")
            ?.getBoundingClientRect().height,
        };
      }),
    );
    for (const row of bounds) {
      expect(row.headingBottom ?? Infinity).toBeLessThan(row.priceTop ?? 0);
      expect(row.rowHeight).toBeLessThanOrEqual(132);
      expect(row.artWidth).toBe(64);
      expect(row.actionsHeight).toBeGreaterThanOrEqual(44);
    }
    expect(bounds[0]?.titleHeight).toBe(38);
    expect(bounds[0]?.titleLinkDisplay).toBe("inline");
  });

  test("phone Deals reserves the row height during a Steam check", async ({
    page,
  }) => {
    let release: () => void = () => undefined;
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    const offers = deals.slice(1, 3).map((deal, index) => ({
      ...deal,
      title: index === 0 ? "Checking game" : "Unmatched game",
      steamAppId: index === 0 ? 1001 : null,
      storeId: "7",
      cheapestPrice: 5,
    }));
    await mockDealResults(page, offers, async () => {
      await ready;
      return { 1001: 20 };
    });
    await page.goto("/deals?sort=title");
    const rows = page.locator(".deal-row");
    const checking = rows.first();
    let before: number | undefined;
    let checkStartedAt = 0;
    try {
      await expect(checking.locator(".deal-steam-quote")).toContainText(
        "Checking Steam…",
      );
      await checking.scrollIntoViewIfNeeded();
      before = (await checking.boundingBox())?.height;
      checkStartedAt = await page.evaluate(() => performance.now());
    } finally {
      release();
    }
    await expect(checking.locator(".deal-saving")).toHaveText("save $15.00");
    expect(before).toBeDefined();
    expect((await checking.boundingBox())?.height).toBe(before);
    const cls = await page.evaluate(
      (since) =>
        new Promise<number>((resolve) => {
          let total = 0;
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (
                entry.startTime >= since &&
                "hadRecentInput" in entry &&
                !entry.hadRecentInput &&
                "value" in entry &&
                typeof entry.value === "number"
              )
                total += entry.value;
            }
          });
          observer.observe({ type: "layout-shift", buffered: true });
          setTimeout(() => {
            observer.disconnect();
            resolve(total);
          }, 100);
        }),
      checkStartedAt,
    );
    expect(cls).toBeLessThan(0.1);
  });

  test("deal rows keep tracking behind Track and show where the price buys", async ({
    page,
  }) => {
    await page.goto("/deals");
    const card = page.getByTestId("deal-card").first();
    await expect(card.locator(".deal-row-price")).toHaveText(
      "$31.99 Epic Games Store",
    );
    await expect(
      card.getByRole("button", { name: "+ Wishlist", exact: true }),
    ).toBeHidden();
    await card.getByRole("button", { name: /Track/ }).click();
    await expect(
      card.getByRole("button", { name: "+ Wishlist", exact: true }),
    ).toBeVisible();
  });
});

test("desktop deal cards show tracking actions without a Track toggle", async ({
  page,
}) => {
  await page.goto("/deals");
  const card = page.getByTestId("deal-card").first();
  await expect(card.getByRole("button", { name: /Track/ })).toBeHidden();
  await expect(
    card.getByRole("button", { name: "+ Wishlist", exact: true }),
  ).toBeVisible();
});

test("saved offers during a store outage are labelled and never promise savings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/deals?q=saved");
  await expect(
    page
      .getByRole("note")
      .filter({ hasText: "Live store prices didn't load." }),
  ).toBeVisible();
  await expect(page.locator(".source-notice")).toContainText(
    "These offers were saved Oct 29; check the store for today's price.",
  );
  await expect(page.locator(".deal-ledger-header")).toHaveText("Saved offer");
  await expect(page.locator(".deals-fallback-status")).toContainText(
    "Saved offers",
  );
  // The saved date leads the page at every width.
  await expect(page.locator(".deals-stat-coverage")).toHaveText(
    "Saved Oct 29 · stores not responding",
  );
  await expect(page.getByText("2026-10-29", { exact: false })).toHaveCount(0);
  const card = page.getByTestId("deal-card").first();
  const tag = card.locator(".deal-row-price .deal-saved-tag");
  await expect(tag.locator('[aria-hidden="true"]')).toHaveText("Saved Oct 29");
  await expect(tag).toHaveCSS("text-transform", "uppercase");
  await expect(tag.locator(".sr-only")).toHaveText("Saved price");
  await expect(page.locator(".deal-featured, .deal-ribbon")).toHaveCount(0);
  await expect(card.locator(".deal-price")).toHaveText("$9.99");
  await expect(
    card.getByRole("link", { name: /^Check price .* at / }),
  ).toBeVisible();
  // Saved offers stay compact and never claim a live Steam comparison.
  await expect(card).toHaveClass("deal-row");
  await expect(card.locator(".steam-line")).toHaveCount(0);
  await expect(page.locator(".price-radar")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Load more deals" }),
  ).toHaveCount(0);
});

test("Deals shows Steam specials during a store outage and keeps the selected stores", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const offers = deals.slice(1, 2).map((deal) => ({
    ...deal,
    title: "Steam special",
    source: "steam" as const,
    storeId: "1",
    url: "https://store.steampowered.com/app/1001/",
    cheapestPrice: 9.99,
    normalPrice: 19.99,
    savingsPercent: 50,
  }));
  await mockDealResults(page, offers, {}, true, { coverage: "steam" });
  await page.goto("/deals?stores=25");
  const note = page.getByRole("note").filter({
    hasText: "Other stores are unreachable.",
  });
  await expect(note).toBeVisible();
  await expect(page.locator(".store-picker-static")).toBeVisible();
  await expect(page).toHaveURL(/stores=25/);
  await expect(page.locator(".store-picker")).toHaveCount(0);
  await expect(page.locator(".deals-stat-coverage")).toHaveCount(0);
  await expect(page.locator(".deal-ledger-header")).toHaveText("Steam price");
  await expect(
    page.locator(
      ".price-radar, .deals-radar-space, .deal-saved-tag, .deal-steam-result",
    ),
  ).toHaveCount(0);
  const row = page.getByTestId("deal-card");
  await expect(row.locator(".deal-price")).toHaveText("$9.99");
  await expect(row.locator(".deal-sale-meta s")).toContainText("$19.99");
  await expect(row.locator(".discount-label")).toHaveText("−50%");
  const buy = row.getByRole("link", {
    name: "Buy Steam special at Steam (opens store)",
  });
  await expect(buy.locator(".deal-buy-full")).toHaveText("Buy at Steam");
  await expect(buy).toHaveAttribute("href", offers[0]?.url ?? "");
  const retry = page.waitForRequest((request) =>
    request.url().includes("backlog.searchDeals"),
  );
  await note.getByRole("button", { name: "Try again" }).click();
  await retry;
});

test("Deals runs the next check its banner announces, even with no offers", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const pausedUntil = now + 15 * 60_000;
  await mockDealResults(page, [], {}, true, {
    coverage: "steam",
    pausedUntil,
  });
  let searches = 0;
  page.on("request", (request) => {
    if (request.url().includes("backlog.searchDeals")) searches += 1;
  });
  await page.goto("/deals?q=nothing-here");
  await expect(page.getByRole("note")).toContainText("Next check about");
  const before = searches;
  await page.clock.fastForward(15 * 60_000 - 5_000);
  expect(searches).toBe(before);
  await page.clock.fastForward(10_000);
  await expect.poll(() => searches).toBe(before + 1);
});

test("a Steam-only title search counts search results, not sales", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const offers = deals.slice(0, 3).map((deal, index) => ({
    ...deal,
    id: `steam-search-${index}`,
    source: "steam" as const,
    storeId: "1",
    url: `https://store.steampowered.com/app/${deal.steamAppId}/`,
    cheapestPrice: 24.99,
    normalPrice: 24.99,
    savingsPercent: 0,
  }));
  await mockDealResults(page, offers, {}, true, { coverage: "steam" });
  await page.goto("/deals?q=hades");
  const status = page.locator(".deals-fallback-status");
  await expect(status).toContainText("Steam prices");
  await expect(status).toContainText(/\d+ search results?/);
  await expect(status).not.toContainText("on sale");
  await expect(status.getByRole("note")).toContainText(
    "Other stores are unreachable.",
  );
});

test("Deals says when it will next ask paused stores instead of offering a retry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const pausedUntil = Date.now() + 25 * 60_000;
  const offers = deals.slice(0, 3).map((deal, index) => ({
    ...deal,
    id: `steam-sale-${index}`,
    source: "steam" as const,
    storeId: "1",
    url: `https://store.steampowered.com/app/${deal.steamAppId}/`,
    cheapestPrice: 9.99,
    normalPrice: 19.99,
    savingsPercent: 50,
  }));
  await mockDealResults(page, offers, {}, true, {
    coverage: "steam",
    pausedUntil,
  });
  await page.goto("/deals");
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(pausedUntil);
  const status = page.locator(".deals-fallback-status");
  const note = status.getByRole("note");
  await expect(note).toContainText(
    `Other stores are rate-limiting us. Next check about ${time}.`,
  );
  await expect(page.getByRole("button", { name: /^Try again/ })).toHaveCount(0);
  await expect(status).toContainText("Steam sales");
  await expect(
    page.locator(".deals-steam-banner .deals-banner-next"),
  ).toBeHidden();
  // The deepest cuts fill the masthead and link to their rows.
  const cuts = page.locator(".deals-fallback-cuts a");
  // Up to three; this fixture has two offers with a Steam app.
  await expect(cuts).toHaveCount(2);
  await expect(cuts.first()).toHaveAttribute("href", /^#offer-/);
  // Art sits on the ledger's left edge.
  const ledger = await page.locator(".deal-edition-list").first().boundingBox();
  const art = await page
    .locator(".deal-row[data-steam-sale] .deal-row-art")
    .first()
    .boundingBox();
  expect(Math.abs((art?.x ?? 0) - (ledger?.x ?? 0) - 8)).toBeLessThanOrEqual(2);
});

test("wishlist moves stay coherent while saves are slow or fail", async ({
  page,
}) => {
  await page.route("**/api/auth/get-session**", (route) =>
    route.fulfill({ json: signedInSession }),
  );
  // Signed-in browsers always carry the session cookie; the server uses it to
  // decide whether to wait for the session before rendering.
  await page.context().addCookies([sessionCookie]);
  await page.goto("/game/1091500");
  await page.getByRole("button", { name: /Watch the price/ }).click();
  await expect(page.getByTestId("nav-wishlist")).toContainText("1");
  await page.getByTestId("nav-wishlist").click();
  // Hold the next save open until the test releases it.
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/trpc/**upsertBacklogItem**", async (route) => {
    await held;
    await route.fallback();
  });
  await page.getByRole("button", { name: "I own this", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Moved to library" });
  await expect(panel).toContainText("Moving Cyberpunk 2077 to your library…");
  await expect(panel.getByRole("button", { name: "Done" })).toBeDisabled();
  release();
  await expect(panel).toContainText("Cyberpunk 2077 moved to your library.");
  await expect(panel.getByRole("button", { name: "Done" })).toBeEnabled();
  await page.unroute("**/api/trpc/**upsertBacklogItem**");
  // Two overlapping purchase-detail saves: nothing settles until both finish.
  const gates: (() => void)[] = [];
  await page.route("**/api/trpc/**upsertBacklogItem**", async (route) => {
    await new Promise<void>((resolve) => gates.push(resolve));
    await route.fallback();
  });
  await panel
    .getByLabel("Store Cyberpunk 2077 was bought from", { exact: true })
    .selectOption("gog");
  await panel
    .getByLabel("Launcher Cyberpunk 2077 plays on", { exact: true })
    .selectOption("steam");
  // Writes are serialized, so the second request starts after the first.
  await expect.poll(() => gates.length).toBe(1);
  await expect(panel.getByText("Saving…")).toBeVisible();
  gates[0]?.();
  await expect.poll(() => gates.length).toBe(2);
  // The first finished, but the second is still outstanding.
  await expect(panel.getByText("Saving…")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Done" })).toBeDisabled();
  await expect(panel.getByRole("button", { name: "Undo" })).toBeDisabled();
  gates[1]?.();
  await expect(panel.locator(".save-status")).toContainText("Saved");
  await expect(panel.getByRole("button", { name: "Done" })).toBeEnabled();
  await page.unroute("**/api/trpc/**upsertBacklogItem**");
  // A failed purchase-detail save stays visible.
  await page.route("**/api/trpc/**upsertBacklogItem**", (route) =>
    route.fulfill({ status: 500, body: "{}" }),
  );
  await panel
    .getByLabel("Amount paid for Cyberpunk 2077", { exact: true })
    .fill("5");
  await panel
    .getByLabel("Amount paid for Cyberpunk 2077", { exact: true })
    .press("Tab");
  await expect(
    panel.getByText("Couldn’t save the amount paid. Try changing it again."),
  ).toBeVisible();
  await page.unroute("**/api/trpc/**upsertBacklogItem**");
  // A failed store write followed by a successful launcher write must not
  // announce "Saved"; retrying the store clears its error.
  let calls = 0;
  await page.route("**/api/trpc/**upsertBacklogItem**", async (route) => {
    calls += 1;
    if (calls === 1) await route.fulfill({ status: 500, body: "{}" });
    else await route.fallback();
  });
  await panel
    .getByLabel("Store Cyberpunk 2077 was bought from", { exact: true })
    .selectOption("humble");
  await panel
    .getByLabel("Launcher Cyberpunk 2077 plays on", { exact: true })
    .selectOption("gog");
  await expect.poll(() => calls).toBe(2);
  await expect(
    panel.getByText(
      "Couldn’t save the amount paid and store. Try changing them again.",
    ),
  ).toBeVisible();
  await expect(panel.locator(".save-status-text.is-saved")).toHaveCount(0);
  await panel
    .getByLabel("Store Cyberpunk 2077 was bought from", { exact: true })
    .selectOption("fanatical");
  await expect(
    panel.getByText("Couldn’t save the amount paid. Try changing it again."),
  ).toBeVisible();
  await panel
    .getByLabel("Amount paid for Cyberpunk 2077", { exact: true })
    .fill("6");
  await panel
    .getByLabel("Amount paid for Cyberpunk 2077", { exact: true })
    .press("Tab");
  await expect(panel.getByRole("alert")).toHaveCount(0);
  // The confirmation names what was stored.
  await expect(panel.locator(".save-status")).toContainText(
    "Saved: Paid $6.00",
  );
  await page.unroute("**/api/trpc/**upsertBacklogItem**");
  // Undo returns the card and puts focus back on its button.
  await panel.getByRole("button", { name: "Undo" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('[data-own-button="1091500"]')).toBeFocused();
  // Moving the last wishlist game and closing the panel keeps focus on the
  // results region, which stays mounted for the empty state.
  await page.getByRole("button", { name: "I own this", exact: true }).click();
  await expect(panel).toContainText("Cyberpunk 2077 moved to your library.");
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Your wishlist is empty.")).toBeVisible();
  await expect(page.locator("main [tabindex='-1']").first()).toBeFocused();
  // The forced 500 above is expected; clear it from the error log.
  browserErrors.get(page)?.splice(0);
});

test("patch notes reader shows the overview, opens changes and adds an AI summary", async ({
  page,
}) => {
  await page.setViewportSize({ width: 840, height: 900 });
  await page.goto("/patch/553850/1847920302234123");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("7.2.2");
  const glance = page.getByRole("region", { name: "Patch at a glance" });
  await expect(glance.locator(".patch-legend")).toContainText("1 nerf change");
  await expect(glance.locator(".patch-legend")).toContainText("2 buff changes");
  await expect(glance.locator(".glance-caption")).toContainText(
    "sorted automatically from the notes",
  );
  await expect(page.locator("#change-0-0")).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Full patch notes" }),
  ).toHaveAttribute("aria-selected", "true");
  const firstChange = page.locator(".patch-changes li").first();
  await expect(firstChange).toBeVisible();
  expect(
    await firstChange.evaluate(
      (element) => element.getBoundingClientRect().top + window.scrollY,
    ),
  ).toBeLessThan(800);
  const browse = page.locator(".patch-browse");
  await expect(browse).not.toHaveAttribute("open", "");
  await browse.getByText("Browse by hero / item", { exact: true }).click();
  await expect(
    browse.getByRole("heading", { name: /Mostly buffed/ }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Quick read" }).click();
  await expect(
    page.getByText(/2 buffs, 1 nerf, and 1 fix across/),
  ).toBeVisible();
  // A tile jumps to that change in the full notes.
  await browse.getByRole("button", { name: "AMW-20 APEX" }).click();
  await expect(
    page.getByRole("tab", { name: "Full patch notes" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#change-0-0")).toBeFocused();
  await expect(page.locator("#change-0-0")).toContainText(
    "Decreased caliber from 60 to 20",
  );
  const comparison = page.locator("#change-0-0 .patch-change-values");
  await expect(comparison).toHaveText("60 → 20");
  await expect(comparison).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(comparison).toBeHidden();
  await expect(firstChange.locator(".patch-change-text")).toHaveText(
    "Decreased caliber from 60 to 20",
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(comparison).toBeVisible();
  await page.setViewportSize({ width: 840, height: 900 });
  // Premium preview: the AI summary is requested on demand.
  await page.getByRole("tab", { name: "Quick read" }).click();
  await page.getByRole("button", { name: "Summarize this patch" }).click();
  await expect(
    page.getByText(
      "A small balance patch that makes two Stratagems hit harder.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Sorted by AI summary")).toBeVisible();
});

for (const width of [390, 1440]) {
  test(`patch heroes keep readable dark surfaces in light theme at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => localStorage.setItem("theme-mode", "light"));
    for (const appId of [1422450, 553850]) {
      await page.goto(`/patch/${appId}/1847920302234123`);
      await expect(page.locator("html")).toHaveClass(/light/);
      const hero = page.locator(".patch-hero");
      await expect(hero).toBeVisible();
      // Compact on phones (160px), 168px from the small breakpoint up.
      await expect(hero).toHaveCSS(
        "min-height",
        width < 640 ? "160px" : "168px",
      );
      await expect(hero).toHaveCSS("background-color", "rgb(18, 20, 17)");
      await expect(hero.locator("h1")).toHaveCSS("color", "rgb(242, 244, 235)");
      await expect(hero.locator(".patch-meta")).toHaveCSS(
        "color",
        "rgb(195, 201, 186)",
      );
      await expect(hero.getByRole("link", { name: "Read on Steam" })).toHaveCSS(
        "color",
        "rgb(242, 244, 235)",
      );
      const layers = await hero.evaluate((element) => {
        const art = element.querySelector(".patch-hero-art");
        return {
          art: art ? Number(getComputedStyle(art).zIndex) : 0,
          gradient: Number(getComputedStyle(element, "::before").zIndex),
        };
      });
      expect(layers.gradient).toBeGreaterThan(layers.art);
      expect(layers.gradient).toBeLessThan(0);
    }
  });
}

test("patch reader shows compact Deadlock values and a chip for every change", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/patch/1422450/1847920302234123");
  const rows = page.locator(".patch-changes li");
  await expect(rows).toHaveCount(4);
  await expect(rows.locator(".change-kind")).toHaveCount(4);

  const scorn = rows.filter({ hasText: "Scorn - Heal" });
  await expect(scorn.locator(".patch-change-values")).toHaveText("1.2x → 1.3x");
  await expect(scorn.locator(".patch-change-values")).toBeVisible();

  const sandBlast = rows.filter({ hasText: "Sand Blast" });
  await expect(sandBlast.locator(".patch-change-values")).toHaveCount(0);
  await expect(sandBlast.locator(".change-kind")).toHaveText("↻Change");

  const daggers = rows.filter({ hasText: "Radiant Daggers" });
  await expect(daggers.locator(".patch-change-values")).toHaveText("30m → 25m");
  await expect(daggers.locator(".patch-change-text")).toContainText(
    "(moved to T2)",
  );

  const terrors = rows.filter({ hasText: "Lurking Terrors" });
  await expect(terrors.locator(".change-kind")).toHaveAttribute(
    "data-kind",
    "buff",
  );
  await expect(terrors.locator(".patch-change-values")).toHaveText(
    "2s → 1.75s",
  );
});

test("guest quota failures preserve edits for export even after sample metadata changes", async ({
  page,
}) => {
  await page.goto("/library");
  await expect(page.getByTestId("library-card")).toHaveCount(3);
  await page.evaluate(() => {
    // Called below with an explicit `this`, so the unbound reference is safe.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "backlog-guest-v1")
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      original.call(this, key, value);
    };
  });
  const card = page
    .getByTestId("library-card")
    .filter({ hasText: "Cyberpunk 2077" });
  await card.getByRole("button", { name: "Completed", exact: true }).click();
  await expect(
    card.getByRole("button", { name: "Completed", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("alert").filter({ hasText: "Export a backup" }),
  ).toContainText("Export a backup");
  const downloading = page.waitForEvent("download");
  await page.getByTestId("export-json-btn").click();
  const path = await (await downloading).path();
  if (!path) throw new Error("Missing backup download");
  const data = BacklogExportSchema.parse(
    JSON.parse(await readFile(path, "utf8")),
  );
  expect(data.items.find((item) => item.steamAppId === 1091500)).toMatchObject({
    completionStatus: "completed",
  });
  expect(
    data.items.find((item) => item.steamAppId === 1091500)?.amountPaid,
  ).toBeUndefined();
});

test("valid backup server failures offer retry without blaming the file", async ({
  page,
}) => {
  await page.route("**/api/auth/get-session**", (route) =>
    route.fulfill({ json: signedInSession }),
  );
  // Signed-in browsers always carry the session cookie; the server uses it to
  // decide whether to wait for the session before rendering.
  await page.context().addCookies([sessionCookie]);
  await page.goto("/library");
  await expect(page.getByTestId("library-card")).toHaveCount(1);
  await page.route("**/api/trpc/**importBacklogJson**", (route) =>
    route.fulfill({ status: 500, body: "{}" }),
  );
  const file = {
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  };
  await page.getByLabel("Import JSON", { exact: true }).setInputFiles(file);
  await expect(page.locator(".backup-panel").getByRole("status")).toContainText(
    "Your file is valid",
  );
  await page.unroute("**/api/trpc/**importBacklogJson**");
  await page.getByLabel("Import JSON", { exact: true }).setInputFiles(file);
  await expect(page.locator(".backup-panel").getByRole("status")).toHaveText(
    "Backup restored.",
  );
  browserErrors.get(page)?.splice(0);
});

for (const width of [390, 1440]) {
  test(`core routes fit ${width}px and search supports keyboard dismissal`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    for (const route of [
      "/",
      "/deals",
      "/library",
      "/wishlist",
      "/updates",
      "/game/1091500",
      "/patch/553850/1847920302234123",
    ]) {
      await page.goto(route);
      await expect(page.locator("main h1")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Add game", exact: true }).first(),
      ).toBeEnabled();
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        )
        .toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(
          `${route.replaceAll("/", "_") || "home"}.png`,
        ),
        fullPage: true,
        caret: "initial",
      });
    }
    // Discord is the only provider here (as on CI): the header still names
    // it and keeps it on screen. One line "Sign in (Discord)" overflowed 390px.
    await expect(
      page.getByRole("button", { name: "Sign in with Discord", exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await page
      .getByRole("button", { name: "Add game", exact: true })
      .first()
      .click();
    await expect(
      page.getByRole("dialog").getByLabel("Search games"),
    ).toBeFocused();
    await page.getByRole("dialog").getByLabel("Search games").fill("Dota");
    await expect(
      page.getByRole("dialog").getByText("Dota 2", { exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("search.png"),
      caret: "initial",
    });
    const search = page.getByRole("dialog").getByLabel("Search games");
    await search.press("Control+k");
    await expect(search).toHaveValue("Dota");
    await search.fill("D");
    await expect(page.getByText("Type at least two characters.")).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add game", exact: true }).first(),
    ).toBeFocused();
  });
}

test("Riot games can be added, run in the Riot Client and link to Riot's notes", async ({
  page,
}) => {
  await page.goto("/library");
  await page.getByRole("button", { name: "Add game" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Search games").fill("lol");
  const result = dialog.getByRole("listitem").filter({
    has: page.getByText("League of Legends", { exact: true }),
  });
  await expect(result.getByText(/Free to play · Riot Client/)).toBeVisible();
  // Free games have no price to watch.
  await expect(
    result.getByRole("button", { name: /^Wishlist: add League of Legends/ }),
  ).toHaveCount(0);
  await result
    .getByRole("button", {
      name: "I own it: add League of Legends to library",
      exact: true,
    })
    .click();
  await expect(dialog.getByText("Added to your library")).toBeVisible();
  const prompt = dialog.locator(".own-prompt");
  await expect(prompt.getByText("Riot Client", { exact: true })).toBeVisible();
  await expect(prompt.getByRole("combobox", { name: /^Launcher/ })).toHaveCount(
    0,
  );
  await expect(prompt.locator('a[href^="steam://"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  const card = page.getByTestId("library-card").filter({
    has: page.getByRole("heading", { name: "League of Legends", exact: true }),
  });
  await expect(card.locator(".purchase-line > span")).toHaveText(
    /^Riot Client · /,
  );

  const riot = riotGame(2_000_000_001);
  await page.goto("/game/2000000001");
  await expect(page.locator(".hub-price")).toHaveText("Free");
  await expect(page.getByText("Plays on Riot Client.")).toBeVisible();
  const editor = page.getByRole("region", { name: "Your backlog status" });
  await expect(editor.getByText("Riot Client", { exact: true })).toBeVisible();
  await expect(editor.getByRole("combobox", { name: "Plays on" })).toHaveCount(
    0,
  );
  await expect(page.getByTestId("launch-game-btn")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /^League of Legends site/ }),
  ).toHaveAttribute("href", riot?.site ?? "");
  const read = page.getByRole("link", { name: /^Read on Riot Games/ }).first();
  await expect(read).toHaveAttribute(
    "href",
    /^https:\/\/www\.leagueoflegends\.com\//,
  );
  await expect(page.getByText("Include community and press posts")).toHaveCount(
    0,
  );
});

test("imported Riot wishlist entries follow updates without price targets or Steam launches", async ({
  page,
}) => {
  await page.goto("/library");
  await page.getByRole("button", { name: "Clear sample games" }).click();
  await expect(page.getByText("Showing sample games.")).toHaveCount(0);
  const valorantBackup: Backup = {
    ...backup,
    items: [
      {
        steamAppId: 2_000_000_002,
        title: "VALORANT",
        isOwned: false,
        targetPrice: 5,
        platform: "steam",
      },
    ],
  };
  await page.getByLabel("Import JSON", { exact: true }).setInputFiles({
    name: "valorant.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(valorantBackup)),
  });
  await expect(page.locator(".backup-panel").getByRole("status")).toHaveText(
    "Backup restored.",
  );

  // Record price queries for Riot IDs only. A batch can mix Steam price
  // queries with the Riot game's (allowed) news query.
  const priceRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/trpc/")) return;
    const procedures = url.pathname.replace("/api/trpc/", "").split(",");
    const inputs = JSON.parse(url.searchParams.get("input") ?? "{}") as Record<
      string,
      { json?: { steamAppId?: number } }
    >;
    procedures.forEach((procedure, index) => {
      const id = inputs[String(index)]?.json?.steamAppId;
      if (procedure === "backlog.getGamePrices" && id && id >= 2_000_000_000)
        priceRequests.push(`${procedure}:${id}`);
    });
  });
  await page.getByTestId("nav-home").click();
  const alerts = page
    .locator(".metric-card")
    .filter({ hasText: "Price alerts" });
  await expect(alerts.getByRole("link")).toHaveText("0");
  await expect(alerts).not.toContainText("couldn’t be checked");
  await page.getByTestId("nav-updates").click();
  await expect(
    page.getByRole("button", { name: "VALORANT", exact: true }),
  ).toBeVisible();

  await page.goto("/wishlist");
  const card = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "VALORANT", exact: true }),
  });
  await expect(
    card.getByText("Free to play · Riot Client", { exact: true }),
  ).toBeVisible();
  await expect(
    card.getByText("Following updates", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Check prices now" }),
  ).toHaveCount(0);
  await expect(page.getByLabel(/^Target price/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /target price/i })).toHaveCount(
    0,
  );
  expect(priceRequests).toEqual([]);
  await expect(page.locator('a[href^="steam://"]')).toHaveCount(0);

  await card.getByRole("link", { name: "VALORANT", exact: true }).click();
  await expect(page).toHaveURL(/\/game\/2000000002$/);
  const editor = page.getByRole("region", { name: "Your backlog status" });
  const following = editor.getByRole("button", {
    name: /^Following/,
    pressed: true,
  });
  await expect(following).toBeVisible();
  await expect(editor.getByText("Watch the price")).toHaveCount(0);
  await expect(page.getByLabel(/^Target price/)).toHaveCount(0);
  await expect(page.locator('a[href^="steam://"]')).toHaveCount(0);

  await editor.getByRole("link", { name: "Open your wishlist" }).click();
  await card.getByRole("button", { name: "Add to library" }).click();
  const moved = page.getByRole("complementary", { name: "Moved to library" });
  await expect(moved.getByRole("status")).toHaveText(
    "VALORANT moved to your library.",
  );
  await expect(moved.getByRole("combobox")).toHaveCount(0);
  await expect(card).toHaveCount(0);

  await page.goto("/game/2000000002");
  await expect(page.getByText("Plays on Riot Client.")).toBeVisible();
  await expect(editor.getByText("Riot Client", { exact: true })).toBeVisible();
  await expect(editor.getByRole("combobox", { name: "Plays on" })).toHaveCount(
    0,
  );
  await expect(page.getByTestId("launch-game-btn")).toHaveCount(0);
  await expect(page.locator('a[href^="steam://"]')).toHaveCount(0);
  await expect(editor.getByText("Move to wishlist")).toHaveCount(0);
  await editor.getByRole("button", { name: /^Follow updates/ }).click();
  await expect(following).toBeVisible();
  await expect(page.getByLabel(/^Target price/)).toHaveCount(0);

  // The import's Steam override survives membership edits, including Add Game.
  await page
    .getByRole("button", { name: "Add game", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Search games").fill("valorant");
  await dialog
    .getByRole("button", { name: "I own it: add VALORANT to library" })
    .click();
  const prompt = dialog.locator(".own-prompt");
  await expect(prompt.getByText("Riot Client", { exact: true })).toBeVisible();
  await expect(prompt.getByRole("combobox", { name: /^Launcher/ })).toHaveCount(
    0,
  );
  await expect(prompt.locator('a[href^="steam://"]')).toHaveCount(0);
  await prompt.getByLabel("Amount paid for VALORANT").fill("0");
  await prompt.getByLabel("Amount paid for VALORANT").blur();
  await expect(prompt.getByRole("status")).toContainText("Saved: Got it free");
  await expect(prompt.getByRole("status")).not.toContainText("Steam");
  await page.keyboard.press("Escape");

  await page.getByTestId("nav-library").click();
  const libraryGame = page.getByTestId("library-card");
  await expect(libraryGame).toHaveCount(1);
  await libraryGame
    .getByRole("button", { name: "Edit purchase details for VALORANT" })
    .click();
  await expect(
    libraryGame.getByText("Riot Client", { exact: true }),
  ).toBeVisible();
  await expect(
    libraryGame.getByRole("combobox", { name: /^Launcher/ }),
  ).toHaveCount(0);
  await expect(libraryGame.locator('a[href^="steam://"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Table", exact: true }).click();
  await expect(
    libraryGame.getByRole("cell", { name: "Riot Client", exact: true }),
  ).toBeVisible();
  await expect(
    libraryGame.getByRole("button", { name: /edit launcher/i }),
  ).toHaveCount(0);
  await expect(
    libraryGame.getByRole("combobox", { name: /^Launcher/ }),
  ).toHaveCount(0);
  await expect(libraryGame.locator('a[href^="steam://"]')).toHaveCount(0);
});

test("a long account name leaves every navigation link reachable", async ({
  page,
}) => {
  await page.context().addCookies([sessionCookie]);
  await page.addInitScript(() => {
    window.__TAURI__ = { core: { invoke: () => Promise.resolve() } };
  });
  const name = "LongPlayerName".repeat(5);
  await page.route("**/api/auth/get-session**", (route) =>
    route.fulfill({
      json: { ...signedInSession, user: { ...signedInSession.user, name } },
    }),
  );
  await page.goto("/library");
  await expect(page.locator(".nav-user")).toHaveText(name);
  for (const width of [1024, 1200, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.getByRole("button", { name: "Sign out" })).toBeInViewport(
      { ratio: 1 },
    );
    const updates = page.getByTestId("nav-updates");
    await updates.click({ trial: true });
    const link = await updates.boundingBox();
    const badge = await page.locator(".companion-badge").boundingBox();
    if (!link || !badge) throw new Error("Missing desktop navigation");
    expect(link.x + link.width).toBeLessThanOrEqual(badge.x);
  }
});

test("phone collection searches recover from long queries without losing focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/library?status=completed");
  const filters = page.getByRole("group", { name: "Filter by status" });
  const completed = filters.getByRole("button", { name: /Completed/ });
  await expect(completed).toHaveAttribute("aria-pressed", "true");
  await expect(completed).toBeInViewport({ ratio: 1 });

  for (const collection of ["library", "wishlist"]) {
    if (collection === "wishlist") await page.goto("/wishlist");
    const search = page.getByLabel(`Find in your ${collection}`, {
      exact: true,
    });
    await search.fill("x".repeat(100));
    const reset = page.getByRole("button", { name: "Show all games" });
    await expect(reset).toBeVisible();
    const empty = page.locator(".empty-state").filter({ has: reset });
    expect(await empty.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await reset.click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await expect(reset).toHaveCount(0);
  }
});

test("deal filter pickers open one at a time and close on outside click or Escape", async ({
  page,
}) => {
  await page.goto("/deals");
  const stores = page.locator("details.store-picker");
  const more = page.locator("details.more-filters");
  await expect(page.getByTestId("deal-card").first()).toBeVisible();
  await page.locator(".store-picker summary").click();
  await expect(stores).toHaveAttribute("open", "");
  // Opening the other picker closes the first, so the panels never overlap.
  await page.locator(".more-filters summary").click();
  await expect(more).toHaveAttribute("open", "");
  await expect(stores).not.toHaveAttribute("open");
  // A click elsewhere closes it.
  await page.getByRole("heading", { level: 1, name: "Deals" }).click();
  await expect(more).not.toHaveAttribute("open");
  // Escape closes it and returns focus to its button.
  await page.locator(".more-filters summary").click();
  await page.keyboard.press("Escape");
  await expect(more).not.toHaveAttribute("open");
  await expect(page.locator(".more-filters summary")).toBeFocused();
  // Tab stays inside an open picker until focus crosses its boundary.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(more).toHaveAttribute("open", "");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(stores.locator("summary")).toBeFocused();
  await expect(more).not.toHaveAttribute("open");
});

test("Home price watch expires while the tab stays online", async ({
  page,
}) => {
  priceFixtureTimes.set(page, Date.parse("2026-11-19T12:00:00Z"));
  await page.clock.install({ time: new Date("2026-11-19T12:00:00Z") });
  await page.goto("/");

  const watch = page.locator(".watch-row").filter({ hasText: "Helldivers 2" });
  await expect(watch.getByText("$5.00 less than Steam")).toBeVisible();
  await expect(watch.locator('[data-alert-state="TARGET_MET"]')).toBeVisible();

  await page.clock.fastForward("06:00");

  expect(await page.evaluate(() => navigator.onLine)).toBe(true);
  await expect(watch.getByText(/^Last checked /)).toBeVisible();
  await expect(watch).not.toContainText("less than Steam");
  await expect(watch.locator('[data-alert-state="UNKNOWN"]')).toBeVisible();
});

test("Deals shows one row per edition however stores spell it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const titles = [
    ["Back 4 Blood Deluxe", 7.99],
    ["Back 4 Blood: Deluxe Edition", 9],
    ["Back 4 Blood Ultimate", 8.88],
    ["Back 4 Blood: Ultimate Edition", 10],
    ["Hogwarts Legacy: Deluxe Edition", 6.19],
    ["Hogwarts Legacy: Digital Deluxe Edition", 7],
  ] as const;
  const base = deals[11];
  if (!base) throw new Error("Missing deal fixture");
  const offers = titles.map(([title, cheapestPrice], index) => ({
    ...base,
    id: `edition-${index}`,
    steamAppId: null,
    title,
    cheapestPrice,
    storeId: index % 2 ? "8" : "7",
    url: `https://example.com/edition-${index}`,
  }));
  await mockDealResults(page, offers, {});
  await page.goto("/deals");
  const cards = page.getByTestId("deal-card");
  await expect(cards).toHaveCount(3);
  // The cheapest offer leads each edition and counts the other store.
  for (const title of [
    "Hogwarts Legacy: Deluxe Edition",
    "Back 4 Blood Deluxe",
    "Back 4 Blood Ultimate",
  ])
    await expect(
      cards.filter({ has: page.getByRole("heading", { name: title }) }),
    ).toHaveCount(1);
  for (const card of await cards.all())
    await expect(card).toContainText("+1 store");
});

function watchPriceReads(id: number, offersAt: number, steamAt: number) {
  const prices = fixturePrices(id, Math.min(offersAt, steamAt));
  return {
    ...prices,
    currentPrice: 4.99,
    historicalLow: 4.99,
    steamPrice: 99.99,
    offersCheckedAt: new Date(offersAt).toISOString(),
    steamCheckedAt: new Date(steamAt).toISOString(),
    deals: [
      {
        ...prices.deals[0],
        storeID: "7",
        dealID: "retailer",
        price: 4.99,
        retailPrice: 99.99,
        savings: 95,
        url: "https://example.com/retailer",
      },
      {
        ...prices.deals[0],
        storeID: "1",
        dealID: "steam",
        price: 99.99,
        retailPrice: 99.99,
        savings: 0,
        url: "https://store.steampowered.com/app/553850/",
      },
    ],
  };
}

for (const path of ["/", "/wishlist", "/game/553850"]) {
  for (const staleRead of ["both", "steam", "offers"] as const) {
    test(`${path} suppresses Steam savings with a nine-minute-old ${staleRead} read`, async ({
      page,
    }) => {
      const now = Date.now();
      await page.clock.setFixedTime(new Date(now));
      priceFixtureOverrides.set(page, (id) =>
        watchPriceReads(
          id,
          staleRead === "steam" ? now : now - 9 * 60_000,
          staleRead === "offers" ? now : now - 9 * 60_000,
        ),
      );
      await page.goto(path);
      const region =
        path === "/"
          ? page.locator(".watch-row").filter({ hasText: "Helldivers 2" })
          : path === "/wishlist"
            ? page.locator(".watch-card").filter({ hasText: "Helldivers 2" })
            : page.locator("main");
      await expect(
        region.locator(
          path.startsWith("/game/")
            ? ".hub-price"
            : path === "/"
              ? ".watch-row-price strong"
              : ".watch-current-price",
        ),
      ).toHaveText("$4.99");
      await expect(region).not.toContainText("less than Steam");
      await expect(region.locator(".store-saving")).toHaveCount(0);
      if (staleRead !== "steam") {
        await expect(
          region.getByText("Last checked 9 min ago", { exact: true }),
        ).toBeVisible();
        await expect(
          region.locator(
            '[data-alert-state="TARGET_MET"], [data-alert-state="ALL_TIME_LOW"]',
          ),
        ).toHaveCount(0);
        await expect(region).not.toContainText("under your target");
        await expect(region).not.toContainText("Lowest ever");
      }
    });
  }
}

for (const path of ["/wishlist", "/game/553850"]) {
  test(`${path} re-checks a price when its upstream read ages out`, async ({
    page,
  }) => {
    const now = Date.now();
    const later = now + 5 * 60_000 + 5000;
    await page.clock.install({ time: new Date(now) });
    let checks = 0;
    let expired = false;
    priceFixtureOverrides.set(page, (id) => {
      if (id !== 553850) return watchPriceReads(id, now, now);
      checks += 1;
      // Answers after expiry come from a new upstream read.
      return expired
        ? watchPriceReads(id, later, later)
        : watchPriceReads(id, now, now);
    });
    await page.goto(path);
    const region =
      path === "/wishlist"
        ? page.locator(".watch-card").filter({ hasText: "Helldivers 2" })
        : page.locator("main");
    await expect(region).toContainText("$95.00 less than Steam");
    const initialChecks = checks;
    // The re-check is scheduled from when the answer arrived, a moment
    // after the read time.
    expired = true;
    await page.clock.fastForward(5 * 60_000 + 5000);
    await expect.poll(() => checks).toBeGreaterThan(initialChecks);
    await expect(region).toContainText("$95.00 less than Steam");
    await expect(page.locator("main")).not.toContainText(
      /Couldn’t reach the stores|Prices unavailable|couldn’t be checked/,
    );
  });

  test(`${path} shows an aged read as last checked, never as an outage`, async ({
    page,
  }) => {
    const now = Date.now();
    await page.clock.install({ time: new Date(now) });
    priceFixtureOverrides.set(page, (id) => watchPriceReads(id, now, now));
    await page.goto(path);
    const region =
      path === "/wishlist"
        ? page.locator(".watch-card").filter({ hasText: "Helldivers 2" })
        : page.locator("main");
    await expect(region).toContainText("$95.00 less than Steam");
    await page.clock.fastForward(5 * 60_000 + 1000);
    await expect(
      region.getByText("Last checked 5 min ago", { exact: true }),
    ).toBeVisible();
    await expect(region).not.toContainText("less than Steam");
    await expect(region.locator(".store-saving")).toHaveCount(0);
    await expect(
      region.locator(
        '[data-alert-state="TARGET_MET"], [data-alert-state="ALL_TIME_LOW"]',
      ),
    ).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(
      /Couldn’t reach the stores|Prices unavailable|couldn’t be checked/,
    );
  });
}

for (const signedIn of [false, true]) {
  test(`${signedIn ? "account" : "guest"} legacy edition watch waits for base-game target confirmation and persists it`, async ({
    page,
  }) => {
    const legacy = {
      steamAppId: 424243,
      title: "Example Deluxe Edition",
      isOwned: false,
      targetPrice: 10,
    };
    wishlistHistoryFixtures.set(page, [
      { ago: 3, price: 12, storeId: "1" },
      { ago: 2, price: 10, storeId: "1" },
    ]);
    priceFixtureOverrides.set(page, (id) =>
      id === legacy.steamAppId
        ? { ...watchPriceReads(id, Date.now(), Date.now()), title: "Example" }
        : fixturePrices(id),
    );
    if (signedIn) {
      accountSeedFixtures.set(page, [
        legacy,
        { steamAppId: 1145360, title: "Hades", isOwned: false },
      ]);
      await page.context().addCookies([sessionCookie]);
      await page.route("**/api/auth/get-session**", (route) =>
        route.fulfill({ json: signedInSession }),
      );
    } else {
      await page.addInitScript((item) => {
        if (!localStorage.getItem("backlog-guest-v1"))
          localStorage.setItem(
            "backlog-guest-v1",
            JSON.stringify({
              version: 1,
              exportedAt: "2026-12-01T12:00:00.000Z",
              items: [item],
            }),
          );
      }, legacy);
    }
    await page.goto("/wishlist");
    const example = page.getByRole("heading", { name: "Example", exact: true });
    const card = page.locator(".watch-card").filter({ has: example });
    await expect(
      card.getByRole("heading", { name: "Example", exact: true }),
    ).toBeVisible();
    await expect(card).toContainText(
      "Target set for Example Deluxe Edition · tracking base game",
    );
    await expect(card.locator('[data-alert-state="WAIT"]')).toBeVisible();
    await expect(
      card.locator(
        '[data-alert-state="TARGET_MET"], [data-alert-state="ALL_TIME_LOW"]',
      ),
    ).toHaveCount(0);
    await expect(card).not.toContainText("under your target");
    const gauge = page.getByRole("group", { name: "Price watch" });
    await expect(gauge.locator(".target-cells-now")).toBeVisible();
    if (signedIn) {
      const picker = gauge.getByRole("combobox", { name: "Game" });
      await expect(picker).toHaveValue("424243");
      await expect(picker.locator("option:checked")).toHaveText("Example");
    } else {
      await expect(gauge.locator(".target-cells-title")).toHaveText("Example");
    }
    await expect(gauge).not.toContainText("Example Deluxe Edition");
    await expect(gauge).not.toContainText(
      /at your price|above (your )?target/i,
    );
    await expect(gauge.getByRole("slider")).toHaveCount(0);
    await page.getByTestId("nav-home").click();
    const row = page.locator(".watch-row").filter({ has: example });
    await expect(
      row.getByRole("heading", { name: "Example", exact: true }),
    ).toBeVisible();
    await expect(row.locator('[data-alert-state="WAIT"]')).toBeVisible();
    if (!signedIn) await page.getByTestId("nav-wishlist").click();
    await (signedIn ? row : card)
      .getByRole("button", { name: "Keep target for base game", exact: true })
      .click();
    if (!signedIn) await page.getByTestId("nav-home").click();
    await expect(row.locator('[data-alert-state="TARGET_MET"]')).toBeVisible();
    await expect(
      row.getByRole("button", {
        name: "Keep target for base game",
        exact: true,
      }),
    ).toHaveCount(0);
    // A reload proves both browser storage and the signed-in update mutation persist the title.
    await page.reload();
    await expect(
      row.getByRole("heading", { name: "Example", exact: true }),
    ).toBeVisible();
    await expect(row.locator('[data-alert-state="TARGET_MET"]')).toBeVisible();
    await page.getByTestId("nav-wishlist").click();
    await expect(
      card.getByRole("heading", { name: "Example", exact: true }),
    ).toBeVisible();
    await expect(card.locator('[data-alert-state="TARGET_MET"]')).toBeVisible();
    await expect(
      card.locator('[data-field="target"] .watch-secondary-value'),
    ).toHaveText("$10.00");
    await expect(gauge.getByRole("slider")).toHaveAttribute(
      "aria-valuenow",
      "10",
    );
    await expect(gauge.getByText("Target $10.00")).toBeVisible();
    await expect(
      gauge.getByText("At your price", { exact: true }),
    ).toBeVisible();
    await expect(card).not.toContainText(
      "Target set for Example Deluxe Edition",
    );
    if (!signedIn) {
      const saved = await page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem("backlog-guest-v1") ?? "null",
          ) as unknown,
      );
      expect(saved).toMatchObject({
        items: [{ steamAppId: 424243, title: "Example", targetPrice: 10 }],
      });
    }
  });
}

for (const ambiguousAlias of [false, true]) {
  test(`Deals keeps confirmed packages separate${ambiguousAlias ? " from an ambiguous alias" : ""}`, async ({
    page,
  }) => {
    const base = deals[11];
    if (!base) throw new Error("Missing deal fixture");
    const offers = [
      "Example Deluxe Edition",
      "Example Digital Deluxe Edition",
    ].map((title, index) => ({
      ...base,
      id: `package-${index}`,
      title,
      steamAppId: null,
      storeId: index === 0 ? "7" : "8",
      steamLookupStatus: "matched" as const,
      steamMatch: {
        steamAppId: 424243,
        matchedBy: "edition-package" as const,
        packageId: 1001 + index,
        baseTitle: "Example",
        quote: steamQuote(59.99 + index * 10),
      },
    }));
    await mockDealResults(
      page,
      ambiguousAlias
        ? [
            ...offers,
            {
              ...base,
              id: "title-only",
              title: "Example Deluxe",
              steamAppId: null,
              storeId: "25",
              cheapestPrice: 1,
            },
          ]
        : offers,
      {},
    );
    await page.goto("/deals?sort=title");
    const rows = page.getByTestId("deal-card");
    await expect(rows).toHaveCount(ambiguousAlias ? 3 : 2);
    for (const [index, title] of [
      "Example Deluxe Edition",
      "Example Digital Deluxe Edition",
    ].entries()) {
      const row = rows.filter({
        has: page.getByRole("heading", { name: title, exact: true }),
      });
      await expect(row).toHaveAttribute("data-deal-key", `pkg-${1001 + index}`);
      await expect(row).not.toContainText("+1 store");
      await expect(row.locator(".deal-steam-amount")).toContainText(
        index === 0 ? "$59.99" : "$69.99",
      );
    }
    if (ambiguousAlias)
      await expect(
        rows
          .filter({
            has: page.getByRole("heading", {
              name: "Example Deluxe",
              exact: true,
            }),
          })
          .locator(".deal-status-full"),
      ).toHaveText("No Steam match");
  });
}

test("Deals merges a cheaper title-only alias into its single confirmed package", async ({
  page,
}) => {
  const base = deals[11];
  if (!base) throw new Error("Missing deal fixture");
  await mockDealResults(
    page,
    [
      {
        ...base,
        id: "confirmed",
        title: "Example Deluxe Edition",
        steamAppId: null,
        storeId: "7",
        cheapestPrice: 20,
        steamMatch: {
          steamAppId: 424243,
          packageId: 1001,
          baseTitle: "Example",
          matchedBy: "edition-package",
          quote: steamQuote(59.99),
        },
      },
      {
        ...base,
        id: "alias",
        title: "Example Digital Deluxe",
        steamAppId: null,
        storeId: "8",
        cheapestPrice: 10,
      },
    ],
    {},
  );
  await page.goto("/deals?sort=title");
  const row = page.getByTestId("deal-card");
  await expect(row).toHaveCount(1);
  await expect(row).toHaveAttribute("data-deal-key", "pkg-1001");
  await expect(row).toContainText("+1 store");
  await expect(row.locator(".deal-price")).toHaveText("$10.00");
  await expect(row.locator(".deal-saving")).toHaveText("save $49.99");
});

for (const width of [768, 840, 1024, 1279, 1280, 1440]) {
  test(`Deals keeps long edition names and Steam statuses readable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const titles = [
      "Warhammer Age of Sigmar: Realms of Ruin Ultimate Edition",
      "LEGO Star Wars: The Skywalker Saga Galactic Edition",
      "Suicide Squad: Kill the Justice League – Deluxe Edition",
    ] as const;
    const offers = deals.slice(2, 5).map((deal, index) => ({
      ...deal,
      title: titles[index] ?? deal.title,
      storeId: "7",
      steamAppId: index === 2 ? null : deal.steamAppId,
      cheapestPrice: 12.25,
      steamMatch:
        index === 0
          ? {
              steamAppId: 1002,
              packageId: 3100,
              baseTitle: "Warhammer Age of Sigmar: Realms of Ruin",
              matchedBy: "edition-package" as const,
              quote: steamQuote(74.99),
            }
          : undefined,
      steamQuote:
        index === 1
          ? { status: "no-price" as const, checkedAt: Date.now() }
          : undefined,
    }));
    await mockDealResults(page, offers, {});
    await page.goto("/deals?sort=title");
    const rows = page.locator(".deal-row");
    await expect(rows.getByRole("heading")).toHaveText([
      titles[1],
      titles[2],
      titles[0],
    ]);
    await expect(page.locator(".deal-uncompared-divider")).toHaveCount(0);
    for (const title of titles.slice(1)) {
      const heading = rows.getByRole("heading", { name: title, exact: true });
      await expect(heading).toHaveAttribute("title", title);
      const titleText = heading.locator(".deal-row-title-text");
      await expect(titleText).toHaveCSS("-webkit-line-clamp", "3");
      await expect(titleText).toHaveCSS("text-wrap-style", "pretty");
      // The whole title fits, edition suffix included, at every width.
      expect(
        await titleText.evaluate(
          (element) => element.scrollHeight <= element.clientHeight + 1,
        ),
      ).toBe(true);
    }
    // The compared-row checks below cover the narrower ledger only.
    if (width >= 1280) return;
    const warhammer = rows.filter({ hasText: titles[0] });
    const comparedHeading = warhammer.getByRole("heading");
    await expect(comparedHeading).toHaveCSS("-webkit-line-clamp", "3");
    expect(
      await comparedHeading.evaluate(
        (element) => element.scrollHeight <= element.clientHeight + 1,
      ),
    ).toBe(true);
    const edition = warhammer.locator(".ledger-edition-label");
    await expect(edition).toHaveText("Edition");
    await expect(edition).toBeVisible();
    await expect(warhammer.locator(".ledger-label-long")).toHaveText(
      "Steam edition",
    );
    if (width === 840) {
      const track = warhammer.getByRole("button", {
        name: `Track ${titles[0]}`,
        exact: true,
      });
      await expect(track).toHaveCSS("padding-inline", "8px");
      await expect(track.locator(".deal-track-icon")).toBeVisible();
      const bounds = await track.boundingBox();
      expect(bounds?.width).toBeGreaterThanOrEqual(44);
      expect(bounds?.height).toBeGreaterThanOrEqual(44);
    }
    if (width >= 1024) {
      const heading = warhammer.locator(".deal-row-heading");
      expect((await heading.boundingBox())?.width).toBeGreaterThanOrEqual(260);
    }
    expect(
      await warhammer.evaluate(
        (element) => element.getBoundingClientRect().height,
      ),
    ).toBeLessThanOrEqual(76);
    for (const status of ["No Steam match", "Not sold on Steam"]) {
      const line = rows
        .locator(".deal-title-status .deal-steam-status")
        .getByText(status, { exact: true });
      await expect(line).toBeVisible();
      await expect(line).toHaveCSS("font-size", "12px");
    }
  });
}

test("Deals reports zero comparison coverage in the wide eyebrow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const base = deals[11];
  if (!base) throw new Error("Missing deal fixture");
  const offers = Array.from({ length: 24 }, (_, index) => ({
    ...base,
    id: `unchecked-${index}`,
    title: `Unchecked game ${index}`,
    steamAppId: null,
    steamLookupStatus: "none" as const,
  }));
  await mockDealResults(page, offers, {});
  await page.goto("/deals");
  await expect(page.getByTestId("deal-card")).toHaveCount(24);
  await expect(page.locator(".deals-stat-coverage")).toHaveText(
    "0 beat Steam · 0 of 24 compared",
  );
  await expect(page.locator(".price-radar")).toHaveCount(0);
});

test("Deals reports partial wishlist coverage and retries only the failed check", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "backlog-guest-v1",
      JSON.stringify({
        version: 1,
        exportedAt: "2026-10-22T12:00:00.000Z",
        items: [
          {
            steamAppId: 553850,
            title: "Helldivers 2",
            isOwned: false,
            targetPrice: 10,
          },
          {
            steamAppId: 1145360,
            title: "Hades",
            isOwned: false,
            targetPrice: 10,
          },
        ],
      }),
    );
  });
  let recover = false;
  const checks: number[] = [];
  await mockDealResults(page, deals, {}, true, {
    wishlist: (id) => {
      checks.push(id);
      return id === 553850 && !recover ? null : fixturePrices(id);
    },
  });
  await page.goto("/deals");
  const strip = page.locator(".wishlist-strip");
  await expect(strip).toContainText(
    "No target hits among 1 of 2 games checked.",
  );
  const before = await strip.boundingBox();
  const hadesChecks = checks.filter((id) => id === 1145360).length;
  const failedChecks = checks.filter((id) => id === 553850).length;
  recover = true;
  await strip
    .getByRole("button", { name: "Retry failed wishlist checks" })
    .click();
  await expect(strip).toContainText(
    "Nothing on your wishlist is at a price worth buying yet.",
  );
  await expect(
    strip.getByRole("button", { name: "Retry failed wishlist checks" }),
  ).toHaveCount(0);
  expect(checks.filter((id) => id === 1145360)).toHaveLength(hadesChecks);
  expect(checks.filter((id) => id === 553850)).toHaveLength(failedChecks + 1);
  expect((await strip.boundingBox())?.height).toBe(before?.height);
});

test("going offline qualifies the gauge's low as previously recorded", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const note = gauge.locator(".target-cells-low");
  await expect(note).toContainText("Lowest ever $17.99");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    window.dispatchEvent(new Event("offline"));
  });
  await expect(gauge.locator(".target-cells-now")).toHaveCount(0);
  await expect(gauge.locator(".target-cells-low-mark")).toHaveCount(0);
  await expect(note).toBeVisible();
  await expect(note).toContainText("Previously recorded low $17.99");
  await expect(note).not.toContainText("Lowest ever");
});

test("offline with no target, the gauge offers reconnect wording", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "backlog-guest-v1",
      JSON.stringify({
        version: 1,
        exportedAt: "2026-10-22T12:00:00.000Z",
        items: [{ steamAppId: 553850, title: "Helldivers 2", isOwned: false }],
      }),
    );
  });
  await page.goto("/wishlist");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    window.dispatchEvent(new Event("offline"));
  });
  await page.reload();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    window.dispatchEvent(new Event("offline"));
  });
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(gauge.getByRole("status")).toHaveText(
    "Offline · reconnect to check prices",
  );
  await expect(gauge.getByRole("slider")).toHaveCount(0);
});

test("a failed history read keeps the CheapShark low beside Retry history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  historyUnavailable.add(page);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(
    gauge.getByRole("button", { name: "Retry history" }),
  ).toBeVisible();
  await expect(gauge.locator(".target-cells-low")).toContainText(
    "Lowest ever $17.99",
  );
});

test("the audit fixture's wishlist strip shows the deal that meets a target", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockDeals(page, "compared");
  await page.goto("/deals");
  const strip = page.locator(".wishlist-strip");
  await expect(strip).toContainText("Hades");
  await expect(strip).toContainText("$9.99");
  // The target hit leads, ahead of a game that's only at its lowest price.
  await expect(strip.locator("li").first()).toContainText("Hades");
  // A tracked row says so in words, like the deal cards.
  await expect(
    page.getByRole("button", {
      name: "Helldivers 2 is on your wishlist, tracking options",
    }),
  ).toContainText("Wishlisted");
  await expect(
    page.getByRole("button", { name: "Track Hollow Knight" }),
  ).toContainText("Track");
  // The longer label fits its button at every ledger width.
  const trackedRow = page.getByRole("button", {
    name: "Helldivers 2 is on your wishlist, tracking options",
  });
  for (const width of [1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await trackedRow.evaluate((button) => {
        const box = button.getBoundingClientRect();
        return [...button.querySelectorAll("span")].every((span) => {
          const rect = span.getBoundingClientRect();
          return rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5;
        });
      }),
      `tracked label fits at ${width}px`,
    ).toBe(true);
  }
  // Split widths: both games and their prices fit inside the strip.
  for (const width of [768, 840, 1000]) {
    await page.setViewportSize({ width, height: 900 });
    const box = await strip.boundingBox();
    const prices = strip.locator("li .strip-price");
    await expect(prices.first()).toBeVisible();
    for (const priceBox of await prices.evaluateAll((nodes) =>
      nodes
        .filter((node) => node.getClientRects().length > 0)
        .map((node) => node.getBoundingClientRect().right),
    ))
      expect(priceBox).toBeLessThanOrEqual((box?.x ?? 0) + (box?.width ?? 0));
    expect(
      await strip
        .locator("ul")
        .evaluate((ul) => ul.scrollWidth - ul.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  // A tracked game's compact bookmark says so.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", {
      name: "Hades is on your wishlist, tracking options",
    }),
  ).toBeAttached();
});

test("Home's digest names the patches it leaves out instead of saying nothing else", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Every followed game has a recent event and a recent patch. Home shows
  // one post per game (patches only for owned games), so wishlist patches
  // and second posts are left for Updates.
  const day = 86_400_000;
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      getCollectionFeed: t.procedure
        .input(CollectionFeedInputSchema)
        .query(({ input }) => ({
          unavailable: [],
          items: input.steamAppIds.flatMap((id) => {
            const feed = steamFeed(id);
            const [patch] = feed.patchNotes;
            const [event] = feed.events;
            return [
              ...(patch
                ? [
                    {
                      ...patch,
                      id: `${id}-recent-patch`,
                      publishedAt: new Date(Date.now() - 3 * day),
                    },
                  ]
                : []),
              ...(event
                ? [
                    {
                      ...event,
                      id: `${id}-recent-event`,
                      publishedAt: new Date(Date.now() - 2 * day),
                    },
                  ]
                : []),
            ];
          }),
        })),
      // The collection feed is batched with the price checks.
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => ({ prices: fixturePrices(input.steamAppId) })),
    }),
  });
  await page.route("**/api/trpc/**", async (route) => {
    const request = route.request();
    if (!new URL(request.url()).pathname.includes("backlog.getCollectionFeed"))
      return route.fallback();
    const response = await fetchRequestHandler({
      endpoint: "/api/trpc",
      router,
      createContext: () => ({}),
      req: new Request(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
      }),
    });
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
  await page.goto("/");
  const changed = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "What changed" }) });
  await expect(changed.getByRole("article").first()).toBeVisible();
  await expect(changed).not.toContainText("Nothing else in the last 30 days");
  await expect(
    changed.getByRole("link", {
      name: /^\d+ more (patch notes?|events?|updates?) on Updates$/,
    }),
  ).toBeVisible();
});

test("the split-width wishlist strip counts every target hit it leaves out", async ({
  page,
}) => {
  // Four wishlist games, all under generous targets: the strip shows two at
  // split widths and names the other two.
  await page.addInitScript(() => {
    localStorage.setItem(
      "backlog-guest-v1",
      JSON.stringify({
        version: 1,
        exportedAt: "2026-10-22T12:00:00.000Z",
        items: [553850, 1145360, 1091500, 1245620].map((steamAppId) => ({
          steamAppId,
          title: `Game ${steamAppId}`,
          isOwned: false,
          targetPrice: 100,
        })),
      }),
    );
  });
  await page.setViewportSize({ width: 840, height: 900 });
  await page.goto("/deals");
  const strip = page.locator(".wishlist-strip");
  await expect(strip.locator("li").first()).toBeVisible();
  await expect(strip.locator("li:visible")).toHaveCount(2);
  await expect(
    strip.getByRole("link", { name: "+2 more on Wishlist" }),
  ).toBeVisible();
});

test("Home has no card deck; the backlog balance links each status to Library", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator(".page-heading .cover-deck")).toHaveCount(0);
  const counts = page.locator(".collection-counts");
  await expect(counts.locator(".backlog-balance > span").first()).toBeVisible();
  const legend = counts.locator(".backlog-legend");
  for (const [label, status] of [
    ["playing", "playing"],
    ["unplayed", "backlog"],
    ["completed", "completed"],
  ] as const) {
    await expect(
      legend.getByRole("link", { name: new RegExp(`^\\d+ ${label}$`) }),
    ).toHaveAttribute("href", `/library?status=${status}`);
  }
  // The bar is decoration; the legend carries the numbers.
  await expect(counts.locator(".backlog-balance")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  // One of three samples is completed, read as progress.
  await expect(counts.locator(".backlog-cleared")).toHaveText("33% cleared");
  // A legend link lights its own segment and dims the rest.
  await legend.getByRole("link", { name: /unplayed$/ }).hover();
  const segment = (status: string) =>
    counts.locator(`.backlog-balance > [data-status="${status}"]`);
  await expect(segment("backlog")).toHaveCSS("opacity", "1");
  await expect(segment("playing")).toHaveCSS("opacity", "0.3");
});

test("Updates has no card deck and keeps Mark all as read in its header", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // A visit long ago, so the feed's posts count as unread.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("backlog-news-seen", "1");
    }
  });
  await page.goto("/updates");
  await expect(page.locator(".page-heading .cover-deck")).toHaveCount(0);
  const markRead = page
    .locator(".page-heading")
    .getByRole("button", { name: "Mark all as read" });
  await expect(markRead).toBeVisible();
  await markRead.click();
  await expect(markRead).toHaveCount(0);
});

test("the gauge qualifies the low by the selected game's own check", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Hades has a current check; Helldivers 2 (selected for its history) only
  // has an aged one, so no current check.
  const now = Date.now();
  priceFixtureOverrides.set(page, (id) =>
    id === 553850
      ? watchPriceReads(id, now - 9 * 60_000, now - 9 * 60_000)
      : fixturePrices(id),
  );
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(gauge.locator(".target-cells-game")).toHaveValue("553850");
  await expect(gauge.locator(".target-cells-low")).toContainText(
    "Previously recorded low $17.99",
  );
  await expect(gauge.locator(".target-cells-low")).not.toContainText(
    "Lowest ever",
  );
});

test("an aged-out history read qualifies the low until it is read again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  // Keep observations distinct from the CheapShark low (105 days ago).
  wishlistHistoryFixtures.set(page, [
    { ago: 110, price: 24.99, storeId: "1" },
    { ago: 109, price: 22.99, storeId: "1" },
  ]);
  // Offers and CheapShark reads are stamped with the browser's
  // (fast-forwarded) time.
  let offset = 0;
  priceFixtureOverrides.set(page, (id) =>
    fixturePrices(id, Date.now() + offset),
  );
  historyLowCheckedAt.set(page, () => Date.now() + offset);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const note = gauge.locator(".target-cells-low");
  const marker = gauge.locator(".target-cells-low-mark");
  await expect(note).toContainText("Lowest ever $17.99");
  await expect(marker).toHaveAttribute("aria-label", /^Lowest ever \$17\.99/);
  // Past the history's 5-minute freshness the offer rechecks on its own
  // timer; the history re-read is held, so only the offer is fresh.
  let release: () => void = () => undefined;
  heldHistory.set(
    page,
    new Promise<void>((resolve) => {
      release = resolve;
    }),
  );
  offset = 6 * 60_000;
  const offerRecheck = page.waitForResponse((response) =>
    response.url().includes("getGamePrices"),
  );
  await page.clock.fastForward(6 * 60_000);
  await offerRecheck;
  await expect(gauge.locator(".target-cells-now")).toBeVisible();
  await expect(note).toContainText("Previously recorded low $17.99");
  await expect(note).not.toContainText("Lowest ever");
  await expect(marker).toHaveAttribute(
    "aria-label",
    /^Previously recorded low \$17\.99/,
  );
  // The fresh offer prompted a history re-read; once it lands, the low is
  // current again.
  release();
  heldHistory.delete(page);
  await expect(note).toContainText("Lowest ever $17.99");
  await expect(marker).toHaveAttribute("aria-label", /^Lowest ever \$17\.99/);
});

test("a low from a reused CheapShark read is qualified when that read ages out", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  wishlistHistoryFixtures.set(page, [
    { ago: 110, price: 24.99, storeId: "1" },
    { ago: 109, price: 22.99, storeId: "1" },
  ]);
  // The server reuses a CheapShark read from 4 minutes before the page
  // loads, so our history read is fresh but the low has a minute left.
  const loadedAt = Date.now();
  let lowCheckedAt = loadedAt - 4 * 60_000;
  historyLowCheckedAt.set(page, () => lowCheckedAt);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const note = gauge.locator(".target-cells-low");
  const marker = gauge.locator(".target-cells-low-mark");
  await expect(note).toContainText("Lowest ever $17.99");
  let release: () => void = () => undefined;
  heldHistory.set(
    page,
    new Promise<void>((resolve) => {
      release = resolve;
    }),
  );
  await page.clock.fastForward(90_000);
  await expect(note).toContainText("Previously recorded low $17.99");
  await expect(marker).toHaveAttribute(
    "aria-label",
    /^Previously recorded low \$17\.99/,
  );
  // The offer was checked after that CheapShark read, so the hook reads
  // the history again; a fresh read brings the claim back.
  lowCheckedAt = loadedAt + 90_000;
  release();
  heldHistory.delete(page);
  await expect(note).toContainText("Lowest ever $17.99");
  await expect(marker).toHaveAttribute("aria-label", /^Lowest ever \$17\.99/);
});

test("a failing history re-read is tried once per offer check and leaves Retry history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  let offset = 0;
  priceFixtureOverrides.set(page, (id) =>
    fixturePrices(id, Date.now() + offset),
  );
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(gauge.locator(".target-cells-low-mark")).toBeVisible();
  const readsBefore = historyReads.get(page)?.get(553850) ?? 0;
  brokenHistory.add(page);
  offset = 6 * 60_000;
  const offerRecheck = page.waitForResponse((response) =>
    response.url().includes("getGamePrices"),
  );
  await page.clock.fastForward(6 * 60_000);
  await offerRecheck;
  await expect(gauge.locator(".target-cells-status")).toHaveText(
    "Couldn’t refresh price history",
  );
  await expect(
    gauge.getByRole("button", { name: "Retry history" }),
  ).toBeVisible();
  // Give a retry loop time to show itself: still one automatic read.
  await page.clock.runFor(5_000);
  await page.waitForTimeout(500);
  expect((historyReads.get(page)?.get(553850) ?? 0) - readsBefore).toBe(1);
  // Switching to another game and back doesn't retry the same offer check.
  const hadesBefore = historyReads.get(page)?.get(1145360) ?? 0;
  const select = gauge.locator(".target-cells-game");
  await select.selectOption("1145360");
  await expect
    .poll(() => (historyReads.get(page)?.get(1145360) ?? 0) - hadesBefore)
    .toBe(1);
  await select.selectOption("553850");
  await expect(
    gauge.getByRole("button", { name: "Retry history" }),
  ).toBeVisible();
  await page.clock.runFor(5_000);
  await page.waitForTimeout(500);
  expect((historyReads.get(page)?.get(553850) ?? 0) - readsBefore).toBe(1);
  expect((historyReads.get(page)?.get(1145360) ?? 0) - hadesBefore).toBe(1);
  const errors = browserErrors.get(page) ?? [];
  errors.splice(
    0,
    errors.length,
    ...errors.filter(
      (text) => !/Price history unavailable|getPriceHistory/.test(text),
    ),
  );
});

test("a fresh offer below the recorded low doesn't call the old low the lowest ever", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const now = Date.now();
  // Helldivers 2 is $4.99 now, under its recorded $17.99 low.
  priceFixtureOverrides.set(page, (id) =>
    id === 553850 ? watchPriceReads(id, now, now) : fixturePrices(id),
  );
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(gauge.locator(".target-cells-game")).toHaveValue("553850");
  const note = gauge.locator(".target-cells-low");
  await expect(note).toContainText("Previously recorded low $17.99");
  await expect(note).not.toContainText("Lowest ever");
});

test("a failed history refresh keeps the recorded low, says so, and Retry history clears it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.install();
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(gauge.locator(".target-cells-low-mark")).toBeVisible();
  failingHistory.add(page);
  // Past the history's 5-minute freshness, a reconnect refetches it.
  await page.clock.fastForward(6 * 60_000);
  await page.evaluate(() => {
    const set = (online: boolean) => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        get: () => online,
      });
      window.dispatchEvent(new Event(online ? "online" : "offline"));
    };
    set(false);
    set(true);
  });
  await expect(gauge.locator(".target-cells-status")).toHaveText(
    "Couldn’t refresh price history",
  );
  // The offer aged out too: no live price, so no verdict and no low mark,
  // but the recorded low stays named.
  await expect(gauge.getByRole("status")).toHaveText(
    "No current price · check again",
  );
  await expect(gauge.locator(".target-cells-low")).toContainText(
    "Previously recorded low",
  );
  await gauge.getByRole("button", { name: "Retry history" }).click();
  await expect(
    gauge.getByRole("button", { name: "Retry history" }),
  ).toHaveCount(0);
  await expect(gauge.locator(".target-cells-status")).toHaveCount(0);
  const errors = browserErrors.get(page) ?? [];
  errors.splice(
    0,
    errors.length,
    ...errors.filter(
      (text) => !/Price history unavailable|getPriceHistory/.test(text),
    ),
  );
});

test("a failed price history offers Retry history and keeps the current price", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  failingHistory.add(page);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(gauge.locator(".target-cells-status")).toHaveText(
    "Gemuzu’s price history didn’t load",
  );
  const retry = gauge.getByRole("button", { name: "Retry history" });
  await expect(retry).toBeVisible();
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "$19.99 at Steam",
  );
  await retry.click();
  await expect(
    gauge.getByRole("button", { name: "Retry history" }),
  ).toHaveCount(0);
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "$19.99 at Steam",
  );
  await expect(gauge.locator(".target-cells-low")).toContainText(
    "Lowest ever $17.99",
  );
  // The deliberate history failure is the only expected error.
  const errors = browserErrors.get(page) ?? [];
  errors.splice(
    0,
    errors.length,
    ...errors.filter(
      (text) => !/Price history unavailable|getPriceHistory/.test(text),
    ),
  );
});

for (const width of [768, 840, 1024])
  test(`a wishlisted deck card keeps its price in line at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1200 });
    await mockDeals(page, "compared");
    await page.goto("/deals");
    const deck = page.locator(".deal-grid .deal-card");
    await expect(deck).toHaveCount(3);
    // Hades is on the sample wishlist.
    await expect(deck.locator(".collection-chip")).toHaveCount(1);
    const tops = await deck
      .locator(".deal-price")
      .evaluateAll((prices) =>
        prices.map((price) => price.getBoundingClientRect().top),
      );
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
  });

test("while other stores are paused, Home's alert tile says so once", async ({
  page,
}) => {
  const retryAt = Date.now() + 25 * 60_000;
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    return {
      ...prices,
      source: "steam",
      currentPrice: 39.99,
      steamPrice: 39.99,
      historicalLow: null,
      historicalLowSource: null,
      otherStoresRetryAt: new Date(retryAt).toISOString(),
      deals: prices.deals.slice(0, 1).map((deal) => ({
        ...deal,
        price: 39.99,
        url: `https://store.steampowered.com/app/${id}/`,
      })),
    };
  });
  await page.goto("/");
  const tile = page.locator(".metric-card").filter({ hasText: "Price alerts" });
  await expect(tile.locator("dd").first()).toHaveText("0 at Steam");
  await expect(tile.locator(".metric-note")).toHaveText("other stores paused");
});

test("while other stores are paused, game detail gives the next check time instead of a retry", async ({
  page,
}) => {
  const retryAt = Date.now() + 25 * 60_000;
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    return {
      ...prices,
      source: "steam",
      currentPrice: 39.99,
      steamPrice: 39.99,
      historicalLow: null,
      historicalLowSource: null,
      otherStoresRetryAt: new Date(retryAt).toISOString(),
      deals: prices.deals.slice(0, 1).map((deal) => ({
        ...deal,
        price: 39.99,
        url: `https://store.steampowered.com/app/${id}/`,
      })),
    };
  });
  await page.goto("/game/553850");
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(retryAt);
  await expect(page.locator(".price-source-note")).toHaveText(
    `Other stores are rate-limiting us. Next check about ${time}.`,
  );
  await expect(
    page.locator("main").getByRole("button", { name: "Try again" }),
  ).toHaveCount(0);
});

test("while other stores are paused, Wishlist gives the next check time instead of a retry", async ({
  page,
}) => {
  const retryAt = Date.now() + 25 * 60_000;
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    return {
      ...prices,
      source: "steam",
      currentPrice: 39.99,
      steamPrice: 39.99,
      historicalLow: null,
      historicalLowSource: null,
      otherStoresRetryAt: new Date(retryAt).toISOString(),
      deals: prices.deals.slice(0, 1).map((deal) => ({
        ...deal,
        price: 39.99,
        url: `https://store.steampowered.com/app/${id}/`,
      })),
    };
  });
  await page.goto("/wishlist");
  const summary = page.locator(".summary-row");
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(retryAt);
  await expect(summary).toContainText(
    `Other stores couldn’t be checked · next check about ${time}`,
  );
  await expect(page.getByRole("button", { name: /^Try again/ })).toHaveCount(0);
});

test("Steam-only wishlist checks qualify misses and keep confirmed target hits", async ({
  page,
}) => {
  const helldivers = 553850;
  const hades = 1145360;
  const checks = new Map<number, number>();
  let hadesFullCheck = false;
  let helldiversPrice = 39.99;
  priceFixtureOverrides.set(page, (id) => {
    checks.set(id, (checks.get(id) ?? 0) + 1);
    const prices = fixturePrices(id);
    if (id === hades && hadesFullCheck) return prices;
    // CheapShark failed, but Steam supplied a current, buyable price.
    const steamPrice = id === helldivers ? helldiversPrice : 39.99;
    return {
      ...prices,
      source: "steam",
      currentPrice: steamPrice,
      steamPrice,
      historicalLow: null,
      historicalLowSource: null,
      deals: prices.deals.slice(0, 1).map((deal) => ({
        ...deal,
        price: steamPrice,
        url: `https://store.steampowered.com/app/${id}/`,
      })),
    };
  });

  await page.goto("/");
  await expect(page.locator(".page-stat")).toHaveText(
    "Steam prices only right now",
  );
  await expect(page.getByText("No price alerts right now")).toHaveCount(0);
  await expect(page.getByText("Waiting for a drop")).toHaveCount(0);
  const unknown = '[data-alert-state="UNKNOWN"]';
  await expect(page.locator(`.watch-row ${unknown}`)).toHaveText([
    "Above target on Steam",
    "Above target on Steam",
  ]);
  // The value names Steam; the caption only adds the other stores' status.
  const alertTile = page
    .locator(".metric-card")
    .filter({ hasText: "Price alerts" });
  await expect(alertTile.locator("dd").first()).toHaveText("0 at Steam");
  await expect(alertTile.locator(".metric-note")).toHaveText(
    "other stores didn't respond",
  );
  await expect(page.locator(".page-description")).toContainText(
    "When stores respond, Gemuzu checks prices from",
  );

  await page.getByTestId("nav-wishlist").click();
  const summary = page.locator(".summary-row");
  // Said once each: the verdict in the masthead, the coverage in the summary,
  // and the cards keep only "at Steam" and their badge.
  await expect(page.locator(".page-stat")).toHaveText(
    "Neither target was met at Steam",
  );
  await expect(summary).toContainText("Other stores couldn’t be checked");
  await expect(page.locator(".watch-card .watch-source").first()).toHaveText(
    /^at Steam$/,
  );
  await expect(
    page.locator(".watch-card").getByRole("button", { name: /^Try again/ }),
  ).toHaveCount(0);
  await expect(page.locator(`.watch-card ${unknown}`)).toHaveText([
    "Above target on Steam",
    "Above target on Steam",
  ]);
  await expect(page.getByText("No live Steam comparison")).toHaveCount(0);
  const beforeSummaryRetry = new Map(checks);
  await summary.getByRole("button", { name: "Try again" }).click();
  await expect
    .poll(() => checks.get(helldivers))
    .toBe((beforeSummaryRetry.get(helldivers) ?? 0) + 1);
  await expect
    .poll(() => checks.get(hades))
    .toBe((beforeSummaryRetry.get(hades) ?? 0) + 1);

  await page.getByTestId("nav-deals").click();
  const strip = page.locator(".wishlist-strip");
  await expect(strip).toContainText(
    "Only Steam could be checked; other stores didn't respond.",
  );
  await expect(strip.getByRole("button", { name: "Try again" })).toBeVisible();

  await page.getByTestId("nav-wishlist").click();
  hadesFullCheck = true;
  await summary.getByRole("button", { name: "Try again" }).click();
  await expect(summary).toContainText(
    "No target hits among 1 of 2 games checked.",
  );
  await expect(summary).toContainText("Only Steam answered for 1 of 2 games");
  // Now only one game is Steam-only, so its card says so with its own retry.
  const beforeCardRetry = checks.get(hades);
  await page
    .getByRole("button", { name: "Try again for Helldivers 2" })
    .click();
  await expect.poll(() => checks.get(helldivers)).toBeGreaterThan(0);
  expect(checks.get(hades)).toBe(beforeCardRetry);

  await page.getByTestId("nav-deals").click();
  await expect(strip).toContainText(
    "No target hits among 1 of 2 games checked.",
  );
  const beforeStripRetry = checks.get(hades);
  helldiversPrice = 9.99;
  await strip.getByRole("button", { name: "Try again" }).click();
  await expect(strip).toContainText("Target met at Steam");
  await expect(
    strip.getByRole("link", { name: /\$9\.99 at Steam/ }),
  ).toBeVisible();
  expect(checks.get(hades)).toBe(beforeStripRetry);

  await page.getByTestId("nav-home").click();
  const hit = '[data-alert-state="TARGET_MET"]';
  await expect(page.locator(`.watch-row ${hit}`)).toHaveText("Target met");
  await page.getByTestId("nav-wishlist").click();
  await expect(page.locator(".page-stat")).toHaveText("Target met at Steam");
  await expect(page.locator(`.watch-card ${hit}`)).toHaveText("Target met");
});

test("Deals rejects reads stamped far ahead of the device clock", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const now = Date.now();
  await page.clock.setFixedTime(now);
  const ahead = now + 10 * 60_000;
  const offers = deals.slice(2, 3).map((deal) => ({
    ...deal,
    cheapestPrice: 4.99,
    checkedAt: ahead,
    steamQuote: steamQuote(99.99, ahead),
  }));
  await mockDealResults(page, offers, {});
  await page.goto("/deals");
  await expect(page.getByTestId("deal-card")).toHaveCount(1);
  await expect(page.locator(".deal-saving, .deal-ribbon")).toHaveCount(0);
});

for (const [label, store, steam] of [
  ["the store read", 10, 0],
  ["the Steam read", 0, 10],
] as const)
  test(`Deals rejects a comparison when only ${label} is far ahead of the clock`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const now = Date.now();
    await page.clock.setFixedTime(now);
    const offers = deals.slice(2, 3).map((deal) => ({
      ...deal,
      cheapestPrice: 4.99,
      checkedAt: now + store * 60_000,
      steamQuote: steamQuote(99.99, now + steam * 60_000),
    }));
    await mockDealResults(page, offers, {});
    await page.goto("/deals");
    await expect(page.getByTestId("deal-card")).toHaveCount(1);
    await expect(page.locator(".deal-saving, .deal-ribbon")).toHaveCount(0);
  });

test("an idle Deals page re-checks offers 30 seconds before they expire", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const offers = deals.slice(2, 3).map((deal) => ({
    ...deal,
    cheapestPrice: 4.99,
    checkedAt: now,
    steamQuote: steamQuote(99.99, now),
  }));
  await mockDealResults(page, offers, {});
  let searches = 0;
  page.on("request", (request) => {
    if (request.url().includes("backlog.searchDeals")) searches += 1;
  });
  await page.goto("/deals");
  await expect(
    page.getByTestId("deal-card").locator(".deal-saving"),
  ).toContainText("save $95.00");
  const before = searches;
  await page.clock.fastForward(4 * 60_000);
  expect(searches).toBe(before);
  await page.clock.fastForward(31_000);
  await expect.poll(() => searches).toBeGreaterThan(before);
});

test("Deals withdraws a saving the moment its read expires, not at the next tick", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const read = now - (5 * 60_000 - 10_000);
  const offers = deals.slice(2, 3).map((deal) => ({
    ...deal,
    cheapestPrice: 4.99,
    checkedAt: read,
    steamQuote: steamQuote(99.99, read),
  }));
  await mockDealResults(page, offers, {});
  await page.goto("/deals");
  const offer = page.getByTestId("deal-card");
  await expect(offer.locator(".deal-saving")).toContainText("save $95.00");
  // Well short of the 30 s clock tick.
  await page.clock.fastForward(12_000);
  await expect(offer.locator(".deal-saving, .deal-ribbon")).toHaveCount(0);
});

test("game detail withdraws the ledger saving the moment Steam's read expires", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const steamRead = now - (5 * 60_000 - 10_000);
  priceFixtureOverrides.set(page, (id) => watchPriceReads(id, now, steamRead));
  // Re-checks keep returning the same aging Steam read.
  await page.goto("/game/553850");
  const main = page.locator("main");
  await expect(main.locator(".store-saving")).toHaveCount(1);
  await page.clock.fastForward(12_000);
  await expect(main.locator(".store-saving")).toHaveCount(0);
  await expect(main).not.toContainText("less than Steam");
  await expect(main.locator(".baseline-age")).toContainText(/checked/);
});

test("game detail shows no saving from a response whose Steam read had already expired", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  // A fresh store read arrives with Steam's read already 5:05 old.
  priceFixtureOverrides.set(page, (id) =>
    watchPriceReads(id, now, now - (5 * 60_000 + 5_000)),
  );
  await page.goto("/game/553850");
  const main = page.locator("main");
  await expect(main.locator(".store-prices")).toBeVisible();
  await expect(main.locator(".store-saving")).toHaveCount(0);
  await expect(main).not.toContainText("less than Steam");
  await expect(main).not.toContainText("$95.00");
  await expect(main.locator(".baseline-age")).toContainText(/checked/);
});

test("Wishlist with only aged prices gives no verdict and backs off after a failed re-check", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  let failing = false;
  let checks = 0;
  priceFixtureOverrides.set(page, (id) => {
    checks += 1;
    if (failing) throw new Error("Upstream unavailable");
    return watchPriceReads(id, now - 9 * 60_000, now - 9 * 60_000);
  });
  await page.goto("/wishlist");
  const summary = page.locator(".summary-line");
  await expect(summary).toHaveText(
    /No current prices to compare yet\.|Checking prices across stores…/,
  );
  await expect(summary).not.toHaveText("Nothing has hit your targets yet.");
  await expect(summary).toHaveText("No current prices to compare yet.");
  await expect(page.locator(".page-stat")).toHaveText("");

  // A failing re-check is retried a minute later, not every second.
  failing = true;
  const beforeClick = checks;
  await page.getByRole("button", { name: "Check prices now" }).click();
  // Both wishlist games re-check; wait for both failures before counting.
  await expect.poll(() => checks).toBeGreaterThanOrEqual(beforeClick + 2);
  await expect(
    page.getByRole("button", { name: "Try again", exact: true }),
  ).toBeEnabled();
  const afterFailure = checks;
  for (let step = 0; step < 10; step += 1) await page.clock.fastForward(2_000);
  expect(checks - afterFailure).toBeLessThanOrEqual(0);
  await page.clock.fastForward(60_000);
  await expect.poll(() => checks).toBeGreaterThan(afterFailure);
  // The failing re-checks above are expected; nothing else may have failed.
  const errors = browserErrors.get(page) ?? [];
  expect(
    errors.filter((error) => !error.includes("Upstream unavailable")),
  ).toEqual([]);
  errors.splice(0);
});

test("Deals gives no wishlist verdict when both prices have aged out", async ({
  page,
}) => {
  const now = Date.now();
  priceFixtureOverrides.set(page, (id) =>
    watchPriceReads(id, now - 9 * 60_000, now - 9 * 60_000),
  );
  await page.goto("/deals");
  const strip = page.locator(".wishlist-strip");
  await expect(strip).toContainText(
    "No current wishlist prices to compare yet.",
  );
  await expect(strip).not.toContainText("No target hits");
  await expect(strip).not.toContainText("Nothing on your wishlist");
});

// Price watch cells (replace the Wishlist price chart)
test("Price watch moves the pin with the keyboard and Escape discards the draft", async ({
  page,
}) => {
  await seedWishlistWatch(page, 15);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const pin = gauge.getByRole("slider", { name: "Target price" });
  await expect(pin).toHaveAttribute("aria-valuenow", "15");
  await pin.press("ArrowRight");
  await expect(pin).toHaveAttribute("aria-valuenow", "15.5");
  await expect(
    gauge.getByRole("button", { name: "Save target" }),
  ).toBeVisible();
  await pin.press("End");
  await expect(pin).toHaveAttribute("aria-valuenow", "24.99");
  await pin.press("Escape");
  await expect(pin).toHaveAttribute("aria-valuenow", "15");
  await expect(gauge.getByRole("button", { name: "Save target" })).toHaveCount(
    0,
  );
  await page.reload();
  await expect(pin).toHaveAttribute("aria-valuenow", "15");
  await expect(page.locator('.watch-card [data-field="target"]')).toContainText(
    "$15.00",
  );
});

test("Price watch previews a drag and saves the confirmed target to the Wishlist card", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seedWishlistWatch(page, 25);
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    return {
      ...prices,
      currentPrice: 14.99,
      deals: prices.deals.map((deal) => ({
        ...deal,
        storeID: "15",
        price: 14.99,
      })),
    };
  });
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const pin = gauge.getByRole("slider", { name: "Target price" });
  const status = gauge.getByRole("status");
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "$14.99 at Fanatical",
  );
  await expect(pin).toHaveAttribute("aria-valuenow", "25");
  const track = await gauge.locator(".target-cells-row").boundingBox();
  const pinBox = await pin.boundingBox();
  if (!track || !pinBox) throw new Error("Price watch track or pin is missing");
  const max = Number(await pin.getAttribute("aria-valuemax"));
  const y = track.y + track.height / 2;
  const targetX = (target: number) => track.x + (target / max) * track.width;

  await page.mouse.move(pinBox.x + pinBox.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(targetX(14), y, { steps: 8 });
  await expect(status).toHaveText("$0.99 above your target");
  // The status line stays quiet while the target is being dragged.
  await expect(status).toHaveAttribute("aria-live", "off");
  await page.mouse.move(targetX(15), y, { steps: 4 });
  await expect(status).toHaveText("At your price");
  await page.mouse.up();

  const cardTarget = page.locator('.watch-card [data-field="target"]');
  await expect(cardTarget).toContainText("$25.00");
  await gauge.getByRole("button", { name: "Save target" }).click();
  await expect(status).toHaveText("Target saved. At your price");
  await expect(status).toHaveAttribute("aria-live", "polite");
  await page.reload();
  await expect(pin).toHaveAttribute("aria-valuenow", "15");
  await expect(cardTarget).toContainText("$15.00");
});

test("Price watch takes an exact target, plots Steam at its own price and lets a finger pan the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedWishlistWatch(page, 25);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const input = gauge.getByRole("spinbutton", { name: "Target price" });
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "$19.99 at Steam",
  );
  // Typing previews the exact amount; nothing saves until Save.
  await input.fill("19.99");
  await expect(gauge.getByText("Target $19.99", { exact: true })).toBeVisible();
  await expect(gauge.getByRole("status")).toHaveText("At your price");
  const cardTarget = page.locator('.watch-card [data-field="target"]');
  await expect(cardTarget).toContainText("$25.00");
  await input.press("Enter");
  await expect(gauge.getByRole("status")).toHaveText(
    "Target saved. At your price",
  );
  await expect(cardTarget).toContainText("$19.99");

  // Steam sits at its true price, short of the scale's end, which is
  // labelled on its own when there's room.
  const row = await gauge.locator(".target-cells-row").boundingBox();
  const steam = await gauge.locator(".target-cells-steam").boundingBox();
  const max = Number(
    await gauge.getByRole("slider").getAttribute("aria-valuemax"),
  );
  if (!row || !steam) throw new Error("Price watch scale is missing");
  const steamPrice = 24.99;
  expect(
    Math.abs(
      steam.x + steam.width / 2 - (row.x + (steamPrice / max) * row.width),
    ),
  ).toBeLessThanOrEqual(2);
  if (steamPrice / max < 0.7)
    await expect(gauge.locator(".target-cells-max-label")).toBeVisible();

  // Only the handle claims touch gestures; the bar lets the page scroll.
  await expect(gauge.locator(".target-cells-surface")).toHaveCSS(
    "touch-action",
    "pan-y",
  );
  await expect(gauge.getByRole("slider")).toHaveCSS("touch-action", "none");
});

test("Price watch features the price alert with the cards' verdict and keeps a manual choice", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    if (localStorage.getItem("backlog-guest-v1")) return;
    localStorage.setItem(
      "backlog-guest-v1",
      JSON.stringify({
        version: 1,
        exportedAt: "2026-12-01T12:00:00.000Z",
        items: [
          // The richer price history, but above its target.
          {
            steamAppId: 553850,
            title: "Helldivers 2",
            isOwned: false,
            targetPrice: 25,
          },
          // No target, at its lowest recorded price: the one alert.
          { steamAppId: 1145360, title: "Hades", isOwned: false },
        ],
      }),
    );
  });
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    const current = id === 1145360 ? 4.15 : 31.99;
    return {
      ...prices,
      currentPrice: current,
      historicalLow: id === 1145360 ? 4.15 : 14.99,
      deals: prices.deals.map((deal) => ({ ...deal, price: current })),
    };
  });
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const game = gauge.getByRole("combobox", { name: "Game" });
  const status = gauge.getByRole("status");
  const hades = page
    .locator(".watch-card")
    .filter({ has: page.getByRole("heading", { name: "Hades", exact: true }) });

  // The header, its count and the card agree on the same alert.
  await expect(page.locator(".page-stat")).toHaveText("1 price alert");
  await expect(
    hades.locator('[data-alert-state="ALL_TIME_LOW"]'),
  ).toBeVisible();
  await expect(game).toHaveValue("1145360");
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "$4.15 at Steam",
  );
  await expect(status).toHaveText("Lowest ever");
  await expect(gauge).toHaveAttribute("data-met", "true");

  // A manual choice holds through a price check.
  await game.selectOption({ label: "Helldivers 2" });
  await expect(status).toHaveText("$6.99 above your target");
  await page
    .locator(".checked-at")
    .getByRole("button", { name: "Check prices now" })
    .click();
  await expect(page.locator(".checked-at")).toContainText("Check prices now");
  await expect(game).toHaveValue("553850");

  // The count goes back to the alert.
  await page
    .locator(".page-stat")
    .getByRole("button", { name: /^1 price alert/ })
    .click();
  await expect(game).toHaveValue("1145360");
  await expect(status).toHaveText("Lowest ever");
});

test("the Wishlist count steps through several price alerts in the Price watch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Both targets are met: Helldivers at $19.99 (target $25), Hades at $4.15.
  await seedWishlistWatch(page, 25, 10);
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    const current = id === 1145360 ? 4.15 : 19.99;
    return {
      ...prices,
      currentPrice: current,
      deals: prices.deals.map((deal) => ({ ...deal, price: current })),
    };
  });
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const game = gauge.getByRole("combobox", { name: "Game" });
  const count = page.locator(".page-stat").getByRole("button");

  await expect(game).toHaveValue("553850");
  await expect(gauge.getByRole("status")).toHaveText("At your price");
  await expect(count).toHaveText("2 of 2 at your price");
  await expect(count).toHaveAccessibleName(
    "2 of 2 at your price: show Hades in the price watch",
  );
  await count.click();
  await expect(game).toHaveValue("1145360");
  await expect(gauge.getByRole("status")).toHaveText("At your price");
  await count.click();
  await expect(game).toHaveValue("553850");
});

test("Price watch keeps an unsaved target with its own game while browsing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedWishlistWatch(page, 25, 10);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const game = gauge.getByRole("combobox", { name: "Game" });
  const input = gauge.getByRole("spinbutton", { name: "Target price" });
  const unsaved = gauge.getByText("Unsaved", { exact: true });
  const save = gauge.getByRole("button", { name: "Save target" });
  const card = (title: string) =>
    page
      .locator(".watch-card")
      .filter({ has: page.getByRole("heading", { name: title, exact: true }) })
      .locator('[data-field="target"]');

  await expect(game).toHaveValue("553850");
  await input.fill("21");
  await expect(unsaved).toBeVisible();
  await expect(input).toHaveAccessibleDescription("Unsaved");

  // Another game opens on its own saved target and takes its own draft.
  await gauge.getByRole("button", { name: "Next game" }).click();
  await expect(game).toHaveValue("1145360");
  await expect(input).toHaveValue("10");
  await expect(unsaved).toHaveCount(0);
  await expect(save).toHaveCount(0);
  await input.fill("8");
  await expect(unsaved).toBeVisible();

  // Each draft is still there on the way back.
  await gauge.getByRole("button", { name: "Previous game" }).click();
  await expect(game).toHaveValue("553850");
  await expect(input).toHaveValue("21");
  await expect(unsaved).toBeVisible();
  await expect(gauge.getByText("Target $21.00", { exact: true })).toBeVisible();
  await expect(card("Helldivers 2")).toContainText("$25.00");

  // Saving clears only that game's draft.
  await save.click();
  await expect(gauge.getByRole("status")).toHaveText(
    "Target saved. At your price",
  );
  await expect(unsaved).toHaveCount(0);
  await expect(card("Helldivers 2")).toContainText("$21.00");
  await game.selectOption({ label: "Hades" });
  await expect(input).toHaveValue("8");
  await expect(unsaved).toBeVisible();
  await expect(card("Hades")).toContainText("$10.00");

  // Cancel drops it, back to the saved target.
  await gauge.getByRole("button", { name: "Cancel" }).click();
  await expect(input).toHaveValue("10");
  await expect(unsaved).toHaveCount(0);
});

test("Price watch keeps a draft through a failed save and saves it on retry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  accountSeedFixtures.set(page, [
    {
      steamAppId: 553850,
      title: "Helldivers 2",
      isOwned: false,
      targetPrice: 25,
    },
    { steamAppId: 1145360, title: "Hades", isOwned: false, targetPrice: 10 },
  ]);
  await page.context().addCookies([sessionCookie]);
  await page.route("**/api/auth/get-session**", (route) =>
    route.fulfill({ json: signedInSession }),
  );
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const game = gauge.getByRole("combobox", { name: "Game" });
  const input = gauge.getByRole("spinbutton", { name: "Target price" });
  const status = gauge.getByRole("status");
  const save = gauge.getByRole("button", { name: "Save target" });
  const target = page
    .locator(".watch-card")
    .filter({
      has: page.getByRole("heading", { name: "Helldivers 2", exact: true }),
    })
    .locator('[data-field="target"]');

  await expect(game).toHaveValue("553850");
  await input.fill("21");
  await page.route("**/api/trpc/**upsertBacklogItem**", (route) =>
    route.fulfill({ status: 500, body: "{}" }),
  );
  await save.click();
  await expect(status).toContainText("Couldn’t save. Please try again.");
  await expect(gauge.getByText("Unsaved", { exact: true })).toBeVisible();
  await expect(input).toHaveValue("21");

  // The draft and its error stay with the game while browsing.
  await gauge.getByRole("button", { name: "Next game" }).click();
  await expect(input).toHaveValue("10");
  await expect(status).not.toContainText("Couldn’t save");
  await gauge.getByRole("button", { name: "Previous game" }).click();
  await expect(input).toHaveValue("21");
  await expect(status).toContainText("Couldn’t save. Please try again.");

  await page.unroute("**/api/trpc/**upsertBacklogItem**");
  await save.click();
  await expect(status).toHaveText("Target saved. At your price");
  await expect(gauge.getByText("Unsaved", { exact: true })).toHaveCount(0);
  await expect(target).toContainText("$21.00");
  browserErrors.get(page)?.splice(0);
});

test("Price watch shows a free game without a slider", async ({ page }) => {
  await seedWishlistWatch(page, 25);
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    return {
      ...prices,
      currentPrice: 0,
      steamPrice: 0,
      deals: prices.deals.map((deal) => ({ ...deal, price: 0 })),
    };
  });
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "Free at Steam",
  );
  await expect(gauge.getByRole("status")).toHaveText(
    "Free right now: no target needed.",
  );
  await expect(gauge.getByRole("slider")).toHaveCount(0);
  await expect(
    gauge.getByRole("spinbutton", { name: "Target price" }),
  ).toHaveCount(0);
});

test("Price watch shows the saved target offline without a Now marker", async ({
  page,
}) => {
  await seedWishlistWatch(page, 25);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "$19.99 at Steam",
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      get: () => false,
    });
    window.dispatchEvent(new Event("offline"));
  });
  await expect(gauge.getByRole("status")).toHaveText(
    "Offline · your $25.00 target is saved",
  );
  // The saved target stays labelled on the idle cells.
  await expect(gauge.getByText("Target $25.00", { exact: true })).toBeVisible();
  await expect(gauge.locator(".target-cells-now")).toHaveCount(0);
  await expect(gauge.locator(".target-cells-now-label")).toHaveCount(0);
  await expect(gauge.getByRole("slider")).toHaveAttribute(
    "aria-valuenow",
    "25",
  );
});

test("Price watch fits the 390px Wishlist masthead with 44px touch targets", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedWishlistWatch(page, 25, 10);
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const pin = gauge.getByRole("slider", { name: "Target price" });
  await expect(pin).toHaveAttribute("aria-valuenow", "25");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const masthead = await page.locator(".page-heading").boundingBox();
  if (!masthead) throw new Error("Wishlist masthead is missing");
  // Eyebrow, title, description and the price watch (game picker, price,
  // verdict, cells, low, actions). M2.8 gave the price and seller their own
  // line with the verdict below (a steady two-line area, so long store names
  // never clip), which costs one 16px row: 383 → 403px.
  expect(masthead.height).toBeLessThanOrEqual(404);
  for (const control of [
    pin,
    gauge.getByRole("button", { name: "Previous game" }),
    gauge.getByRole("button", { name: "Next game" }),
  ]) {
    const box = await control.boundingBox();
    if (!box) throw new Error("Price watch control is missing");
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
});

test("Price watch switches games and moves the markers to their own prices", async ({
  page,
}) => {
  await seedWishlistWatch(page, 25, 30);
  priceFixtureOverrides.set(page, (id) => {
    const prices = fixturePrices(id);
    if (id === 553850) return { ...prices, steamPrice: 39.99 };
    return {
      ...prices,
      currentPrice: 9.99,
      deals: prices.deals.map((deal) => ({
        ...deal,
        storeID: "7",
        price: 9.99,
      })),
    };
  });
  await page.goto("/wishlist");
  const gauge = page.getByRole("group", { name: "Price watch" });
  const picker = gauge.getByRole("combobox", { name: "Game" });
  const now = gauge.locator(".target-cells-now");
  const steam = gauge.locator(".target-cells-steam");
  const pin = gauge.getByRole("slider", { name: "Target price" });
  await expect(picker).toHaveValue("553850");
  await expect(gauge.locator(".target-cells-price")).toHaveText(
    "$19.99 at Steam",
  );
  await expect(gauge.getByText("Steam $39.99", { exact: true })).toBeVisible();
  await expect(gauge.getByText("Target $25.00", { exact: true })).toBeVisible();
  await expect(gauge.locator(".target-cells-low")).toContainText(
    "Lowest ever $17.99",
  );
  const markers = [now, steam, pin];
  const positions = await Promise.all(
    markers.map(async (marker) => (await marker.boundingBox())?.x),
  );

  await gauge.getByRole("button", { name: "Next game" }).click();
  await expect(picker).toHaveValue("1145360");
  await expect(gauge.locator(".target-cells-price")).toHaveText("$9.99 at GOG");
  await expect(gauge.getByText("Steam $24.99", { exact: true })).toBeVisible();
  await expect(gauge.getByText("Target $30.00", { exact: true })).toBeVisible();
  await expect(gauge.locator(".target-cells-low")).toBeEmpty();
  for (const [index, marker] of markers.entries()) {
    const before = positions[index];
    if (before === undefined)
      throw new Error("Initial marker position is missing");
    await expect
      .poll(async () => {
        const box = await marker.boundingBox();
        return Math.abs((box?.x ?? before) - before);
      })
      .toBeGreaterThan(1);
  }
});
