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
const minute = 60_000;
const day = 24 * 60 * minute;
const game = { steamAppId: 1091500, title: "Cyberpunk 2077", isOwned: true };
const hades = { steamAppId: 1145360, title: "Hades", isOwned: true };
const followedIds = [game.steamAppId, hades.steamAppId];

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
    category: "patch_note" as const,
    publishedAt: new Date(now.getTime() - day),
  };
}

function communityPost(title = "A letter from the community") {
  return {
    ...makePost(game, title),
    id: "community",
    category: "general" as const,
    official: false,
  };
}

type Patch = ReturnType<typeof makePost>;
interface CollectionFixture {
  items: Patch[];
  unavailable: number[];
}

const partialCollection = {
  items: [makePost()],
  unavailable: [hades.steamAppId],
};
const unavailableCollection = { items: [], unavailable: followedIds };
const unavailableGame = { available: false, patchNotes: [], events: [] };

async function mockUpdates(
  page: Page,
  {
    collection = () => partialCollection,
    gameFeed = () => unavailableGame,
  }: {
    collection?: () => CollectionFixture | Promise<CollectionFixture>;
    gameFeed?: (id: number) => {
      available: boolean;
      patchNotes: Patch[];
      events: ReturnType<typeof communityPost>[];
    };
  } = {},
) {
  await page.addInitScript(
    ({ items, seen, exportedAt }) => {
      localStorage.setItem(
        "backlog-guest-v1",
        JSON.stringify({ version: 1, exportedAt, items }),
      );
      localStorage.setItem("backlog-news-seen", seen);
    },
    {
      items: [game, hades],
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
        .query(({ input }) => gameFeed(input.steamAppId ?? game.steamAppId)),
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
    await route.fulfill({
      status: errors.has("SERVICE_UNAVAILABLE") ? 503 : response.status,
      headers: Object.fromEntries(response.headers),
      body: await response.text(),
    });
  });
}

const timeline = (page: Page) =>
  page.getByRole("group", { name: /^Posts in the last 30 days/ });
const news = (page: Page) => page.getByRole("region", { name: "Game news" });
const feedColumn = (page: Page) => page.locator(".updates-layout > section");
const retryLabel = { name: "Try again", exact: true };
const checkingLabel = { name: "Checking…", exact: true };

function holdResponse() {
  let release: () => void = () => undefined;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { pending, release };
}

test.use({ timezoneId: "UTC", viewport: { width: 1024, height: 900 } });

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

test("an all-unavailable collection response keeps the last readable feed until recovery", async ({
  page,
}) => {
  let response = partialCollection;
  let pending: Promise<void> | undefined;
  await mockUpdates(page, {
    collection: async () => {
      await pending;
      return response;
    },
  });
  await page.goto("/updates");
  const entry = page.getByRole("tabpanel").getByRole("heading", {
    name: "Cyberpunk 2077 Patch 1",
  });
  const blip = timeline(page).getByRole("button", { name: /Patch 1/ });
  await expect(entry).toBeVisible();
  await expect(blip).toHaveCount(1);
  const gap = feedColumn(page).getByRole("note");
  await expect(gap).toContainText("Steam news for Hades");

  await page.clock.setFixedTime(new Date(now.getTime() + minute));
  const outage = holdResponse();
  pending = outage.pending;
  response = unavailableCollection;
  try {
    await gap.getByRole("button", retryLabel).click();
    await expect(gap.getByRole("button", checkingLabel)).toBeDisabled();
    await expect(entry).toBeVisible();
  } finally {
    outage.release();
  }
  const notice = news(page).getByRole("status");
  await expect(notice).toHaveText(
    "Couldn't refresh Cyberpunk 2077 at 12:01 PM · showing its posts from 12:00 PM",
  );
  await expect(notice.locator("time").last()).toHaveAttribute(
    "datetime",
    now.toISOString(),
  );
  await expect(entry).toBeVisible();
  await expect(blip).toHaveCount(1);
  await expect(gap).toContainText("Steam news for Hades");
  await expect(gap.getByRole("button")).toHaveCount(0);

  const recovery = holdResponse();
  pending = recovery.pending;
  response = {
    items: [makePost(hades, "Hades Patch 2")],
    unavailable: [game.steamAppId],
  };
  try {
    await news(page).getByRole("button", retryLabel).click();
    await expect(news(page).getByRole("button", checkingLabel)).toBeDisabled();
    await expect(notice).toBeVisible();
    await expect(entry).toBeVisible();
    await expect(blip).toHaveCount(1);
  } finally {
    recovery.release();
  }
  // Hades answers, Cyberpunk doesn't: Cyberpunk's kept posts stay beside
  // the fresh Hades post, qualified by name (kept per game, not per response).
  // Wait for the response first, so the text checked is the settled one.
  await expect(gap).toHaveCount(0);
  await expect(notice).toHaveText(
    "Couldn't refresh Cyberpunk 2077 at 12:01 PM (2 tries) · showing its posts from 12:00 PM",
  );
  await expect(entry).toBeVisible();
  await expect(blip).toHaveCount(1);
  await expect(
    page.getByRole("tabpanel").getByRole("heading", { name: /Patch 2/ }),
  ).toBeVisible();
  await expect(
    timeline(page).getByRole("button", { name: /Patch 2/ }),
  ).toHaveCount(1);

  // Both answer: the notice clears and both games' posts are fresh.
  response = {
    items: [
      makePost(game, "Cyberpunk 2077 Patch 1"),
      makePost(hades, "Hades Patch 2"),
    ],
    unavailable: [],
  };
  await news(page).getByRole("button", retryLabel).click();
  await expect(notice).toHaveCount(0);
  await expect(entry).toBeVisible();
  await expect(
    page.getByRole("tabpanel").getByRole("heading", { name: /Patch 2/ }),
  ).toBeVisible();
});

test("an unavailable game response keeps its posts and selection until recovery", async ({
  page,
}) => {
  let available = true;
  let community = communityPost();
  await mockUpdates(page, {
    gameFeed: (id) =>
      available && id === game.steamAppId
        ? { available: true, patchNotes: [makePost()], events: [community] }
        : unavailableGame,
  });
  await page.goto(`/updates?game=${game.steamAppId}&tab=events`);
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByText(/^No events or announcements/)).toBeVisible();
  const communityFilter = page.getByRole("checkbox", {
    name: "Include community and press posts",
  });
  await communityFilter.check();
  const entry = panel.getByRole("heading", { name: community.title });
  const blip = timeline(page).getByRole("button", {
    name: /A letter from the community/,
  });
  await expect(entry).toBeVisible();
  await expect(blip).toHaveCount(1);

  available = false;
  await page.clock.setFixedTime(new Date(now.getTime() + minute));
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    window.dispatchEvent(new Event("visibilitychange"));
  });
  const notice = news(page).getByRole("status");
  await expect(notice).toHaveText(
    "Couldn't refresh at 12:01 PM · showing posts from 12:00 PM",
  );
  await expect(notice.locator("time").last()).toHaveAttribute(
    "datetime",
    now.toISOString(),
  );
  const gamePicker = page.getByRole("combobox", { name: "Show news for" });
  await expect(gamePicker).toHaveValue(String(game.steamAppId));
  await expect(page.getByTestId("tab-events")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(communityFilter).toBeChecked();
  await expect(entry).toBeVisible();
  await expect(blip).toHaveCount(1);

  available = true;
  community = communityPost("A new community update");
  await news(page).getByRole("button", retryLabel).click();
  await expect(notice).toHaveCount(0);
  await expect(entry).toHaveCount(0);
  await expect(blip).toHaveCount(0);
  const freshEntry = panel.getByRole("heading", { name: community.title });
  const freshBlip = timeline(page).getByRole("button", {
    name: /A new community update/,
  });
  await expect(freshEntry).toBeVisible();
  await expect(freshBlip).toHaveCount(1);
  await expect(communityFilter).toBeChecked();

  await gamePicker.selectOption(String(hades.steamAppId));
  await expect(feedColumn(page).getByRole("alert")).toContainText(
    "Steam news didn't load.",
  );
  await expect(freshEntry).toHaveCount(0);
  await expect(freshBlip).toHaveCount(0);
  await expect(notice).toHaveCount(0);
});

test("a first-load provider outage shows No signal and recovers to a genuinely empty feed", async ({
  page,
}) => {
  let response: CollectionFixture = unavailableCollection;
  await mockUpdates(page, { collection: () => response });
  await page.goto("/updates");
  const panel = feedColumn(page).getByRole("alert");
  await expect(panel).toContainText("Steam news didn't load.");
  const ruler = page.getByRole("group", { name: "Updates timeline" });
  await expect(ruler.getByText("No signal", { exact: true })).toBeVisible();
  await expect(
    ruler.getByText("Waiting for Steam", { exact: true }),
  ).toBeVisible();

  response = { items: [], unavailable: [] };
  await panel.getByRole("button", retryLabel).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("tabpanel")).toContainText(
    "No patch notes from your games recently.",
  );
  await expect(
    timeline(page).getByText("No posts from your games", { exact: true }),
  ).toBeVisible();
});

test("a terminal retry keeps the outage panel and disables its button while checking", async ({
  page,
}) => {
  let retrying = false;
  const response = holdResponse();
  await mockUpdates(page, {
    collection: async () => {
      if (!retrying) throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
      await response.pending;
      return partialCollection;
    },
  });
  try {
    await page.goto("/updates");
    const panel = feedColumn(page).getByRole("alert");
    await expect(panel).toContainText("Steam news didn't load.");
    const retry = panel.getByRole("button", retryLabel);
    const position = await retry.boundingBox();
    retrying = true;
    await retry.click();
    const checking = panel.getByRole("button", checkingLabel);
    await expect(checking).toBeDisabled();
    expect(await checking.boundingBox()).toEqual(position);
    await expect(feedColumn(page).getByText("Loading Steam news…")).toHaveCount(
      0,
    );
    await expect(
      page.getByText("Waiting for Steam", { exact: true }),
    ).toBeVisible();
  } finally {
    response.release();
  }
  await expect(
    page.getByRole("tabpanel").getByRole("heading", { name: /Patch 1/ }),
  ).toBeVisible();
});

test("cached partial and retained feeds both hide retries while offline", async ({
  page,
  context,
}) => {
  let response = partialCollection;
  await mockUpdates(page, { collection: () => response });
  await page.goto("/updates");
  const entry = page
    .getByRole("tabpanel")
    .getByRole("heading", { name: /Patch 1/ });
  const gap = feedColumn(page).getByRole("note");
  await expect(entry).toBeVisible();
  await expect(gap.getByRole("button", retryLabel)).toBeVisible();

  await context.setOffline(true);
  await expect(gap).toBeVisible();
  await expect(entry).toBeVisible();
  await expect(feedColumn(page).getByRole("button", retryLabel)).toHaveCount(0);

  await context.setOffline(false);
  response = unavailableCollection;
  await gap.getByRole("button", retryLabel).click();
  const notice = news(page).getByRole("status");
  await expect(notice).toContainText("Couldn't refresh");
  await expect(news(page).getByRole("button", retryLabel)).toBeVisible();

  await context.setOffline(true);
  await expect(feedColumn(page).getByRole("button", retryLabel)).toHaveCount(0);
  await expect(notice).toBeVisible();
  await expect(entry).toBeVisible();
  await expect(
    timeline(page).getByRole("button", { name: /Patch 1/ }),
  ).toHaveCount(1);
});

test("kept posts survive leaving Updates and coming back during an outage", async ({
  page,
}) => {
  let response = partialCollection;
  await mockUpdates(page, { collection: () => response });
  await page.goto("/updates");
  const entry = page.getByRole("tabpanel").getByRole("heading", {
    name: "Cyberpunk 2077 Patch 1",
  });
  await expect(entry).toBeVisible();

  // Steam goes down while the player reads: the kept post stays.
  response = unavailableCollection;
  await feedColumn(page)
    .getByRole("note")
    .getByRole("button", retryLabel)
    .click();
  const notice = news(page).getByRole("status");
  await expect(notice).toContainText("Couldn't refresh Cyberpunk 2077");
  await expect(entry).toBeVisible();

  // A patch note and Back (here: Home and back) remounts the page.
  await page.getByTestId("nav-home").click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByTestId("nav-updates").click();
  await expect(page).toHaveURL(/\/updates/);
  await expect(entry).toBeVisible();
  await expect(news(page).getByRole("status")).toContainText(
    "Couldn't refresh Cyberpunk 2077",
  );
  await expect(page.getByText("Steam news didn't load")).toHaveCount(0);
});

test("a retry that fails within the same minute still changes the notice", async ({
  page,
}) => {
  let response = partialCollection;
  await mockUpdates(page, { collection: () => response });
  await page.goto("/updates");
  await expect(
    page.getByRole("tabpanel").getByRole("heading", {
      name: "Cyberpunk 2077 Patch 1",
    }),
  ).toBeVisible();

  response = unavailableCollection;
  await feedColumn(page)
    .getByRole("note")
    .getByRole("button", retryLabel)
    .click();
  const notice = news(page).getByRole("status");
  await expect(notice).toContainText("Couldn't refresh Cyberpunk 2077 at");
  await expect(notice).not.toContainText("tries");

  // The clock is fixed, so the attempt time can't change; the count does.
  await news(page).getByRole("button", retryLabel).click();
  await expect(notice).toContainText("(2 tries)");
  await news(page).getByRole("button", retryLabel).click();
  await expect(notice).toContainText("(3 tries)");
});

test("a retry that fails right after Back still changes the notice", async ({
  page,
}) => {
  let response = partialCollection;
  await mockUpdates(page, { collection: () => response });
  await page.goto("/updates");
  const entry = page.getByRole("tabpanel").getByRole("heading", {
    name: "Cyberpunk 2077 Patch 1",
  });
  await expect(entry).toBeVisible();

  response = unavailableCollection;
  await feedColumn(page)
    .getByRole("note")
    .getByRole("button", retryLabel)
    .click();
  const notice = news(page).getByRole("status");
  // Read and refreshed in the same minute: one time is enough.
  await expect(notice).toHaveText(
    "Couldn't refresh Cyberpunk 2077 at 12:00 PM · still showing its posts",
  );

  await page.getByTestId("nav-home").click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByTestId("nav-updates").click();
  await expect(entry).toBeVisible();
  await expect(notice).toHaveText(
    "Couldn't refresh Cyberpunk 2077 at 12:00 PM · still showing its posts",
  );
  // The count is kept per game, so the first retry after Back is announced.
  await news(page).getByRole("button", retryLabel).click();
  await expect(notice).toHaveText(
    "Couldn't refresh Cyberpunk 2077 at 12:00 PM (2 tries) · still showing its posts",
  );
});

test("a read from another day is dated, and a tab without kept posts doesn't claim them", async ({
  page,
}) => {
  let response = partialCollection;
  await mockUpdates(page, { collection: () => response });
  await page.goto("/updates");
  await expect(
    page.getByRole("tabpanel").getByRole("heading", {
      name: "Cyberpunk 2077 Patch 1",
    }),
  ).toBeVisible();

  await page.clock.setFixedTime(new Date(now.getTime() + day + minute));
  response = unavailableCollection;
  await feedColumn(page)
    .getByRole("note")
    .getByRole("button", retryLabel)
    .click();
  const notice = news(page).getByRole("status");
  await expect(notice).toHaveText(
    "Couldn't refresh Cyberpunk 2077 at 12:01 PM · showing its posts from Oct 29, 12:00 PM",
  );
  // Cyberpunk has no kept events, so the Events tab doesn't say "showing".
  await page.getByTestId("tab-events").click();
  await expect(notice).toHaveText(
    "Couldn't refresh Cyberpunk 2077 at 12:01 PM",
  );
});

test("a newly followed game loads quietly, then is named when its request fails", async ({
  page,
}) => {
  const hollow = { steamAppId: 367520, title: "Hollow Knight", isOwned: true };
  // Wide enough for the game pills (the select replaces them below).
  await page.setViewportSize({ width: 1440, height: 900 });
  let failing = false;
  const failure = holdResponse();
  await mockUpdates(page, {
    collection: async () => {
      if (!failing)
        return {
          items: [makePost(), makePost(hades, "Hades Patch 2")],
          unavailable: [],
        };
      await failure.pending;
      throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
    },
  });
  await page.goto("/updates");
  const entry = page.getByRole("tabpanel").getByRole("heading", {
    name: "Cyberpunk 2077 Patch 1",
  });
  await expect(entry).toBeVisible();

  // Follow Hollow Knight (as another tab would): a new request starts.
  failing = true;
  await page.evaluate(
    ({ items, exportedAt }) => {
      localStorage.setItem(
        "backlog-guest-v1",
        JSON.stringify({ version: 1, exportedAt, items }),
      );
      window.dispatchEvent(
        new StorageEvent("storage", { key: "backlog-guest-v1" }),
      );
    },
    { items: [game, hades, hollow], exportedAt: now.toISOString() },
  );
  const pill = page
    .getByRole("group", { name: "Show news for" })
    .getByRole("button", { name: hollow.title });
  try {
    await expect(pill).toHaveAccessibleDescription("Loading patch notes count");
    await expect(feedColumn(page).getByRole("note")).toHaveCount(0);
    await expect(news(page).getByRole("status")).toHaveCount(0);
    await expect(entry).toBeVisible();
  } finally {
    failure.release();
  }

  // The request fails (after its retry): the kept games are qualified and
  // the new one is named, never left to read as quiet.
  await expect(feedColumn(page).getByRole("note")).toHaveText(
    "Steam news for Hollow Knight couldn’t be loaded.",
    { timeout: 10_000 },
  );
  await expect(news(page).getByRole("status")).toHaveText(
    "Couldn't refresh Cyberpunk 2077 and Hades at 12:00 PM · still showing their posts",
  );
  await expect(pill).toHaveAccessibleDescription(
    "Patch notes count unavailable",
  );
  await expect(entry).toBeVisible();
});
