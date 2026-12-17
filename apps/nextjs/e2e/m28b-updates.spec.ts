import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { initTRPC, TRPCError } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import SuperJSON from "superjson";
import { z } from "zod/v4";

import {
  CollectionFeedInputSchema,
  digestNews,
  SteamFeedInputSchema,
} from "@acme/validators";

const now = new Date("2026-10-29T12:00:00Z");
const day = 24 * 60 * 60 * 1000;
const game = { steamAppId: 1091500, title: "Cyberpunk 2077", isOwned: true };
const hades = { steamAppId: 1145360, title: "Hades", isOwned: true };

function makePost(played = game, title = `${played.title} Patch 1`) {
  const cleanSummary = "Performance improvements and bug fixes.";
  return {
    id: "patch-1",
    steamAppId: played.steamAppId,
    title,
    cleanSummary,
    digest: digestNews(cleanSummary, ""),
    patchCounts: null,
    url: `https://store.steampowered.com/news/app/${played.steamAppId}`,
    official: true,
    source: "steam" as const,
    category: "patch_note" as "patch_note" | "event" | "general",
    publishedAt: new Date(now.getTime() - day),
  };
}

type NewsItem = ReturnType<typeof makePost>;
interface CollectionFixture {
  items: NewsItem[];
  unavailable: number[];
}

async function mockUpdates(
  page: Page,
  {
    games = [game],
    collection = () => ({ items: [makePost()], unavailable: [] }),
    gameOutage = () => false,
  }: {
    games?: (typeof game)[];
    collection?: () =>
      | CollectionFixture
      | "error"
      | Promise<CollectionFixture | "error">;
    gameOutage?: () => boolean;
  } = {},
) {
  await page.addInitScript(
    ({ items, seen, exportedAt }) => {
      localStorage.setItem(
        "backlog-guest-v1",
        JSON.stringify({ version: 1, exportedAt, items }),
      );
      if (!localStorage.getItem("backlog-news-seen")) {
        localStorage.setItem("backlog-news-seen", seen);
      }
    },
    {
      items: games,
      seen: String(now.getTime() - 31 * day),
      exportedAt: now.toISOString(),
    },
  );
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      getCollectionFeed: t.procedure
        .input(CollectionFeedInputSchema)
        .query(async ({ input }) => {
          const result = await collection();
          if (result === "error")
            throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
          return {
            items: result.items.filter((post) =>
              input.steamAppIds.includes(post.steamAppId),
            ),
            unavailable: result.unavailable.filter((id) =>
              input.steamAppIds.includes(id),
            ),
          };
        }),
      getSteamFeed: t.procedure
        .input(SteamFeedInputSchema)
        .query(({ input }) => {
          if (gameOutage())
            throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
          const played =
            games.find((item) => item.steamAppId === input.steamAppId) ?? game;
          const patch = makePost(played);
          return {
            available: true,
            patchNotes: [patch],
            events: [
              {
                ...patch,
                id: "community",
                title: "A letter from the community",
                category: "general",
                official: false,
              },
            ],
          };
        }),
      // The navbar can still see starter samples while hydration settles.
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(() => ({
          prices: {
            title: "Game",
            currentPrice: 19.99,
            historicalLow: 14.99,
            historicalLowSource: "cheapshark",
            steamPrice: 24.99,
            source: "cheapshark",
            verifiedAt: now.toISOString(),
            offersCheckedAt: now.toISOString(),
            steamCheckedAt: now.toISOString(),
            deals: [],
          },
        })),
    }),
  });
  await page.route("**/api/trpc/**", async (route) => {
    const request = route.request();
    const errors = new Set<string>();
    const response = await fetchRequestHandler({
      endpoint: "/api/trpc",
      router,
      createContext: () => ({}),
      onError({ error }) {
        errors.add(error.code);
      },
      req: new Request(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
      }),
    });
    const body = await response.text();
    await route.fulfill({
      status: errors.has("SERVICE_UNAVAILABLE") ? 503 : response.status,
      headers: Object.fromEntries(response.headers),
      body,
    });
  });
}

const masthead = (page: Page) => page.locator(".updates-page .page-heading");
const feedColumn = (page: Page) => page.locator(".updates-layout > section");
const timeline = (page: Page) =>
  page.getByRole("group", { name: /^Posts in the last 30 days/ });

test.use({ timezoneId: "UTC" });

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
});

for (const width of [1440, 390]) {
  test.describe(`Updates at ${width}px`, () => {
    test.use({ hasTouch: width === 390, viewport: { width, height: 900 } });

    test("keeps the loading masthead height and gives a 503 one retry in the feed", async ({
      page,
    }) => {
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      await mockUpdates(page, {
        collection: async (): Promise<"error"> => {
          await held;
          return "error";
        },
      });
      await page.goto("/updates");
      const header = masthead(page);
      const space = header.locator(".updates-timeline-space");
      let loadingHeight: number;
      let loadingSlot: number;
      try {
        await expect(space).toBeVisible();
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        loadingHeight = await header.evaluate(
          (node) => node.getBoundingClientRect().height,
        );
        loadingSlot = await space.evaluate(
          (node) => node.getBoundingClientRect().height,
        );
      } finally {
        release();
      }

      const panel = feedColumn(page).getByRole("alert");
      await expect(panel).toHaveClass("offline-panel");
      await expect(panel).toContainText(
        "Steam news didn't load. Your games, filters and read state are saved; posts appear as soon as Steam responds.",
      );
      const retry = panel.getByRole("button", {
        name: "Try again",
        exact: true,
      });
      await expect(retry).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Try again", exact: true }),
      ).toHaveCount(1);
      if (width === 390)
        expect((await retry.boundingBox())?.height).toBeGreaterThanOrEqual(44);

      const ruler = header.getByRole("group", { name: "Updates timeline" });
      await expect(ruler.getByText("No signal", { exact: true })).toBeVisible();
      await expect(
        ruler.getByText("Waiting for Steam", { exact: true }),
      ).toBeVisible();
      await expect(ruler.locator(".updates-timeline-day")).toHaveCount(30);
      await expect(ruler.locator(".updates-timeline-axis span")).toHaveText([
        "30 days ago",
        "Now",
      ]);
      expect(
        await ruler.evaluate((node) => node.getBoundingClientRect().height),
      ).toBe(loadingSlot);
      expect(
        await header.evaluate((node) => node.getBoundingClientRect().height),
      ).toBe(loadingHeight);
      await expect(
        page.getByText("Patch notes in the last 30 days", { exact: true }),
      ).toHaveCount(0);
    });
  });
}

test("offline news has no retry and loads on reconnect", async ({
  page,
  context,
}) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await mockUpdates(page, {
    collection: async () => {
      await held;
      return { items: [makePost()], unavailable: [] };
    },
  });
  const requested = page.waitForRequest((request) =>
    request.url().includes("backlog.getCollectionFeed"),
  );
  try {
    await page.goto("/updates");
    await requested;
    await context.setOffline(true);
    const panel = feedColumn(page).locator(".offline-panel");
    await expect(panel).toHaveText(
      "You're offline. News loads when you reconnect.",
    );
    await expect(panel.getByRole("button")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Try again", exact: true }),
    ).toHaveCount(0);
    await expect(
      masthead(page).getByText("Offline", { exact: true }),
    ).toBeVisible();
    await context.setOffline(false);
  } finally {
    release();
  }
  await expect(
    page
      .getByRole("tabpanel")
      .getByRole("heading", { name: "Cyberpunk 2077 Patch 1" }),
  ).toBeVisible();
});

test("a failed collection retry keeps readable posts and clears its notice after recovery", async ({
  page,
}) => {
  await page.clock.setFixedTime(now);
  const patch = makePost();
  const event: NewsItem = {
    ...patch,
    id: "festival",
    category: "event",
    title: "Night City Festival",
  };
  let outage = false;
  let unavailable = [hades.steamAppId];
  await mockUpdates(page, {
    games: [game, hades],
    collection: () =>
      outage ? "error" : { items: [patch, event], unavailable },
  });
  await page.goto("/updates");
  const tab = page.getByTestId("tab-events");
  await expect(
    page.getByRole("tabpanel").getByRole("heading", { name: patch.title }),
  ).toBeVisible();
  await tab.click();
  const entry = page
    .getByRole("tabpanel")
    .getByRole("heading", { name: event.title });
  await expect(entry).toBeVisible();
  const gap = feedColumn(page)
    .getByRole("note")
    .filter({ hasText: /Steam news for Hades/ });
  outage = true;
  await gap.getByRole("button", { name: "Try again" }).click();

  const news = page.getByRole("region", { name: "Game news" });
  const notice = news.getByRole("status");
  // Read and refreshed in the same minute: one time is enough.
  await expect(notice).toHaveText(
    "Couldn't refresh Cyberpunk 2077 at 12:00 PM · still showing its posts",
  );
  await expect(notice.locator("time")).toHaveAttribute(
    "datetime",
    now.toISOString(),
  );
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(entry).toBeVisible();
  await expect(
    timeline(page).getByRole("button", { name: /Night City Festival/ }),
  ).toHaveCount(1);
  await expect(gap).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Try again", exact: true }),
  ).toHaveCount(1);

  outage = false;
  unavailable = [];
  await news.getByRole("button", { name: "Try again" }).click();
  await expect(notice).toHaveCount(0);
  await expect(gap).toHaveCount(0);
  await expect(entry).toBeVisible();
  await expect(timeline(page)).toBeVisible();
});

test("a failed game refresh keeps the game, tab and community filter selected", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.clock.setFixedTime(now);
  let outage = false;
  await mockUpdates(page, { gameOutage: () => outage });
  await page.goto(`/updates?game=${game.steamAppId}&tab=events`);
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByText(/^No events or announcements/)).toBeVisible();
  const filter = page.getByRole("checkbox", {
    name: "Include community and press posts",
  });
  await filter.check();
  const entry = panel.getByRole("heading", {
    name: "A letter from the community",
  });
  await expect(entry).toBeVisible();

  outage = true;
  await page.clock.setFixedTime(new Date(now.getTime() + 31_000));
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    window.dispatchEvent(new Event("visibilitychange"));
  });
  const notice = feedColumn(page).getByRole("status");
  await expect(notice).toContainText("Couldn't refresh");
  await expect(
    page.getByRole("combobox", { name: "Show news for" }),
  ).toHaveValue(String(game.steamAppId));
  await expect(page.getByTestId("tab-events")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(filter).toBeChecked();
  await expect(entry).toBeVisible();
  await expect(
    timeline(page).getByRole("button", { name: /A letter from the community/ }),
  ).toHaveCount(1);

  outage = false;
  await feedColumn(page).getByRole("button", { name: "Try again" }).click();
  await expect(notice).toHaveCount(0);
  await expect(entry).toBeVisible();
});

test("the 30-day patch stays in the same date group after switching tabs", async ({
  page,
}) => {
  await page.clock.install({ time: now });
  await page.clock.setFixedTime(now);
  const patch = {
    ...makePost(),
    publishedAt: new Date(now.getTime() - 30 * day + 1000),
  };
  await mockUpdates(page, {
    collection: () => ({ items: [patch], unavailable: [] }),
  });
  await page.goto("/updates");

  const group = page.getByRole("region", { name: "Last 30 days", exact: true });
  const entry = group.getByRole("heading", { name: patch.title });
  const patches = page.getByTestId("tab-patches");
  await expect(entry).toBeVisible();
  await page.clock.setSystemTime(new Date(now.getTime() + 2000));
  await page.getByTestId("tab-events").click();
  await expect(page.getByTestId("tab-events")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await patches.click();

  await expect(entry).toBeVisible();
  await expect(patches.locator(".tab-count")).toHaveText("1");
  await expect(
    timeline(page).locator(".updates-timeline-legend"),
  ).toContainText("1 patch note");
  await expect(
    timeline(page).getByRole("button", { name: /Cyberpunk 2077 Patch 1/ }),
  ).toHaveCount(1);
});

for (const sequel of [true, false]) {
  test(
    sequel
      ? "a sequel cross-post never creates an unread indicator"
      : "a genuine patch clears both unread indicators when marked read",
    async ({ page }) => {
      await page.clock.setFixedTime(now);
      const patch = makePost(
        hades,
        sequel ? "Hades II v1.0 Is Now Available!" : "Hades Patch 1",
      );
      await mockUpdates(page, {
        games: [hades],
        collection: () => ({ items: [patch], unavailable: [] }),
      });
      await page.goto("/updates");

      const feed = page.getByRole("tabpanel");
      const markRead = page.getByRole("button", { name: "Mark all as read" });
      if (sequel) {
        await expect(
          feed.getByText("No patch notes from your games recently."),
        ).toBeVisible();
        await expect(markRead).toHaveCount(0);
      } else {
        await expect(
          feed.getByRole("heading", { name: patch.title }),
        ).toBeVisible();
        await expect(markRead).toBeVisible();
      }

      const library = page.getByTestId("nav-library");
      const updates = page.getByTestId("nav-updates");
      const dot = updates.locator(".nav-dot");
      const libraryGame = page
        .getByTestId("library-card")
        .filter({ hasText: "Hades" });
      await library.click();
      await expect(libraryGame).toBeVisible();
      await expect(dot).toHaveCount(sequel ? 0 : 1);
      if (sequel) return;

      await updates.click();
      await expect(markRead).toBeVisible();
      await markRead.click();
      await expect(markRead).toHaveCount(0);
      await library.click();
      await expect(libraryGame).toBeVisible();
      await expect(dot).toHaveCount(0);
    },
  );
}
