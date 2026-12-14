import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { initTRPC, TRPCError } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import SuperJSON from "superjson";
import { z } from "zod/v4";

import { UpsertBacklogItemSchema } from "@acme/validators";

const game = { steamAppId: 1145360, title: "Hades", isOwned: false };

async function mockWishlist(page: Page) {
  const fixture = { unavailable: true, rejectClear: true };
  let targetPrice: number | null = 25;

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
      getBacklog: t.procedure.query(() => [
        {
          ...game,
          targetPrice,
          id: `item-${game.steamAppId}`,
          userId: "test-user",
          createdAt: new Date(),
          amountPaid: null,
          completionStatus: "backlog",
          notifyPatches: true,
          notifyEvents: true,
          purchaseStore: null,
          platform: null,
        },
      ]),
      getCollectionFeed: t.procedure
        .input(z.unknown())
        .query(() => ({ items: [], unavailable: [] })),
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => {
          if (fixture.unavailable || input.steamAppId !== game.steamAppId)
            return { prices: null };
          const checkedAt = new Date().toISOString();
          return {
            prices: {
              title: game.title,
              currentPrice: 39.99,
              historicalLow: null,
              historicalLowSource: null,
              steamPrice: 59.99,
              source: "cheapshark",
              verifiedAt: checkedAt,
              offersCheckedAt: checkedAt,
              steamCheckedAt: checkedAt,
              deals: [
                {
                  storeID: "7",
                  dealID: "gog-deal",
                  price: 39.99,
                  retailPrice: 59.99,
                  savings: 33,
                  url: "https://www.cheapshark.com/redirect?dealID=gog-deal",
                  thumb:
                    "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1145360/header.jpg",
                },
              ],
            },
          };
        }),
      getPriceHistory: t.procedure.input(z.unknown()).query(() => ({
        points: [],
        steps: [],
        observedSince: null,
        allTimeLow: null,
      })),
      upsertBacklogItem: t.procedure
        .input(UpsertBacklogItemSchema)
        .mutation(({ input }) => {
          if (fixture.rejectClear)
            throw new TRPCError({ code: "SERVICE_UNAVAILABLE" });
          targetPrice = input.targetPrice ?? null;
          return { ...game, targetPrice };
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

  return fixture;
}

const priceWatch = (page: Page) =>
  page.getByRole("group", { name: "Price watch" });

for (const width of [390, 1440]) {
  test.describe(`Wishlist target during a price outage at ${width}px`, () => {
    test.use({
      viewport: { width, height: width === 390 ? 844 : 900 },
      hasTouch: width === 390,
    });

    test("announces a failed clear and a successful retry during the outage", async ({
      page,
    }) => {
      const fixture = await mockWishlist(page);
      await page.goto("/wishlist");
      const watch = priceWatch(page);
      const status = watch.getByRole("status");
      const price = watch.locator(".target-cells-price");
      const clear = watch.getByRole("button", { name: "Clear target" });
      const target = watch.getByText("Target $25.00", { exact: true });

      // Hades has a different target in the guest samples. Wait for the
      // signed-in backlog and unavailable-price response before interacting.
      await expect(watch.getByText(game.title, { exact: true })).toBeVisible();
      await expect(status).toHaveText("Your $25.00 target is saved");
      await expect(price).toHaveText("No live price");
      await expect(clear).toBeEnabled();

      await clear.click();
      await expect(status).toHaveText(
        "Couldn’t clear target. Your $25.00 target is still saved.",
      );
      await expect(status).toHaveAttribute("aria-live", "polite");
      await expect(status).toHaveCSS("white-space", "normal");
      await expect(target).toBeVisible();
      await expect(clear).toBeEnabled();
      if (width === 390) {
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const masthead = await page.locator(".page-heading").boundingBox();
        if (!masthead) throw new Error("Wishlist masthead is missing");
        expect(masthead.height).toBeLessThanOrEqual(404);
      }

      fixture.rejectClear = false;
      await clear.click();
      await expect(status).toHaveText("Target cleared.");
      await expect(status).toHaveAttribute("aria-live", "polite");
      await expect(price).toHaveText("No live price");
      await expect(target).toHaveCount(0);
      await expect(clear).toHaveCount(0);

      // Record live-region text changes across the re-check, including any
      // intermediate render that could replay a mutation result.
      await status.evaluate((region) => {
        const messages: string[] = [];
        const observer = new MutationObserver(() => {
          messages.push(region.textContent);
          region.dataset.recoveryMessages = JSON.stringify(messages);
        });
        observer.observe(region, {
          childList: true,
          characterData: true,
          subtree: true,
        });
      });
      fixture.unavailable = false;
      await page
        .locator(".summary-row")
        .getByRole("button", { name: "Try again", exact: true })
        .click();
      await expect(price).toHaveText("$39.99 at GOG");
      const hint =
        width === 390 ? "tap or drag the cells" : "drag the cells or type one";
      await expect(status).toHaveText(`Set a target: ${hint}`, {
        useInnerText: true,
      });
      const messages = await status.getAttribute("data-recovery-messages");
      expect(messages).toContain("Set a target:");
      expect(messages).not.toMatch(/Target cleared|Couldn’t clear target/);
    });

    test("a card edit supersedes the price watch's clear feedback", async ({
      page,
    }) => {
      const fixture = await mockWishlist(page);
      await page.goto("/wishlist");
      const watch = priceWatch(page);
      const status = watch.getByRole("status");
      const clear = watch.getByRole("button", { name: "Clear target" });
      await expect(watch.getByText(game.title, { exact: true })).toBeVisible();
      await expect(status).toHaveText("Your $25.00 target is saved");
      const editCard = async (value: string) => {
        const edit = page.getByRole("button", {
          name: `Edit target price for ${game.title}`,
        });
        if ((await edit.getAttribute("aria-expanded")) !== "true")
          await edit.click();
        const input = page.getByRole("spinbutton", {
          name: `Target price for ${game.title}`,
        });
        await input.fill(value);
        await input.press("Enter");
      };

      // A: the header clears, then the card sets $15 while prices are out.
      fixture.rejectClear = false;
      await clear.click();
      await expect(status).toHaveText("Target cleared.");
      await editCard("15");
      await expect(status).toHaveText("Your $15.00 target is saved");
      await expect(
        watch.getByText("Target $15.00", { exact: true }),
      ).toBeVisible();
      await expect(clear).toBeEnabled();

      // B: the header's clear fails, then the card clears the target.
      fixture.rejectClear = true;
      await clear.click();
      await expect(status).toHaveText(
        "Couldn’t clear target. Your $15.00 target is still saved.",
      );
      fixture.rejectClear = false;
      await editCard("");
      await expect(status).toHaveText("Set a target when prices return");
      await expect(clear).toHaveCount(0);
    });

    test("the price watch and the card never keep a result the other superseded", async ({
      page,
    }) => {
      const fixture = await mockWishlist(page);
      fixture.rejectClear = false;
      fixture.unavailable = false;
      await page.goto("/wishlist");
      const watch = priceWatch(page);
      const status = watch.getByRole("status");
      const card = page.locator(".watch-card", { hasText: game.title });
      const cardFeedback = card.locator(".save-feedback");
      const clear = watch.getByRole("button", { name: "Clear target" });
      await expect(watch.locator(".target-cells-price")).toHaveText(
        "$39.99 at GOG",
      );
      const editCard = async (value: string) => {
        const edit = page.getByRole("button", {
          name: `Edit target price for ${game.title}`,
        });
        if ((await edit.getAttribute("aria-expanded")) !== "true")
          await edit.click();
        const input = page.getByRole("spinbutton", {
          name: `Target price for ${game.title}`,
        });
        await input.fill(value);
        await input.press("Enter");
      };
      // Sets a new target from the price watch: typed where the field
      // shows, tapped on the cells on phones. Returns the amount drafted.
      const saveFromWatch = async (value: string) => {
        let drafted = value;
        if (width === 390) {
          // Phones set a target by tapping the cells (no number field).
          const surface = watch.locator(".target-cells-surface");
          const box = await surface.boundingBox();
          if (!box) throw new Error("Price watch cells are missing");
          await surface.tap({
            // Clear of the saved $25 handle, so the tap drafts a change.
            position: { x: box.width * (value === "15" ? 0.2 : 0.12), y: 22 },
          });
          drafted =
            (await watch
              .getByRole("slider", { name: "Target price" })
              .getAttribute("aria-valuenow")) ?? "";
        } else {
          await watch
            .getByRole("spinbutton", { name: "Target price", exact: true })
            .fill(value);
        }
        await watch.getByRole("button", { name: "Save target" }).click();
        return drafted;
      };
      const saveButton = watch.getByRole("button", { name: "Save target" });
      const cancelButton = watch.getByRole("button", { name: "Cancel" });

      // A: the card clears, then the price watch saves a target.
      await editCard("");
      await expect(cardFeedback).toHaveText("Target cleared.");
      await saveFromWatch("15");
      await expect(status).toContainText("Target saved.");
      await expect(cardFeedback).toHaveText("");

      // B: the card saves (a new amount), then the price watch clears.
      await editCard("18");
      await expect(cardFeedback).toHaveText("Target saved.");
      await expect(status).not.toContainText("Target saved.");
      await clear.click();
      await expect(status).toContainText("Target cleared.");
      await expect(cardFeedback).toHaveText("");

      // C: a failed clear never comes back when the target returns to $25.
      await editCard("25");
      // Let the save land before the fixture starts rejecting.
      await expect(cardFeedback).toHaveText("Target saved.");
      await expect(clear).toBeEnabled();
      fixture.rejectClear = true;
      await clear.click();
      await expect(status).toContainText("Couldn’t clear target.");
      fixture.rejectClear = false;
      await editCard("15");
      await expect(
        watch.getByText("Target $15.00", { exact: true }),
      ).toBeVisible();
      await editCard("25");
      await expect(cardFeedback).toHaveText("Target saved.");
      await expect(
        watch.getByText("Target $25.00", { exact: true }),
      ).toBeVisible();
      await expect(status).not.toContainText("Couldn’t");

      // D: a failed save is superseded when the card saves the same amount.
      fixture.rejectClear = true;
      const drafted = await saveFromWatch("12");
      await expect(status).toContainText("Couldn’t save. Please try again.");
      fixture.rejectClear = false;
      await editCard(drafted);
      await expect(cardFeedback).toHaveText("Target saved.");
      await expect(status).not.toContainText("Couldn’t");
      await expect(saveButton).toHaveCount(0);
      await expect(cancelButton).toHaveCount(0);

      // E: that draft is done; a later card change doesn't revive it.
      await editCard("25");
      await expect(cardFeedback).toHaveText("Target saved.");
      await expect(
        watch.getByText("Target $25.00", { exact: true }),
      ).toBeVisible();
      await expect(watch.getByText("Unsaved", { exact: true })).toHaveCount(0);
      await expect(saveButton).toHaveCount(0);
      await expect(cancelButton).toHaveCount(0);
    });

    test("disables Clear target when offline", async ({ page, context }) => {
      await mockWishlist(page);
      await page.goto("/wishlist");
      const watch = priceWatch(page);
      const status = watch.getByRole("status");
      const clear = watch.getByRole("button", { name: "Clear target" });
      await expect(watch.getByText(game.title, { exact: true })).toBeVisible();
      await expect(status).toHaveText("Your $25.00 target is saved");
      await expect(clear).toBeEnabled();

      await context.setOffline(true);
      await expect(status).toHaveText("Offline · your $25.00 target is saved");
      await expect(clear).toBeDisabled();
    });
  });
}
