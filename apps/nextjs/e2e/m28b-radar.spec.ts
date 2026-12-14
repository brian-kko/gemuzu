import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { initTRPC } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import SuperJSON from "superjson";

import { SearchDealsInputSchema } from "@acme/validators";

test.use({ viewport: { width: 1440, height: 900 } });

function offer(
  steamAppId: number,
  title: string,
  cheapestPrice: number,
  normalPrice: number,
  storeId: string,
) {
  const id = `deal-${steamAppId}`;
  return {
    id,
    steamAppId,
    title,
    cheapestPrice,
    normalPrice,
    savingsPercent: ((normalPrice - cheapestPrice) / normalPrice) * 100,
    storeId,
    steamRedeemable: false,
    url: `https://www.cheapshark.com/redirect?dealID=${id}`,
    thumb: "",
  };
}

// Three busier sectors leave Humble last. Its first contact is the deeper
// cut, so the dollar leader takes the later slot at about 0.935 of a turn.
const lateOffers = [
  ...["25", "15", "7"].flatMap((storeId, storeIndex) =>
    Array.from({ length: 3 }, (_, index) => {
      const id = 2000 + storeIndex * 3 + index;
      return offer(id, `Half-price game ${id}`, 10, 20, storeId);
    }),
  ),
  offer(3000, "Humble deal", 10, 20, "11"),
  offer(3001, "Dollar Leader", 60, 100, "11"),
];

async function mockDealResults(page: Page, offers = lateOffers, live = true) {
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
  const t = initTRPC.create({ transformer: SuperJSON });
  const router = t.router({
    backlog: t.router({
      searchDeals: t.procedure.input(SearchDealsInputSchema).query(() => ({
        offers: offers.map((deal) => ({
          ...deal,
          source: live ? ("cheapshark" as const) : ("catalog" as const),
          checkedAt: live ? Date.now() : undefined,
          steamQuote: live
            ? { price: deal.normalPrice, checkedAt: Date.now(), status: "ok" }
            : undefined,
        })),
        live,
        coverage: live ? ("stores" as const) : ("saved" as const),
        snapshotAt: live ? null : "2026-10-29",
        otherStoresRetryAt: null,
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

test("the radar brackets finish zooming onto a late contact before marking the intro done", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockDealResults(page);
  await page.goto("/deals", { waitUntil: "domcontentloaded" });

  const radar = page.locator(".hud-radar");
  await expect(radar.locator(".hud-radar-best")).toContainText("Dollar Leader");
  const { turn, samples, finished } = await radar.evaluate(async (figure) => {
    const brackets = figure.querySelector<HTMLElement>(".hud-radar-lock");
    const sweep = figure
      .querySelector(".hud-radar-sweep")
      ?.getAnimations()
      .find(
        (animation) =>
          animation instanceof CSSAnimation &&
          animation.animationName === "hud-sweep",
      );
    const lockIn = brackets
      ?.getAnimations()
      .find(
        (animation) =>
          animation instanceof CSSAnimation &&
          animation.animationName === "hud-lock-in",
      );
    if (!brackets || !sweep || !lockIn)
      throw new Error("Missing radar intro animation");

    const completed = lockIn.finished.then(
      () => true,
      () => false,
    );
    const turn = Number(brackets.style.getPropertyValue("--turn"));
    const samples = [];
    const frame = () =>
      new Promise<number>((resolve) => requestAnimationFrame(resolve));
    let now = await frame();
    // Use the sweep's start so hydration and fixture response time can't
    // move the samples to an earlier or later part of the animation.
    for (const time of [1750, 1850, 2000, 2300]) {
      while (
        typeof sweep.startTime !== "number" ||
        now - sweep.startTime < time
      ) {
        now = await frame();
      }
      const style = getComputedStyle(brackets);
      samples.push({
        opacity: Number(style.opacity),
        scale: style.scale === "none" ? 1 : Number(style.scale),
        done: figure.hasAttribute("data-intro-done"),
        // Once the intro is marked done CSS drops the animation ("idle").
        running: lockIn.playState === "running",
      });
    }
    return { turn, samples, finished: await completed };
  });

  expect(turn).toBeGreaterThan(0.93);
  expect(finished).toBe(true);
  // The intro is never marked done while the zoom is still running; frame
  // timing under load can move the later samples, so only these hold firm.
  for (const sample of samples)
    if (sample.done) expect(sample.running).toBe(false);
  expect(samples[0]).toMatchObject({ opacity: 0, done: false });
  // Past the old 1.8 s marker the brackets are still zooming in, not popped.
  expect(samples[1]?.done).toBe(false);
  expect(samples[1]?.opacity).toBeLessThan(1);
  expect(samples[3]).toMatchObject({ opacity: 1, done: true });
});

test("the radar intro holds its late brackets off screen until the scan resumes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockDealResults(page);
  await page.goto("/deals", { waitUntil: "domcontentloaded" });

  const radar = page.locator(".hud-radar");
  const brackets = radar.locator(".hud-radar-lock");
  await expect(brackets).toBeVisible();
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
  );
  await expect(radar).not.toBeInViewport();
  await expect(radar).toHaveAttribute("data-idle", "");
  // Stay off screen past the time when the old wall-clock timer ended the intro.
  await page.waitForTimeout(2300);
  await expect(radar).not.toHaveAttribute("data-intro-done");
  await expect(brackets).toHaveCSS("opacity", "0");

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(radar).not.toHaveAttribute("data-idle");
  await expect(brackets).toHaveCSS("opacity", "0");
  await expect(radar).toHaveAttribute("data-intro-done", "");
  await expect(brackets).toHaveCSS("opacity", "1");
});

test("Escape closes Deals menus before releasing the radar lock", async ({
  page,
}) => {
  await page.setViewportSize({ width: 840, height: 900 });
  await mockDealResults(page);
  await page.goto("/deals");

  const radar = page.locator(".hud-radar");
  const contact = radar.getByRole("link", { name: /^Dollar Leader:/ });
  await expect(contact).toHaveAttribute("data-best", "true");
  const angle = Number(await contact.getAttribute("data-angle"));
  const radius = Number(await contact.getAttribute("data-radius"));
  const brackets = radar.locator(".hud-radar-lock");
  const card = page.locator("#offer-deal-3001");
  const lockContact = async () => {
    const box = await radar.locator(".hud-radar-canvas").boundingBox();
    if (!box) throw new Error("Radar canvas missing");
    const half = box.width / 2;
    await page.mouse.move(
      box.x + half + Math.cos(angle) * radius * (half - 16),
      box.y + half + Math.sin(angle) * radius * (half - 16),
    );
    await expect(brackets).toHaveAttribute("data-locked", "");
    await expect(card).toHaveAttribute("data-radar-active", "");
  };

  for (const selector of [".store-picker", ".more-filters"]) {
    await lockContact();
    const picker = page.locator(`details${selector}`);
    const summary = picker.locator("summary");
    await summary.click();
    await expect(picker).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(picker).not.toHaveAttribute("open");
    await expect(summary).toBeFocused();
    await expect(brackets).toHaveAttribute("data-locked", "");
    await expect(card).toHaveAttribute("data-radar-active", "");
    await page.keyboard.press("Escape");
    await expect(brackets).not.toHaveAttribute("data-locked");
    await expect(card).not.toHaveAttribute("data-radar-active");
  }

  await lockContact();
  // The featured card has + Wishlist / I own this; ledger rows carry Track ▾.
  const track = page.getByRole("button", { name: "Track Humble deal" });
  await track.click();
  await expect(track).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(track).toHaveAttribute("aria-expanded", "false");
  await expect(brackets).toHaveAttribute("data-locked", "");
  await expect(card).toHaveAttribute("data-radar-active", "");

  await expect(track).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(brackets).not.toHaveAttribute("data-locked");
  await expect(card).not.toHaveAttribute("data-radar-active");
});

test("saved Deals at 840px keep the dated capsules close to search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 840, height: 900 });
  await mockDealResults(page, lateOffers.slice(0, 3), false);
  await page.goto("/deals");

  const status = page.locator(".deals-fallback-status");
  await expect(status).toContainText(/saved Oct 29/i);
  const capsules = status
    .getByRole("list", { name: "Biggest saved discounts" })
    .getByRole("link");
  await expect(capsules).toHaveCount(3);
  await expect(capsules.first()).toHaveCSS("aspect-ratio", "16 / 9");
  const search = page.getByTestId("deal-search-input");
  const [capsuleBox, searchBox] = await Promise.all([
    capsules.first().boundingBox(),
    search.boundingBox(),
  ]);
  if (!capsuleBox || !searchBox) throw new Error("Missing capsule or search");
  const gap = searchBox.y - (capsuleBox.y + capsuleBox.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(32);
});
