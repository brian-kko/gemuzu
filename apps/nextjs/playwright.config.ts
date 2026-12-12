import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  // The dev server compiles a route on its first visit; with every worker
  // navigating at once that can pass the default 5s.
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://localhost:3000",
    // Functional tests run without decorative motion; the UX audit
    // (playwright.ux.config.ts) checks motion separately.
    reducedMotion: "reduce",
    trace: "on-first-retry",
  },
  webServer: {
    command: "pnpm dev",
    // Browser tests stub auth and API responses; no live credentials are needed.
    env: {
      AUTH_DISCORD_ID: "playwright-discord-id",
      AUTH_DISCORD_SECRET: "playwright-discord-secret",
      // Discord only, as on CI. Empty values win over a local .env, which
      // would otherwise swap the header's Discord button for the Sign in
      // menu and hide layout bugs that only CI sees.
      AUTH_GOOGLE_ID: "",
      AUTH_GOOGLE_SECRET: "",
      AUTH_SECRET: "playwright-only-auth-secret-at-least-32-characters",
      POSTGRES_URL: "postgresql://test:test@localhost:5432/backlog_test",
      // That database isn't provisioned for e2e: run without the snapshot
      // store (an empty history) rather than have every history read fail.
      PRICE_HISTORY: "off",
    },
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { args: ["--disable-gpu"] },
      },
    },
  ],
});
