/**
 * Fixed Deals data for the UX audit's compared-ledger and saved-catalog
 * captures, so reviewers see the happy path even when CheapShark is down or
 * rate-limiting us. Served in the browser by a stand-in tRPC router, like the
 * e2e `mockDealResults`.
 */
import type { Page } from "@playwright/test";
import { initTRPC } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import SuperJSON from "superjson";
import { z } from "zod/v4";

// Real Steam apps at their real Steam prices, so the capture is believable
// to a player: [appId, title, Steam price, offer price, store, compared].
// Uncompared offers are edition packages with no Steam match.
const games: [number | null, string, number, number, string, boolean][] = [
  [1091500, "Cyberpunk 2077", 59.99, 23.99, "3", true],
  [1245620, "Elden Ring", 59.99, 35.99, "25", true],
  [1145360, "Hades", 24.99, 9.99, "23", true],
  [553850, "Helldivers 2", 39.99, 31.99, "15", true],
  [1086940, "Baldur's Gate 3", 59.99, 47.99, "7", true],
  [367520, "Hollow Knight", 14.99, 0, "25", true],
  [1174180, "Red Dead Redemption 2", 59.99, 17.99, "3", true],
  [292030, "The Witcher 3: Wild Hunt", 39.99, 7.99, "7", true],
  [1593500, "God of War", 49.99, 19.99, "15", true],
  [null, "Hogwarts Legacy Digital Deluxe Edition", 69.99, 27.99, "3", false],
  [null, "Marvel's Spider-Man Remastered Deluxe", 69.99, 41.99, "25", false],
  [null, "Stardew Valley Collector's Bundle", 24.99, 17.49, "23", false],
];
const storeNames: Record<string, string> = {
  "3": "Green Man Gaming",
  "25": "Epic Games Store",
  "23": "GameBillet",
  "15": "Fanatical",
  "7": "GOG",
};

function offers(mode: "compared" | "saved") {
  const now = Date.now();
  return games.map(
    ([steamAppId, title, steam, price, store, compared]): Record<
      string,
      unknown
    > => {
      const base = {
        id: `${mode}-${title}`,
        title,
        cheapestPrice: price,
        normalPrice: steam,
        savingsPercent: Math.round((1 - price / steam) * 100),
        steamAppId,
        thumb: steamAppId
          ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${steamAppId}/capsule_sm_120.jpg`
          : "",
        storeId: store,
        storeName: storeNames[store],
        url: `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(`${mode}-${title}`)}`,
        steamRedeemable: true,
      };
      if (mode === "saved")
        return { ...base, source: "catalog", steamRedeemable: false };
      return {
        ...base,
        source: "cheapshark",
        checkedAt: now,
        ...(compared
          ? { steamQuote: { status: "ok", price: steam, checkedAt: now } }
          : { steamLookupStatus: "none" }),
      };
    },
  );
}

export async function mockDeals(page: Page, mode: "compared" | "saved") {
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      searchDeals: t.procedure.input(z.unknown()).query(() => ({
        // The API sorts the saved catalog by discount for "Best deals".
        offers:
          mode === "saved"
            ? offers(mode).sort(
                (a, b) => Number(b.savingsPercent) - Number(a.savingsPercent),
              )
            : offers(mode),
        live: mode === "compared",
        coverage: mode === "compared" ? "stores" : "saved",
        snapshotAt: mode === "compared" ? null : "2026-10-29",
        otherStoresRetryAt: null,
      })),
      getSteamPrices: t.procedure
        .input(z.object({ steamAppIds: z.array(z.number()) }).passthrough())
        .query(({ input }) =>
          Object.fromEntries(
            input.steamAppIds.map((id) => [
              id,
              { status: "no-price", checkedAt: Date.now() },
            ]),
          ),
        ),
      getSteamEditionMatch: t.procedure
        .input(z.unknown())
        .query(() => ({ steamLookupStatus: "none" as const })),
      // The wishlist strip, consistent with the deals above: Hades is $9.99
      // at GameBillet (under its $10 target); Helldivers 2 is above $25.
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }).passthrough())
        .query(({ input }) => {
          const at = new Date().toISOString();
          const offer = games.find(([id]) => id === input.steamAppId);
          const [, title, steam, current, store] = offer ?? [
            input.steamAppId,
            "Game",
            39.99,
            39.99,
            "1",
          ];
          return {
            prices: {
              title,
              currentPrice: current,
              historicalLow: current,
              historicalLowSource: "cheapshark",
              steamPrice: steam,
              source: "cheapshark",
              verifiedAt: at,
              offersCheckedAt: at,
              steamCheckedAt: at,
              otherStoresRetryAt: null,
              deals: [
                {
                  storeID: store,
                  dealID: `wish-${input.steamAppId}`,
                  price: current,
                  retailPrice: steam,
                  savings: Math.round((1 - current / steam) * 100),
                  url: "https://www.cheapshark.com/",
                },
                ...(store === "1"
                  ? []
                  : [
                      {
                        storeID: "1",
                        dealID: `wish-steam-${input.steamAppId}`,
                        price: steam,
                        retailPrice: steam,
                        savings: 0,
                        url: "https://store.steampowered.com/",
                      },
                    ]),
              ],
            },
          };
        }),
      getCollectionFeed: t.procedure
        .input(z.unknown())
        .query(() => ({ items: [], unavailable: [] })),
    }),
  });
  await page.route("**/api/trpc/**", async (route) => {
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
}
