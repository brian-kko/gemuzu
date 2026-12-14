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
const hour = 60 * 60 * 1000;
const game = { steamAppId: 1091500, title: "Cyberpunk 2077", isOwned: true };

function steamFeed(played: typeof game) {
  const item = {
    steamAppId: played.steamAppId,
    cleanSummary: "Performance improvements and bug fixes.",
    digest: digestNews("Performance improvements and bug fixes.", ""),
    patchCounts: null,
    url: `https://store.steampowered.com/news/app/${played.steamAppId}`,
    official: true,
    source: "steam" as const,
  };
  return {
    available: true,
    patchNotes: [72, 48, 24].map((age, index) => ({
      ...item,
      id: `patch-${index}`,
      category: "patch_note" as const,
      title: `${played.title} Patch ${index + 1}`,
      publishedAt: new Date(now.getTime() - age * hour),
    })),
    events: [
      {
        ...item,
        id: "festival",
        category: "event" as const,
        title: "Night City Festival",
        publishedAt: new Date(now.getTime() - 5 * hour),
      },
      {
        ...item,
        id: "merch",
        category: "general" as const,
        title: "New merchandise",
        publishedAt: new Date(now.getTime() - 6 * hour),
      },
      {
        ...item,
        id: "letter",
        official: false,
        category: "general" as const,
        title: "A letter from the developers",
        publishedAt: new Date(now.getTime() - 4 * hour),
      },
    ],
  };
}

type Feed = ReturnType<typeof steamFeed>;
type NewsItem = Feed["patchNotes"][number] | Feed["events"][number];

async function mockUpdates(
  page: Page,
  {
    games = [game],
    collectionState = () => "available",
    collectionItems = (played) => steamFeed(played).patchNotes,
  }: {
    games?: (typeof game)[];
    collectionState?: () => "available" | "unavailable" | "error";
    collectionItems?: (played: typeof game) => NewsItem[];
  } = {},
) {
  await page.addInitScript(
    ({ items, seen }) => {
      localStorage.setItem(
        "backlog-guest-v1",
        JSON.stringify({
          version: 1,
          exportedAt: "2026-10-22T12:00:00Z",
          items,
        }),
      );
      localStorage.setItem("backlog-news-seen", seen);
    },
    { items: games, seen: String(now.getTime() - 31 * 24 * hour) },
  );
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      getCollectionFeed: t.procedure
        .input(CollectionFeedInputSchema)
        .query(({ input }) => {
          const state = collectionState();
          if (state === "error") throw new TRPCError({ code: "TIMEOUT" });
          if (state === "unavailable")
            return { items: [], unavailable: input.steamAppIds };
          const followed = games.filter((played) =>
            input.steamAppIds.includes(played.steamAppId),
          );
          return { unavailable: [], items: followed.flatMap(collectionItems) };
        }),
      getSteamFeed: t.procedure
        .input(SteamFeedInputSchema)
        .query(({ input }) =>
          steamFeed(
            games.find((played) => played.steamAppId === input.steamAppId) ??
              game,
          ),
        ),
      // The nav can request prices for starter samples during hydration.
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
}

const timeline = (page: Page) =>
  page.getByRole("group", { name: /^Posts in the last 30 days/ });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(now);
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

test("Escape releases the timeline lock and preserves the keyboard focus outline", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockUpdates(page);
  await page.goto("/updates");
  const markRead = page.getByRole("button", { name: "Mark all as read" });
  await markRead.focus();
  await page.keyboard.press("Tab");
  const trace = timeline(page);
  await expect(trace.getByRole("button", { name: /Patch 3/ })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  const post = trace.getByRole("button", { name: /Patch 2/ });
  const blip = trace.locator('[data-post="1091500-patch-1"]');
  await expect(post).toBeFocused();
  await expect(blip).toHaveClass(/is-locked/);
  await page.keyboard.press("Escape");
  await expect(post).toBeFocused();
  await expect(trace.locator(".is-locked")).toHaveCount(0);
  await expect(blip).toHaveCSS("outline-style", "solid");
  await expect(blip).toHaveCSS("outline-width", "2px");
  await expect(blip).toHaveCSS("outline-offset", "2px");
  await page.getByTestId("tab-patches").focus();
  await expect(blip).toHaveCSS("outline-style", "none");
});

test("a hover selection stays locked while the mouse moves to Read patch notes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockUpdates(page);
  await page.goto("/updates");
  const trace = timeline(page);
  await trace.locator('[data-post="1091500-patch-0"]').hover();
  const action = trace.getByRole("link", { name: "Read patch notes" });
  await action.hover();
  await expect(action).toHaveAttribute("href", "#post-1091500-patch-0");
  await action.click();
  const entry = page.locator("#post-1091500-patch-0");
  await expect(entry).toHaveAttribute("data-flash", "");
  await expect(entry).toBeInViewport();
});

test.describe("Updates on a 390 px touch phone", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("steps through posts with 44 px controls and follows the selected action", async ({
    page,
  }) => {
    await mockUpdates(page);
    await page.goto("/updates");
    const trace = timeline(page);
    const previous = trace.getByRole("button", { name: "Previous post" });
    const next = trace.getByRole("button", { name: "Next post" });
    const action = trace.getByRole("link", { name: "Read patch notes" });
    const title = trace.locator(".updates-timeline-title");
    await expect(title).toHaveText("Cyberpunk 2077 Patch 3");
    for (const control of [previous, next, action]) {
      const box = await control.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    await previous.tap();
    await expect(title).toHaveText("Cyberpunk 2077 Patch 2");
    await next.tap();
    await expect(title).toHaveText("Cyberpunk 2077 Patch 3");
    await previous.tap();
    await action.tap();
    const entry = page.locator("#post-1091500-patch-1");
    await expect(entry).toHaveAttribute("data-flash", "");
    await expect(entry).toBeInViewport();

    await trace.locator('[data-post="1091500-patch-0"]').tap();
    await expect(title).toHaveText("Cyberpunk 2077 Patch 1");
    await action.tap();
    const tappedEntry = page.locator("#post-1091500-patch-0");
    await expect(tappedEntry).toHaveAttribute("data-flash", "");
    await expect(tappedEntry).toBeInViewport();
  });

  for (const outage of ["unavailable", "error"] as const) {
    test(`shows a compact outage with retry when collection news is ${outage}`, async ({
      page,
    }) => {
      let recovered = false;
      await mockUpdates(page, {
        collectionState: () => (recovered ? "available" : outage),
      });
      await page.goto("/updates");
      const header = page.locator(".updates-page .page-heading");
      await expect(header.getByRole("status")).toHaveText(
        "Recent activity unavailable",
      );
      await expect(header.getByText("No posts", { exact: false })).toHaveCount(
        0,
      );
      await expect(header.locator(".updates-timeline-space")).toHaveCount(0);
      // 220 px gives the intro and a 44 px retry row room, while catching
      // the old 169 px loading reserve left below the intro.
      expect((await header.boundingBox())?.height).toBeLessThan(220);
      recovered = true;
      await header.getByRole("button", { name: "Try again" }).tap();
      await expect(timeline(page)).toBeVisible();
      await expect(header.getByText("Recent activity unavailable")).toHaveCount(
        0,
      );
    });
  }
});

test("the chart, header and feed agree on a patch posted 719 hours ago", async ({
  page,
}) => {
  await mockUpdates(page, {
    collectionItems: (played) => [
      ...steamFeed(played)
        .patchNotes.slice(0, 2)
        .map((post, index) => ({
          ...post,
          publishedAt: new Date(now.getTime() - (719 + index * 2) * hour),
        })),
      ...steamFeed(played).events.filter((post) => post.official),
    ],
  });
  await page.goto("/updates");
  const trace = timeline(page);
  await expect(trace.locator('[data-post="1091500-patch-0"]')).toBeVisible();
  await expect(trace.locator('[data-post="1091500-patch-1"]')).toHaveCount(0);
  await expect(page.locator(".page-stat")).toHaveText(
    "1 patch in the last 30 days",
  );
  await expect(
    page.getByTestId("tab-patches").locator(".tab-count"),
  ).toHaveText("1");
  await expect(
    page
      .getByRole("region", { name: "Last 30 days", exact: true })
      .getByRole("heading", { name: "Cyberpunk 2077 Patch 1" }),
  ).toBeVisible();
  await expect(trace.locator(".updates-timeline-legend")).toContainText(
    "1 event · 1 announcement",
  );
});

test("the timeline follows the individual feed for a game outside the prioritized 24", async ({
  page,
}) => {
  const games = Array.from({ length: 25 }, (_, index) => ({
    steamAppId: index + 1000,
    title: `Game ${String(index + 1).padStart(2, "0")}`,
    isOwned: true,
  }));
  await mockUpdates(page, { games });
  await page.goto("/updates?game=1024&tab=events");
  await expect(
    page.getByRole("combobox", { name: "Show news for" }),
  ).toHaveValue("1024");
  const trace = timeline(page);
  const panel = page.getByRole("tabpanel");
  await expect(
    trace.getByRole("button", { name: /Game 25 Patch 1/ }),
  ).toHaveCount(1);
  await expect(
    trace.getByRole("button", { name: /Game 24 Patch/ }),
  ).toHaveCount(0);
  await expect(
    panel.getByRole("heading", { name: "Night City Festival" }),
  ).toBeVisible();
  const community = { name: /A letter from the developers/i };
  await expect(trace.getByRole("button", community)).toHaveCount(0);
  await page
    .getByRole("checkbox", { name: "Include community and press posts" })
    .check();
  await expect(trace.getByRole("button", community)).toHaveCount(1);
  await expect(panel.getByRole("heading", community)).toBeVisible();
});
