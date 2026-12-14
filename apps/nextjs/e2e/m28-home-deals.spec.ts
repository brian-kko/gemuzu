import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { initTRPC } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import SuperJSON from "superjson";
import { z } from "zod/v4";

import type { BacklogExportSchema } from "@acme/validators";
import {
  CollectionFeedInputSchema,
  SearchDealsInputSchema,
} from "@acme/validators";

type Backup = z.infer<typeof BacklogExportSchema>;

async function seedGuest(page: Page, items: Backup["items"]) {
  const backup: Backup = {
    version: 1,
    exportedAt: "2026-10-22T12:00:00.000Z",
    items,
  };
  await page.addInitScript((data) => {
    localStorage.setItem("backlog-guest-v1", JSON.stringify(data));
  }, backup);
}

const steamSales = [1001, 1002, 1003].map((steamAppId, index) => ({
  id: `steam-sale-${index}`,
  steamAppId,
  title: `Featured Game ${index + 1}`,
  source: "steam" as const,
  storeId: "1",
  steamRedeemable: true,
  url: `https://store.steampowered.com/app/${steamAppId}/`,
  cheapestPrice: 9.99,
  normalPrice: 19.99,
  savingsPercent: 50,
  thumb: "",
}));

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/get-session**", (route) =>
    route.fulfill({ json: null }),
  );
  await page.route(/\/(?:_next\/image|api\/art\/)/, (route) =>
    route.fulfill({
      contentType: "image/gif",
      body: Buffer.from(
        "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
        "base64",
      ),
    }),
  );
  const pausedUntil = Date.now() + 25 * 60_000;
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      searchDeals: t.procedure
        .input(SearchDealsInputSchema)
        .query(({ input }) => ({
          offers: input?.page
            ? []
            : steamSales.map((sale) => ({ ...sale, checkedAt: Date.now() })),
          live: true,
          coverage: "steam" as const,
          snapshotAt: null,
          otherStoresRetryAt: new Date(pausedUntil).toISOString(),
        })),
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(() => ({ prices: null })),
      getCollectionFeed: t.procedure
        .input(CollectionFeedInputSchema)
        .query(() => ({ items: [], unavailable: [] })),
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
});

test("Home leads with the completed share of an uneven backlog", async ({
  page,
}) => {
  await page.setViewportSize({ width: 840, height: 900 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await seedGuest(
    page,
    Array.from({ length: 12 }, (_, index) => ({
      steamAppId: 5000 + index,
      title: `Game ${index + 1}`,
      isOwned: index < 10,
      completionStatus:
        index === 0 ? "playing" : index < 3 ? "backlog" : "completed",
    })),
  );
  await page.goto("/");

  const counts = page.locator(".collection-counts");
  const totals = counts.locator(".collection-counts-line");
  await expect(totals.getByRole("link", { name: "10 owned" })).toBeVisible();
  await expect(
    totals.getByRole("link", { name: "2 on your wishlist" }),
  ).toBeVisible();
  const heading = counts.locator(".backlog-balance-heading");
  await expect(heading.getByText("Backlog", { exact: true })).toBeVisible();
  await expect(heading.locator(".backlog-cleared")).toHaveText("70% cleared");

  const segments = counts.locator(".backlog-balance > span");
  await expect(segments).toHaveCount(3);
  await expect(segments.first()).toHaveAttribute("data-status", "completed");
  await expect(segments.first()).toHaveCSS(
    "background-color",
    "rgb(200, 237, 120)",
  );
  const [completed, playing, unplayed] = await segments.evaluateAll((fills) =>
    fills.map((fill) => fill.getBoundingClientRect().width),
  );
  expect(completed).toBeGreaterThan(Math.max(playing ?? 0, unplayed ?? 0));
  await expect(
    counts.locator('.backlog-legend .backlog-key[data-status="completed"]'),
  ).toHaveCSS("background-color", "rgb(200, 237, 120)");
});

test("Steam fallback joins the warning and check time above the split-width search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 840, height: 900 });
  await seedGuest(page, []);
  await page.goto("/deals");

  const main = page.locator(".deals-page");
  const status = main.locator(".deals-fallback-status");
  const search = main.getByTestId("deal-search-input");
  const notice = status.getByRole("note");
  const warningAndCheck =
    /Other stores are rate-limiting us\. Next check about/i;
  await expect(notice).toContainText(warningAndCheck);
  const visibleText = await main.innerText();
  expect(visibleText.match(/next check/gi)).toHaveLength(1);
  expect(visibleText.match(/Other stores are rate-limiting us/gi)).toHaveLength(
    1,
  );

  const cuts = status.getByRole("list", { name: "Deepest Steam cuts" });
  const capsules = cuts.getByRole("link");
  await expect(capsules).toHaveCount(3);
  await expect(capsules.first()).toHaveCSS("aspect-ratio", "16 / 9");
  await expect(status.locator("..")).toHaveCSS("height", "252px");
  await expect(search).toBeVisible();
  const statusBox = await status.boundingBox();
  const searchBox = await search.boundingBox();
  if (!statusBox || !searchBox) throw new Error("Missing status or search box");
  const clearance = searchBox.y - (statusBox.y + statusBox.height);
  expect(clearance).toBeGreaterThanOrEqual(0);
  expect(clearance).toBeLessThanOrEqual(32);

  for (const width of [639, 640, 899, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(main.getByRole("note")).toContainText(warningAndCheck);
    expect((await main.innerText()).match(/next check/gi)).toHaveLength(1);
  }
});
