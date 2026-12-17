import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { initTRPC } from "@trpc/server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import SuperJSON from "superjson";
import { z } from "zod/v4";

const game = { steamAppId: 553850, title: "Helldivers 2", isOwned: false };
const palettes = {
  dark: { muted: "#252a22", ink: "#b6bcad", signal: "#c8ed78" },
  light: { muted: "#eaece3", ink: "#596150", signal: "#426619" },
};
type Theme = keyof typeof palettes;

async function mockWishlist(
  page: Page,
  {
    targetPrice,
    steamPrice = 59.99,
    unavailable = false,
    theme = "dark",
  }: {
    targetPrice?: number;
    steamPrice?: number;
    unavailable?: boolean;
    theme?: Theme;
  } = {},
) {
  await page.addInitScript(
    ({ item, theme }) => {
      localStorage.setItem("theme-mode", theme);
      localStorage.setItem(
        "backlog-guest-v1",
        JSON.stringify({
          version: 1,
          exportedAt: new Date().toISOString(),
          items: [item],
        }),
      );
    },
    { item: { ...game, targetPrice }, theme },
  );
  await page.route("**/api/auth/get-session**", (route) =>
    route.fulfill({ json: null }),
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
      getCollectionFeed: t.procedure
        .input(z.unknown())
        .query(() => ({ items: [], unavailable: [] })),
      getGamePrices: t.procedure
        .input(z.object({ steamAppId: z.number() }))
        .query(({ input }) => {
          if (unavailable || input.steamAppId !== game.steamAppId)
            return { prices: null };
          const checkedAt = new Date().toISOString();
          return {
            prices: {
              title: game.title,
              currentPrice: 39.99,
              historicalLow: null,
              historicalLowSource: null,
              steamPrice,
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
                    "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/553850/header.jpg",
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

const priceWatch = (page: Page) =>
  page.getByRole("group", { name: "Price watch" });
const watchCells = (watch: Locator) =>
  watch.locator(".target-cells-cells > .target-cell");

async function expectCellPaint(watch: Locator, kinds: string[], theme: Theme) {
  const cells = watchCells(watch);
  await expect
    .poll(() =>
      cells.evaluateAll((elements) =>
        Array.from(
          new Set(elements.map((cell) => cell.getAttribute("data-kind"))),
        ).sort(),
      ),
    )
    .toEqual(kinds);

  await expect(async () => {
    const paints = await cells.evaluateAll((elements, palette) => {
      // Normalize the expected token colours with the browser's CSS serializer.
      const sample = document.createElement("span");
      document.body.append(sample);
      const resolve = (colour: string, outline = "none") => {
        sample.style.backgroundColor = colour;
        sample.style.boxShadow = outline;
        const style = getComputedStyle(sample);
        return { colour: style.backgroundColor, outline: style.boxShadow };
      };
      const clear = resolve("transparent");
      const muted = resolve(palette.muted);
      const ink = resolve(
        `color-mix(in oklab, ${palette.ink} 55%, transparent)`,
      );
      const signal = resolve(palette.signal);
      const zone = resolve(
        `color-mix(in oklab, ${palette.signal} 12%, transparent)`,
        `inset 0 0 0 1px color-mix(in oklab, ${palette.signal} 65%, transparent)`,
      );
      sample.remove();
      // Each entry records the base, cell opacity, and its visible fill layer.
      const snapshot = new Map([
        ["idle", { base: muted, opacity: 0.5, fill: null }],
        ["empty", { base: muted, opacity: 0.45, fill: null }],
        ["price", { base: ink, opacity: 1, fill: null }],
        ["gap", { base: ink, opacity: 1, fill: null }],
        ["zone", { base: clear, opacity: 1, fill: { ...zone, opacity: 1 } }],
        [
          "saved",
          { base: clear, opacity: 1, fill: { ...signal, opacity: 0.55 } },
        ],
        ["hit", { base: clear, opacity: 1, fill: { ...signal, opacity: 1 } }],
      ]);
      return elements.map((cell) => {
        const base = getComputedStyle(cell);
        const fill = getComputedStyle(cell, "::before");
        const kind = cell.getAttribute("data-kind") ?? "";
        return {
          kind,
          expected: snapshot.get(kind),
          transitions: {
            baseProperties: base.transitionProperty.split(/,\s*/),
            baseDuration: base.transitionDuration,
            fillProperty: fill.transitionProperty,
            fillDuration: fill.transitionDuration,
          },
          actual: {
            base: { colour: base.backgroundColor, outline: base.boxShadow },
            opacity: Number(base.opacity),
            fill:
              Number(fill.opacity) === 0
                ? null
                : {
                    colour: fill.backgroundColor,
                    outline: fill.boxShadow,
                    opacity: Number(fill.opacity),
                  },
          },
        };
      });
    }, palettes[theme]);
    for (const { kind, expected, actual, transitions } of paints) {
      expect(actual, `resting ${kind} cell in ${theme} mode`).toEqual(expected);
      expect(transitions.baseProperties).not.toContain("background-color");
      expect(transitions.baseProperties).not.toContain("box-shadow");
      expect(transitions.baseProperties).not.toContain("color");
      expect(transitions.baseDuration).toBe("0s");
      expect(transitions.fillProperty).toBe("opacity");
      expect(transitions.fillDuration).toBe("0.16s");
    }
  }).toPass({ timeout: 5_000 });
}

for (const theme of ["dark", "light"] as const) {
  test(`price watch keeps its resting colours with opacity-only motion in ${theme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await mockWishlist(page, { theme });
    await page.goto("/wishlist");
    const watch = priceWatch(page);
    await expect(watch.locator(".target-cells-price")).toHaveText(
      "$39.99 at GOG",
    );
    const input = watch.getByRole("spinbutton", { name: "Target price" });
    await expect(input).toHaveValue("");
    await expectCellPaint(watch, ["empty", "price", "saved"], theme);

    await input.fill("25");
    await expectCellPaint(watch, ["empty", "gap", "saved", "zone"], theme);
    await input.fill("50");
    await expectCellPaint(watch, ["empty", "hit", "saved", "zone"], theme);

    await expect(watch.getByRole("status")).toHaveCSS(
      "transition-duration",
      "0s",
    );
  });
}

test("exact targets keep the price watch within 40 cells", async ({ page }) => {
  await mockWishlist(page);
  await page.goto("/wishlist");
  const watch = priceWatch(page);
  await expect(watch.locator(".target-cells-price")).toHaveText(
    "$39.99 at GOG",
  );
  const input = watch.getByRole("spinbutton", { name: "Target price" });
  const slider = watch.getByRole("slider", { name: "Target price" });
  for (const target of [
    0, 25, 38_461.53, 38_461.54, 40_001, 1_000_000, 99_999_999.99,
  ]) {
    await input.fill(String(target));
    await expect(slider).toHaveAttribute("aria-valuenow", String(target));
    await expect(
      watch.getByRole("button", { name: "Save target" }),
    ).toBeEnabled();
    const count = await watchCells(watch).count();
    expect(count, `cells at a ${target} dollar target`).toBeGreaterThan(0);
    expect(count, `cells at a ${target} dollar target`).toBeLessThanOrEqual(40);
  }
});

test.describe("phone price watch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("names a zero target and explains the Steam savings", async ({
    page,
  }) => {
    await mockWishlist(page, { targetPrice: 0 });
    await page.goto("/wishlist");
    const watch = priceWatch(page);
    await expect(watch.locator(".target-cells-price")).toHaveText(
      "$39.99 at GOG",
    );
    await expect(watch.locator(".target-cells-target-label")).toHaveText(
      "Free target",
    );
    await expect(
      watch.getByText("Saved vs Steam: $20.00", { exact: true }),
    ).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        get: () => false,
      });
      window.dispatchEvent(new Event("offline"));
    });
    await expect(watch.getByRole("status")).toHaveText(
      "Offline · your free target is saved",
    );
    await expect(watch.locator(".target-cells-phone-key")).toHaveCount(0);
  });

  test("omits the lime key when the live price matches Steam", async ({
    page,
  }) => {
    await mockWishlist(page, { steamPrice: 39.99 });
    await page.goto("/wishlist");
    const watch = priceWatch(page);
    await expect(watch.locator(".target-cells-steam-label")).toHaveText(
      "Now · Steam $39.99",
    );
    await expect(watch.locator(".target-cells-phone-key")).toHaveCount(0);
  });

  for (const targetPrice of [25, undefined]) {
    test(`uses the outage verdict ${targetPrice ? "with" : "without"} a target`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await mockWishlist(page, { targetPrice, unavailable: true });
      await page.goto("/wishlist");
      const watch = priceWatch(page);
      await expect(watch.locator(".target-cells-price")).toHaveText(
        "No live price",
      );
      await expect(watch.getByRole("status")).toHaveText(
        targetPrice
          ? "Your $25.00 target is saved"
          : "Set a target when prices return",
      );
      await expect(watch.locator(".target-cells-phone-key")).toHaveCount(0);
      if (targetPrice) await expectCellPaint(watch, ["idle"], "dark");
    });
  }
});

test.describe("coarse tablet price watch", () => {
  test.use({ viewport: { width: 768, height: 900 }, hasTouch: true });

  test("a loaded alert fits the reserved two lines without shifting the watch", async ({
    page,
  }) => {
    await mockWishlist(page, { targetPrice: 42 });
    await page.goto("/wishlist");
    const stat = page.locator(".wishlist-page .page-stat");
    const alert = stat.getByRole("button");
    await expect(alert).toBeVisible();
    const height = await alert.evaluate(
      (el) => el.getBoundingClientRect().height,
    );
    expect(height).toBeGreaterThanOrEqual(44);
    const lines = await stat.evaluate(
      (el) =>
        el.getBoundingClientRect().height /
        parseFloat(getComputedStyle(el).lineHeight),
    );
    expect(lines).toBeLessThanOrEqual(2);
  });

  test("the target field is touch-sized and the watch is centered", async ({
    page,
  }) => {
    await mockWishlist(page);
    await page.goto("/wishlist");
    const watch = priceWatch(page);
    await expect(watch.locator(".target-cells-price")).toHaveText(
      "$39.99 at GOG",
    );
    expect(
      await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
    ).toBe(true);
    const input = watch.getByRole("spinbutton", { name: "Target price" });
    await expect(input).toBeVisible();
    expect(
      await input.evaluate((element) => element.getBoundingClientRect().height),
    ).toBeGreaterThanOrEqual(44);
    await expect(watch.locator(".target-cells-phone-key")).toBeHidden();
    const heading = page.locator(".wishlist-page .page-heading");
    const [watchBox, headingBox] = await Promise.all([
      watch.boundingBox(),
      heading.boundingBox(),
    ]);
    if (!watchBox || !headingBox)
      throw new Error("Wishlist masthead is missing");
    expect(
      Math.abs(
        watchBox.x + watchBox.width / 2 - (headingBox.x + headingBox.width / 2),
      ),
    ).toBeLessThanOrEqual(1);
  });
});
