# Known issues and future scope

State as of round 15 of the second UI council (November–December 2026; round 15 merged in `feat/ui-council-6`, reviews on `feat/ui-council-7`). The live council log, with every round's scores and blocking lists, is [`apps/nextjs/ux/COUNCIL.md`](../apps/nextjs/ux/COUNCIL.md); the full reviews are in [`apps/nextjs/ux/reviews/`](../apps/nextjs/ux/reviews/).

## Where the UI council stands

- The goal is 9.5 from both reviewers (astra, Codex `gpt-6.2-astra`; Opus, a Claude subagent) against [`ux/RUBRIC.md`](../apps/nextjs/ux/RUBRIC.md). **It has not been reached.**
- **Round 14:** astra 9.0 (9.35 before the gate cap), Opus 9.0 (9.34). Both capped by the layout gate (the Wishlist chart's target label drawn over the "No data" band); astra also failed honesty and states.
- **Round 15:** Opus 9.0 (9.18 before the cap; layout and states gates). astra 9.0 (9.28; honesty, layout, states and touch gates). The round-16 blocking list is in COUNCIL.md.
- Round 13 was reviewed by two Opus agents while Codex usage was exhausted, so astra has no round-13 score.

## Known issues

### Open review findings

The round-15 blocking items are fixed in round 16 (see COUNCIL.md), and so are the round-14 non-blocking findings (Deals title wrapping, radar caption, phone row blank, billboard wrap, "Still checking Steam"; Wishlist outage blanks and the single unchecked game; Home excerpt ellipsis; game-detail button widths and price-only retry; phone nav badges; Updates chips; the "+ Wishlist" accessible name). Still open:

- The Updates masthead is undecided (Home: deck; Deals: Price Radar; Library: cards; Wishlist: stepped arrow chart).

### Pricing and data limits

- **Store outages (round 16).** Steam is the fallback price source when CheapShark fails: Deals shows Steam's live specials (no radar or "You save" column) and keeps the saved catalog only for when Steam is down too. Steam-only verdicts: positive ones stand ("Target met at Steam"), negative ones say other stores couldn't be checked and offer Try again.
- **CheapShark rate limits.** On 2026-12-06 three live UX audits in a row got us HTTP 429 for hours. A breaker (`packages/api/src/upstream-breaker.ts`) now pauses all CheapShark calls after a 429 (Retry-After, else 15/30/60 min) with one probe after each pause; identities are cached for a day and price lookups batched (`games?ids=`, up to 25). Requests carry `CHEAPSHARK_CONTACT` in the User-Agent. The UX audit replays recorded responses by default (`apps/nextjs/ux/upstream/`). CheapShark's docs warn that automated catalog building can earn a permanent block: scope the M4 poller to watched games and ask them before polling more broadly.
- **Coverage.** Store prices come from CheapShark plus Steam's own store API. IsThereAnyDeal is not used (its API terms forbid competing apps), so regional prices and some stores are missing.
- **Price history is sparse.** Snapshots are recorded only when someone loads a price; there is no scheduled poller yet (M4). Charts show gaps as "No data" and longer periods stay disabled until they add coverage.
- **Server price cache is per instance and in memory.** Reads are reused only while they have at least 90s of their 5-minute life left (`PRICE_REUSE_MS`), which raises upstream calls to roughly one per game per 3.5 minutes per instance. On serverless hosting, each instance has its own cache.
- **Freshness is bounded by device clocks.** Reads up to 2 minutes ahead of the device clock count as fresh (`CLOCK_SKEW_TOLERANCE_MS`); a device clock that is further off shows prices as unchecked.
- **Steam edition matching is heuristic.** Matches come from Steam's `package_groups` by normalized title, with aliases ("Digital Deluxe" = "Deluxe", trailing "Edition" ignored) accepted only when exactly one package fits. Each Deals request starts at most 40 lookups; the rest are checked by client follow-ups.
- **Legacy edition watches.** Wishlist entries saved under an edition's title before round 12 track the base game and need a one-time "Keep target for base game" confirmation before they alert.
- **Guest state cookie.** The server learns that a guest has saved games from the `backlog-guest` cookie. A guest whose cookie was cleared while localStorage kept their list sees the sample-games note for one load.

### Engineering

- **Lint baseline:** 10 known problems (8 errors, 2 warnings), mostly non-null assertions in e2e specs. Changes must not add to it. Lint needs Node 22.
- **Flaky e2e under the full parallel run** (all pass alone): "compact masthead decks clear the heading and wrapped navigation", and on a cold dev server "core routes fit …" (first-compile `page.goto` timeouts) and "imported Riot wishlist entries …". CI retries cover these.
- **Worker worktrees:** `pnpm install` in a fresh git worktree fails (esbuild postinstall version check, missing native optional packages). Worktrees get a hard-linked copy of the main `node_modules` instead (`cp -al`).
- **Codex CLI:** `/usr/bin/codex` (0.163.0) is first on PATH and is refused the `gpt-6.2` models; the updated CLI is `~/.npm-global/bin/codex` (0.172.0).
- **Cascade gotchas** (recorded in COUNCIL.md):
  - The coarse-pointer block in `styles.css` is unlayered and beats every page stylesheet, so touch-size fixes go there.
  - Between page stylesheets in the same layer, the later file wins at equal specificity.
  - Never import values (only types) from a `"use client"` module into a server component.

## Future scope

The product roadmap is in [`PLAN.md`](../PLAN.md) §2. Summary of what is next:

- **UI council: 9.5 reached (2026-12-08):** Opus 9.5 (round 28) and astra 9.5 (round 27). 9.5 is now a floor checked at milestones; improvements climb measurable metrics (layout shift, guideline findings, speed). Next: the masthead redesign (`docs/masthead-directions.md`, reviewed in `docs/gemini-output-review.md`) and the cartridge launch animation.
- **New logo: done 2026-12-08.** The cartridge mark with a "G" label (Gemini's `05-cartridge-v2-b`) replaced the three-bar mark in the navbar, the tab icon and the app icons. Sources and the regeneration script are in `apps/nextjs/brand/` (`pnpm --filter @acme/nextjs brand:icons`). Still open: a new profile avatar from the mark, and the launch animation (see the logo README's sketches).
- **M3, accounts and import:** Steam OpenID linking and `GetOwnedGames` import (also public-profile import for guests), "cost per hour" once playtime exists, Google sign-in.
- **M4, alerts that reach you:** a cron price poller (`/api/cron/sync-backlog`, `CRON_SECRET`) storing snapshots, which also fills the price history; delivery by web push, email digest and Discord webhook; a weekly "since your last visit" digest; patch keyword alerts.
- **M5, beyond Steam:** library entries without a Steam AppID (GOG, Epic, itch.io, console, manual), which needs an internal game ID; wider store coverage and regional prices; collection news beyond 24 games.
- **M6, desktop companion (Tauri v2):** detect installed games, launch non-Steam games, track playtime locally.
