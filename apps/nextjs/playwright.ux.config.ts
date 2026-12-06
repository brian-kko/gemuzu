import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

/**
 * UX audit (not part of `test:e2e`): screenshots, axe-core, layout and
 * interaction checks across routes, viewports, themes and states, against a
 * production build so the service worker, performance and offline behaviour
 * are real. Output: ux/report/. See ux/RUBRIC.md.
 */
const port = Number(process.env.UX_PORT ?? 3101);
/**
 * Upstream APIs are replayed from recordings by default (ux/upstream/), so
 * repeated audits don't hit CheapShark or Steam. `ux:record` fills the
 * recordings; UX_UPSTREAM=live opts out. See ux/upstream/README.md.
 */
const upstream = process.env.UX_UPSTREAM ?? "replay";
const transport = fileURLToPath(
  new URL("./ux/upstream/transport.mjs", import.meta.url),
);
const serverEnv = [
  `UX_UPSTREAM=${upstream}`,
  `UX_UPSTREAM_SCENARIO=${process.env.UX_UPSTREAM_SCENARIO ?? "healthy"}`,
  upstream === "live" ? "" : `NODE_OPTIONS=--import=${transport}`,
  // Price history needs a database: a scratch one when given, otherwise run
  // without the snapshot store (an honest empty history) rather than show
  // every capture's history as unavailable because no local Postgres runs.
  process.env.UX_POSTGRES_URL
    ? `POSTGRES_URL=${process.env.UX_POSTGRES_URL}`
    : "PRICE_HISTORY=off",
]
  .filter(Boolean)
  .join(" ");

export default defineConfig({
  testDir: "./ux",
  outputDir: "./ux/report/.artifacts",
  fullyParallel: false,
  workers: 1,
  timeout: 10 * 60 * 1000,
  reporter: [["line"]],
  use: {
    baseURL: `http://localhost:${port}`,
    launchOptions: { args: ["--disable-gpu"] },
  },
  webServer: {
    // Its own server, never one already running: only this one carries the
    // upstream transport.
    // Its own build folder, so a dev's running server on .next is untouched.
    command: `NEXT_DIST_DIR=.next-ux pnpm with-env next build && NEXT_DIST_DIR=.next-ux ${serverEnv} pnpm with-env next start -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 6 * 60 * 1000,
  },
});
