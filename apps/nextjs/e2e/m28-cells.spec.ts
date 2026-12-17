import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { initTRPC } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import SuperJSON from "superjson";
import { z } from "zod/v4";

import {
  PriceHistoryInputSchema,
  UpsertBacklogItemSchema,
} from "@acme/validators";

const greenMan = { steamAppId: 553850, title: "Helldivers 2", storeID: "3" };
const epic = { steamAppId: 1145360, title: "Hades", storeID: "25" };

interface Watch {
  steamAppId: number;
  title: string;
  storeID: string;
  targetPrice?: number;
  steamPrice?: number;
  historyUnavailable?: boolean;
}

async function mockWishlist(page: Page, watches: Watch[]) {
  let items = watches.map(({ steamAppId, title, targetPrice }) => ({
    steamAppId,
    title,
    isOwned: false,
    targetPrice: targetPrice ?? null,
  }));

  await page.context().addCookies([
    {
      name: "better-auth.session_token",
      value: "playwright-session",
      url: "http://localhost:3000",
    },
  ]);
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
  await page.route(/\/(?:api\/art\/|_next\/image\?)/, (route) =>
    route.fulfill({
      contentType: "image/gif",
      body: Buffer.from(
        "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
        "base64",
      ),
    }),
  );

  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      getBacklog: t.procedure.query(() =>
        items.map((item) => ({
          ...item,
          id: `item-${item.steamAppId}`,
          userId: "test-user",
          createdAt: new Date(),
          amountPaid: null,
          completionStatus: "backlog",
          notifyPatches: true,
          notifyEvents: true,
          purchaseStore: null,
          platform: null,
        })),
      ),
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => {
          const game = watches.find(
            ({ steamAppId }) => steamAppId === input.steamAppId,
          );
          if (!game) return { prices: null };
          const checkedAt = new Date().toISOString();
          return {
            prices: {
              title: game.title,
              currentPrice: 39.99,
              historicalLow: 14.99,
              historicalLowSource: "cheapshark",
              steamPrice: game.steamPrice ?? 59.99,
              source: "cheapshark",
              verifiedAt: checkedAt,
              offersCheckedAt: checkedAt,
              steamCheckedAt: checkedAt,
              deals: [
                {
                  storeID: game.storeID,
                  dealID: `deal-${game.steamAppId}`,
                  price: 39.99,
                  retailPrice: 59.99,
                  savings: 33,
                  url: `https://www.cheapshark.com/redirect?dealID=deal-${game.steamAppId}`,
                },
              ],
            },
          };
        }),
      getPriceHistory: t.procedure
        .input(PriceHistoryInputSchema)
        .query(({ input }) => ({
          points: [],
          steps: [],
          observedSince: null,
          allTimeLow: null,
          historyUnavailable: watches.some(
            (game) =>
              game.steamAppId === input.steamAppId && game.historyUnavailable,
          ),
        })),
      upsertBacklogItem: t.procedure
        .input(UpsertBacklogItemSchema)
        .mutation(({ input }) => {
          items = items.map((item) =>
            item.steamAppId === input.steamAppId
              ? { ...item, targetPrice: input.targetPrice ?? null }
              : item,
          );
          return items.find(
            ({ steamAppId }) => steamAppId === input.steamAppId,
          );
        }),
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
}

async function expectReadable(text: Locator) {
  await expect(text).toBeVisible();
  await expect(text).toHaveCSS("text-overflow", "clip");
  const fits = await text.evaluate(
    (element) =>
      element.scrollWidth <= element.clientWidth &&
      // The mono price's font box pokes 2–3px past its line without
      // clipping (overflow stays visible, inside the 4px row gap); a wrapped
      // line would add ~24px.
      element.scrollHeight <= element.clientHeight + 4,
  );
  expect(fits).toBe(true);
}

async function expectTouchSize(control: Locator) {
  await expect(control).toBeVisible();
  const box = await control.boundingBox();
  if (!box) throw new Error("Price watch control is missing");
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
}

const phoneHint = "Set a target: tap or drag the cells";
const upsertRoute = "**/api/trpc/**upsertBacklogItem**";
const priceWatch = (page: Page) =>
  page.getByRole("group", { name: "Price watch" });

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test("narrow phones keep recovery buttons and the saved price readable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await mockWishlist(page, [
    { ...epic, historyUnavailable: true, targetPrice: 125.99 },
  ]);
  await page.goto("/wishlist");
  const watch = priceWatch(page);
  await expectTouchSize(page.getByRole("link", { name: "Gemuzu home" }));
  await expect(watch.getByText("Retry history")).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  for (const label of ["Retry history", "Clear target"]) {
    const action = watch.getByRole("button", { name: label });
    await expectTouchSize(action);
    await expectReadable(action);
  }
  await expectReadable(
    page.locator('[data-field="target"] .watch-secondary-value'),
  );
  expect(await watch.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

for (const theme of ["dark", "light"]) {
  test.describe(`Wishlist cells at 390px in ${theme} mode`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        (mode) => localStorage.setItem("theme-mode", mode),
        theme,
      );
    });

    test("long sellers and editor states fit the masthead", async ({
      page,
    }) => {
      await mockWishlist(page, [
        greenMan,
        { ...epic, historyUnavailable: true },
      ]);
      await page.goto("/wishlist");
      await expect(page.locator("html")).toHaveClass(
        new RegExp(`\\b${theme}\\b`),
      );
      const watch = priceWatch(page);
      const picker = watch.getByRole("combobox", { name: "Game" });
      const price = watch.locator(".target-cells-price");
      const status = watch.getByRole("status");
      const save = watch.getByRole("button", { name: "Save target" });
      const cancel = watch.getByRole("button", { name: "Cancel" });
      const clear = watch.getByRole("button", { name: "Clear target" });
      const pin = watch.getByRole("slider", { name: "Target price" });
      const heights: number[] = [];
      const measureHeight = async () => {
        heights.push(
          await watch.evaluate(
            (element) => element.getBoundingClientRect().height,
          ),
        );
      };

      // Pick only once the watch is hydrated and live; an earlier pick is
      // reset by React's controlled select.
      await expect(price).toHaveText(/^\$39\.99 at /);
      for (const [game, store] of [
        [epic, "Epic Games Store"],
        [greenMan, "Green Man Gaming"],
      ] as const) {
        await picker.selectOption(String(game.steamAppId));
        await expect(price).toHaveText(`$39.99 at ${store}`);
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await expect(status).toHaveText(phoneHint, { useInnerText: true });
        await expectReadable(price);
        await expectReadable(price.locator(".target-cells-swap"));
        await expectReadable(status);
        await measureHeight();
        const priceBox = await price.boundingBox();
        const statusBox = await status.boundingBox();
        if (!priceBox || !statusBox)
          throw new Error("Price or verdict is missing");
        expect(priceBox.x).toBe(statusBox.x);
        expect(priceBox.width).toBe(statusBox.width);
        expect(statusBox.y).toBeGreaterThanOrEqual(
          priceBox.y + priceBox.height,
        );
        expect(
          statusBox.y + statusBox.height - priceBox.y,
        ).toBeGreaterThanOrEqual(44);
        expect(statusBox.y + statusBox.height - priceBox.y).toBeLessThanOrEqual(
          48,
        );
        if (game === epic) {
          const history = watch.locator(".target-cells-status");
          await expect(history).toHaveText(
            "Gemuzu’s price history didn’t load",
          );
          await expectReadable(history);
        }
      }

      await expect(pin).toHaveCount(0);
      const surface = watch.locator(".target-cells-surface");
      await expectTouchSize(surface);
      const track = await watch.locator(".target-cells-row").boundingBox();
      if (!track) throw new Error("Price watch track is missing");
      expect(track.height).toBe(16);
      const dragTarget = async () => {
        // Start in the touch area just above the painted cells.
        const y = track.y - 10;
        await page.mouse.move(track.x + track.width * 0.2, y);
        await page.mouse.down();
        await page.mouse.move(track.x + track.width * 0.35, y, { steps: 8 });
        await page.mouse.up();
        await expect(save).toBeEnabled();
        await expect(status).toContainText("above your target");
      };
      await dragTarget();
      for (const control of [pin, save, cancel]) await expectTouchSize(control);
      await expectReadable(status);
      await measureHeight();

      await cancel.tap();
      await expect(status).toHaveText(phoneHint, { useInnerText: true });
      await expect(pin).toHaveCount(0);
      await dragTarget();

      await page.route(upsertRoute, (route) =>
        route.fulfill({ status: 500, body: "{}" }),
      );
      await save.tap();
      await expect(status).toContainText("Couldn’t save. Please try again.");
      await expectReadable(status);
      await expect(status).toHaveCSS("white-space", "normal");
      for (const control of [pin, save, cancel]) await expectTouchSize(control);
      await measureHeight();

      await page.unroute(upsertRoute);
      await save.tap();
      await expect(status).toContainText("Target saved.");
      await expectTouchSize(clear);
      await clear.tap();
      await expect(status).toHaveText(`Target cleared. ${phoneHint}`, {
        useInnerText: true,
      });
      await expect(status).toHaveAttribute("aria-live", "polite");
      await expect(pin).toHaveCount(0);
      await expectReadable(status);
      await measureHeight();

      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(
        4,
      );
      const masthead = await page.locator(".page-heading").boundingBox();
      if (!masthead) throw new Error("Wishlist masthead is missing");
      // The steady two-line price/status area costs one row (see smoke).
      expect(masthead.height).toBeLessThanOrEqual(404);
    });

    test("a zero target reads Free and equal prices share a label", async ({
      page,
    }) => {
      await mockWishlist(page, [
        { ...greenMan, storeID: "1", targetPrice: 0, steamPrice: 39.99 },
      ]);
      await page.goto("/wishlist");
      const watch = priceWatch(page);
      const slider = watch.getByRole("slider", { name: "Target price" });
      await expect(slider).toHaveAttribute("aria-valuenow", "0");
      await expect(slider).toHaveAttribute("aria-valuetext", "Free target");
      await expect(
        watch.getByText("Free target", { exact: true }),
      ).toBeVisible();
      await expect(
        watch.getByText("Now · Steam $39.99", { exact: true }),
      ).toBeVisible();
      await expect(watch.getByText("Now", { exact: true })).toHaveCount(0);
    });

    test("glints pause out of view and in hidden tabs, and respect reduced motion", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await mockWishlist(page, [
        greenMan,
        epic,
        { steamAppId: 1245620, title: "Elden Ring", storeID: "7" },
        { steamAppId: 1086940, title: "Baldur's Gate 3", storeID: "1" },
      ]);
      await page.goto("/wishlist");
      const watch = priceWatch(page);
      const glintStates = () =>
        page.evaluate(() =>
          Array.from(
            new Set(
              document
                .getAnimations()
                .filter(
                  (animation) =>
                    animation instanceof CSSAnimation &&
                    animation.animationName === "target-cell-glint",
                )
                .map((animation) => animation.playState),
            ),
          ),
        );
      await expect(watch).toBeInViewport();
      await expect.poll(glintStates).toEqual(["running"]);

      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      await expect(watch).not.toBeInViewport();
      await expect.poll(glintStates).toEqual(["paused"]);
      await watch.scrollIntoViewIfNeeded();
      await expect.poll(glintStates).toEqual(["running"]);

      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect(watch).toBeInViewport();
      await expect.poll(glintStates).toEqual(["paused"]);
      await page.evaluate(() => {
        Reflect.deleteProperty(document, "hidden");
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect.poll(glintStates).toEqual(["running"]);

      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect.poll(glintStates).toEqual([]);
    });
  });
}
