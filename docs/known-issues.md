# Known issues and future scope

State as of round 15 of the second UI council (November–December 2026; round 15 merged in `feat/ui-council-6`, reviews on `feat/ui-council-7`). The live council log, with every round's scores and blocking lists, is [`apps/nextjs/ux/COUNCIL.md`](../apps/nextjs/ux/COUNCIL.md); the full reviews are in [`apps/nextjs/ux/reviews/`](../apps/nextjs/ux/reviews/).

## Where the UI council stands

- The goal is 9.5 from both reviewers (astra, Codex `gpt-6.2-astra`; Opus, a Claude subagent) against [`ux/RUBRIC.md`](../apps/nextjs/ux/RUBRIC.md). **It has not been reached.**
- **Round 14:** astra 9.0 (9.35 before the gate cap), Opus 9.0 (9.34). Both capped by the layout gate (the Wishlist chart's target label drawn over the "No data" band); astra also failed honesty and states.
- **Round 15:** Opus 9.0 (9.18 before the cap; layout and states gates). astra 9.0 (9.28; honesty, layout, states and touch gates). The round-16 blocking list is in COUNCIL.md.
- Round 13 was reviewed by two Opus agents while Codex usage was exhausted, so astra has no round-13 score.

## Known issues

### Open review findings

The round-15 blocking items (Deals buy links truncating store names, Steam-only verdicts, the Deals outage state, the Wishlist chart header and labels) are the round-16 list in COUNCIL.md. The non-blocking findings below are from the round-14 reviews; none has been fixed yet.

- **Deals**
  - Ledger titles use `text-wrap: balance` and break early at 1024px; `pretty` would read better.
  - The radar caption leaves "compared" alone on its second line at 1024 and 1440, and "12 can't compare" repeats the coverage figure.
  - Phone compared rows keep about 20px of blank space between the saving and Buy.
  - The billboard's "Buy at Gamesplanet" wraps at 768–1024.
  - A title still pending after three follow-ups reads "Steam check unavailable" even when Steam was only queued; "Still checking Steam · Retry" would be accurate.
- **Wishlist**
  - Outage cards show "Price unavailable" with about 50px of blank space twice per card.
  - When exactly one game is unchecked, the partial-coverage line could name it ("Helldivers 2 couldn't be checked · Try again").
- **Home**
  - "What changed" excerpts end mid-sentence without an ellipsis (`shortExcerpt` in `news-digest.ts`).
- **Game detail**
  - Buttons stack at different widths at 840px.
  - The price "Try again" also refetches news.
- **Other**
  - The phone nav Library badge overlaps its icon.
  - At 840px the Updates chips reserve badge space, and "Baldur's Gate 3" wraps alone.
  - The "+ Wishlist base game" accessible name starts with "+".
  - The Updates masthead is still undecided (Home: deck; Deals: Price Radar; Library: cards; Wishlist: stepped arrow chart).

### Pricing and data limits

- **Store outages (decided 2026-12-06, ships in round 16).** Steam is the fallback price source when CheapShark fails. Today Deals falls back to the saved catalog (`steam-discovery.ts`); round 16 makes it show Steam's live specials instead, with the radar and "You save" column hidden, and keeps the catalog only for when Steam is down too. Steam-only verdicts: positive ones stand ("Target met at Steam"), negative ones say other stores couldn't be checked and offer Try again.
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

- **Finish the UI council:** build round 16, fix what remains, repeat until both reviewers give 9.5; then decide the Updates masthead and build the planned cartridge boot animation.
- **New logo (owner, 2026-12-06):** replace the three-bar mark. It should follow the brand motif (cards and the deck lead; game motifs welcome; the cartridge is only the boot intro) and work at 16 px (favicon, nav), as an app icon and as a circular avatar. Then regenerate `public/icons/*` (still the old mint palette) and the project avatar.
- **M3, accounts and import:** Steam OpenID linking and `GetOwnedGames` import (also public-profile import for guests), "cost per hour" once playtime exists, Google sign-in.
- **M4, alerts that reach you:** a cron price poller (`/api/cron/sync-backlog`, `CRON_SECRET`) storing snapshots, which also fills the price history; delivery by web push, email digest and Discord webhook; a weekly "since your last visit" digest; patch keyword alerts.
- **M5, beyond Steam:** library entries without a Steam AppID (GOG, Epic, itch.io, console, manual), which needs an internal game ID; wider store coverage and regional prices; collection news beyond 24 games.
- **M6, desktop companion (Tauri v2):** detect installed games, launch non-Steam games, track playtime locally.
