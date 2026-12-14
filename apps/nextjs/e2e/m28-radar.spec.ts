import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { initTRPC } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import SuperJSON from "superjson";

import type { SteamQuote } from "@acme/validators";
import { SearchDealsInputSchema } from "@acme/validators";

test.use({ viewport: { width: 1440, height: 900 } });

function offer(
  steamAppId: number,
  title: string,
  cheapestPrice: number,
  normalPrice: number,
) {
  const id = `deal-${steamAppId}`;
  return {
    id,
    steamAppId,
    title,
    cheapestPrice,
    normalPrice,
    savingsPercent: ((normalPrice - cheapestPrice) / normalPrice) * 100,
    storeId: "7",
    steamRedeemable: false,
    url: `https://www.cheapshark.com/redirect?dealID=${id}`,
    thumb: "",
    source: "cheapshark" as const,
  };
}

const radarOffers = [
  offer(1001, "Hades", 9.99, 24.99),
  offer(1002, "Celeste", 9.99, 19.99),
];
const deepCuts = Array.from({ length: 30 }, (_, index) =>
  offer(2000 + index, `Deep cut ${index + 1}`, 2, 10),
);

const steamQuote = (price: number, checkedAt = Date.now()): SteamQuote => ({
  price,
  checkedAt,
  status: "ok",
});

async function mockDealResults(page: Page, offers = radarOffers) {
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
      searchDeals: t.procedure
        .input(SearchDealsInputSchema)
        .query(({ input }) => {
          const size = input?.pageSize ?? 60;
          const start = (input?.page ?? 0) * size;
          return {
            offers: offers.slice(start, start + size).map((deal) => ({
              ...deal,
              checkedAt: Date.now(),
              steamQuote: steamQuote(deal.normalPrice),
            })),
            live: true,
            coverage: "stores",
            snapshotAt: null,
            otherStoresRetryAt: null,
          };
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

test("Deals radar pauses its sweep, flares and lock pulse off screen and in a hidden tab", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const offers = [...radarOffers, ...deepCuts.slice(0, 8)];
  await mockDealResults(page, offers);
  await page.goto("/deals");

  const radar = page.locator(".hud-radar");
  await expect(radar).toHaveAttribute("data-intro-done", "");
  const hades = await contactPoint(page, /^Hades:/);
  await page.mouse.move(hades.x, hades.y);
  await expect(radar.locator(".hud-radar-lock")).toHaveAttribute(
    "data-locked",
    "",
  );

  const scan = () =>
    radar.evaluate((figure) => {
      const animations = document.getAnimations().flatMap((animation) => {
        const effect = animation.effect;
        if (
          !(effect instanceof KeyframeEffect) ||
          !figure.contains(effect.target)
        )
          return [];
        return [
          {
            name:
              animation instanceof CSSAnimation ? animation.animationName : "",
            pseudo: effect.pseudoElement,
            state: animation.pending ? "pending" : animation.playState,
            start: animation.startTime,
          },
        ];
      });
      const sweepStart = animations.find(
        ({ name }) => name === "hud-sweep",
      )?.start;
      const flares = animations.filter(({ name }) => name === "hud-dot-flare");
      return {
        count: animations.length,
        states: [...new Set(animations.map(({ state }) => state))],
        pseudoFlares: flares.filter(({ pseudo }) => pseudo === "::before")
          .length,
        hasPulse: animations.some(
          ({ name, pseudo }) =>
            name === "hud-lock-pulse" && pseudo === "::after",
        ),
        inSync:
          typeof sweepStart === "number" &&
          flares.every(
            ({ start }) =>
              typeof start === "number" && Math.abs(start - sweepStart) < 1,
          ),
      };
    });
  const layers = {
    count: offers.length + 3,
    pseudoFlares: offers.length,
    hasPulse: true,
  };
  const running = { ...layers, states: ["running"], inSync: true };
  const paused = { ...layers, states: ["paused"] };
  await expect.poll(scan).toMatchObject(running);
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
  );
  await expect(radar).not.toBeInViewport();
  await expect.poll(scan).toMatchObject(paused);

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(radar).toBeInViewport();
  await expect.poll(scan).toMatchObject(running);

  // Headless tabs do not reliably change visibility when another page opens.
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(scan).toMatchObject(paused);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(scan).toMatchObject(running);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(scan).toMatchObject({ count: 0 });
});

test("Deals radar keeps the default brackets visible after closing a contact", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockDealResults(page);
  await page.goto("/deals");

  const radar = page.locator(".hud-radar");
  await expect(radar).toHaveAttribute("data-intro-done", "");
  const celeste = await contactPoint(page, /^Celeste:/);
  await page.mouse.move(celeste.x, celeste.y);
  const brackets = radar.locator(".hud-radar-lock");
  await expect(brackets).toHaveAttribute("data-locked", "");
  await radar
    .getByRole("button", { name: "Back to the radar summary" })
    .click();
  await expect(brackets).toHaveCSS("opacity", "1", { timeout: 150 });
  await expect(brackets).not.toHaveAttribute("data-locked");
});

test("Deals radar reserves a contact for the biggest dollar saving", async ({
  page,
}) => {
  const leader = offer(3000, "Dollar Leader", 60, 100);
  await mockDealResults(page, [...deepCuts, leader]);
  await page.goto("/deals?size=60");

  const radar = page.getByRole("group", {
    name: /^Price Radar: 31 deals below Steam/,
  });
  const best = radar.getByRole("link", {
    name: "$40.00 · Dollar Leader",
    exact: true,
  });
  await expect(radar.locator(".hud-radar-best")).toContainText(
    "Biggest saving",
  );
  await expect(best).toHaveAttribute("href", "#offer-deal-3000");
  const contact = radar.getByRole("link", {
    name: /^Dollar Leader:.*\$40\.00 less than Steam/,
  });
  await expect(contact).toHaveAttribute("data-best", "true");
  await expect(radar.locator(".hud-radar-dot")).toHaveCount(30);
  await expect(
    radar.getByText("Deepest 29 + biggest saving shown"),
  ).toBeVisible();

  const point = await contactPoint(page, /^Dollar Leader:/);
  const brackets = await radar.locator(".hud-radar-lock").boundingBox();
  if (!brackets) throw new Error("Radar brackets missing");
  expect(brackets.x + brackets.width / 2).toBeCloseTo(point.x, 1);
  expect(brackets.y + brackets.height / 2).toBeCloseTo(point.y, 1);
});

test("Deals radar Escape dismisses a mouse lock with focus on the page body", async ({
  page,
}) => {
  await mockDealResults(page);
  await page.goto("/deals");

  const radar = page.locator(".hud-radar");
  const hades = await contactPoint(page, /^Hades:/);
  await page.mouse.move(hades.x, hades.y);
  const contact = radar.locator(".hud-radar-contact");
  await expect(contact).toBeVisible();

  const search = page.getByTestId("deal-search-input");
  await search.focus();
  await page.keyboard.press("Escape");
  await expect(contact).toBeVisible();
  await search.blur();

  await expect(page.locator("body")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(contact).toHaveCount(0);
});

test("Deals radar skips the intro ripple on phones", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockDealResults(page);
  await page.goto("/deals");

  const radar = page.locator(".hud-radar");
  await expect(radar).toHaveAttribute("data-intro-done", "");
  await expect(radar).toBeHidden();
  expect(await page.locator(".radar-ping-layer").count()).toBe(0);
});
