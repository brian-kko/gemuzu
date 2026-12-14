# UI/UX council brief

Two reviewers (Opus and astra, the Codex `gpt-6.3-astra` model from M2.8 on) score Gemuzu
independently against [`RUBRIC.md`](RUBRIC.md), using the latest audit
(`pnpm --filter @acme/nextjs ux:audit` → `ux/report/`). The work ships only
when **both** give **≥ 9.5/10**. Be demanding and specific; 9.5 means you'd
ship it as a polished modern product without reservations.

## Product and audience

Gemuzu (ゲームズ, "games") is a PC game backlog, cross-store price watcher and
patch-note digest (Next.js web app / installable PWA). It's for PC players who
buy across stores and want to know if a deal really beats Steam, who track a
realistic backlog, and who follow patches for games they own. It's
desktop-first and checked on phones and tablets. The audience includes casual
gamers, and they distrust template-looking UIs and oversold deals.

## Direction from the owner

- A **modern UI with a dynamic background**, inspired by a variety of popular
  sites and trending UI-design posts (Instagram/Dribbble): cinematic
  image-led heroes, big layered display type, numbered selectors, interactive
  elements. Score "Visual craft & identity" and "Interaction & motion" with
  that ambition in mind; safe but flat should not score 9.5.
- **Design system:**
  - olive ink/paper palette with a restrained lime accent
  - Barlow, Barlow Condensed for display and labels, IBM Plex Mono for prices
- **Brand moment:** a cartridge boot animation. A Gemuzu cart drops into a
  slot, the light turns lime, and it fades into the page. It runs under 1s,
  once per session, is skippable, never plays with reduced motion, and
  `?boot` replays it.

## Owner priorities for round 3 onward

- **Browsers that aren't full-screen.** Check the `split` (840 px, a window
  snapped to half a screen) and `laptop` (1024 px) captures as carefully as
  phone and desktop. Cramped mid-width layouts are blocking.
- **Free games.** Never show "$0.00". Free and free-to-play games should read
  as free ("Free", "Get it free at Steam", "Free right now; nothing to wait
  for"), and there's no target price to chase.
- **Look cooler.** Borrow specific UI elements from popular modern sites and
  apps where they make sense for gamers, and say which site each comes from.

## Hard constraints

- No WebGL, blur, backdrop-filter or filter effects; the owner's GPU is
  disabled. Motion is transform/opacity only, cheap in software rendering,
  and rests when idle. A perpetual animation that burns CPU is a defect.
- Pricing honesty:
  - saved prices are never shown as live
  - "lowest ever" only with live history
  - no unconfirmed purchase prices
  - Steam savings compared in cents
- Keep the `data-testid` selectors and the rules in `CLAUDE.md`.

## Owner decisions (don't re-request)

- The site was renamed from Backlog to **Gemuzu**. Internal identifiers (the
  `backlog-*` storage keys, the `userBacklog` table, `Backlog*` components)
  were kept deliberately.
- A **pointer-following background light was removed** because it disappeared
  behind elements and was distracting. The slow ambient drift stays.
- The owned-game collection form stays expanded. Prices come first in the
  layout instead.

## Review output format

```
SCORE: x.x/10
Categories: 1 x · 2 x · 3 x · 4 x · 5 x · 6 x · 7 x · 8 x
Gates: honesty P/F · a11y P/F · layout P/F · stability P/F · states P/F · touch P/F
  (one line of evidence each)
BLOCKING FIXES (max 6, most important first; each cites a screenshot or
  measurement and gives concrete values)
KEEP (what must not regress)
```

## Score history

| Round | astra | Opus | Notes                                                                                           |
| ----- | ----- | ---- | ----------------------------------------------------------------------------------------------- |
| 1     | 7.2   | 7.0  | Baseline; 5–6 gates failing                                                                     |
| 2     | 8.7   | 7.8  | Gates mostly pass; Opus asked for a bolder visual direction                                     |
| 3     | 8.7   | 8.4  | Mastheads, cinematic heroes, spotlight, Gemuzu rename, boot animation                           |
| 4     | 9.1   | 8.7  | Codex workers: masthead art, deals billboard, wishlist cards, updates, patch reader; gate fixes |
| 5     | 9.0 (9.2 capped) | 8.9 | All round-4 fixes in; astra capped by honesty (free follow-up store) and stability (art 404s) |
| 6     | 9.4   | 9.1  | All gates pass; open: hashed Steam art, singleton deal card, nav/back link over hero, digest "would" bug, phone edition rows |
| 7     | —     | 9.2  | astra hit the Codex limit; Opus: AA over art, billboard art, patch counts, singleton was-price |
| 8     | 9.0 (9.31 capped) | 9.0 (9.2 capped) | Deck everywhere, Riot games, aurora; capped by Deals placeholder overflow (both), deck a11y, −$0.00 ledger, Riot editor (astra) |
| 9     | 9.0 (9.32 capped) | 9.3 | All audit gates pass; astra caps on stale offline savings and unknown spend; both flag Deals ranking/deck, Riot leftovers, transitions |
| 10    | 9.0 (9.20 capped) | 9.0 (9.1 capped) | Price Radar, arrow chart, edition matching; capped by honesty/layout |
| 11    | 9.0 (capped) | 9.0 (9.2 capped) | Gates: honesty, layout, states (astra); layout (Opus) |
| 12    | 9.0 (9.31 capped) | 9.0 (9.2 capped) | astra: honesty (game-price route expiry), layout (gap vs target label), states (unfinished edition lookup) |
| 13    | — (Opus B stand-in: 9.0, 9.28 capped) | 9.3 (9.26, no cap) | Codex out of usage: two Opus reviewers. B caps on states (aged price shown as outage); A: first round with no gate fail since round 9 |
| 14    | 9.0 (9.35 capped) | 9.0 (9.34 capped) | Both cap on layout (target label on the gap band); astra also honesty (game-detail ledger saving after Steam expiry) and states (aged reads counted as checked) |
| 15    | 9.0 (9.28 capped) | 9.0 (9.18 capped) | astra: honesty (game detail saving from an expired Steam read; Deals checked only the older timestamp), layout, states, touch (short phone titles < 44 px). Opus: layout (Deals buy links truncate store names), states (Steam-only checks give "no hit" verdicts) |
| 16    | 9.0 (9.29 capped) | 9.3 (9.26, no gate failed) | astra: honesty (catalog low took a new price's date), layout (edition suffix clipped at 768/paired), states (search labelled sales, history-only failure had no retry, futile retries). Opus: outage stated 4–6 times with futile retries while CheapShark is paused; offline cards blame stores; phone fallback Buy floats; desktop fallback half-finished; happy path not captured |

## Status and open items

This section is the hand-off between sessions. Update it whenever a round ends
or a fix lands, so a fresh context can resume without the conversation.

**How to resume a round**

1. `pnpm --filter @acme/nextjs ux:audit` (production build, writes `ux/report/`).
2. Send `ux/report` + this file + `RUBRIC.md` to both reviewers:
   - astra: `codex exec -m gpt-6.2-astra -s read-only` with the key screenshots
     attached via `-i`;
   - Opus: a subagent that reads the files.
3. Turn blocking fixes into tasks and send them to `gpt-6.2-sol` workers. Each
   worker gets its own git worktree, `ux/WORKER.md` plus a task spec, and
   strict file ownership. Merge their branches after review, then run the
   verification commands in `CLAUDE.md`.

**Done after the round-4 reviews (in round 5)**

- Fonts: the next/font variables moved to `<html>`, so Barlow Condensed and
  IBM Plex Mono now actually render (Opus fix 1).
- Home LCP: the hero art goes through the image optimizer (about 3.2 s → about
  0.2 s) (astra fix 6).
- Free games no longer get a target prompt anywhere (astra fix 1).
- Patch "old → new" values only appear for clean numbers and show once at
  narrow widths (astra fix 3).
- Updates entries lead with topics and one concrete change line from
  `digestNews`, never invented (astra fix 4).
- The history-aware `BackLink` ("Back to Updates") is used on game and patch
  pages.
- "Dashboard" is renamed "Home".
- Wishlist (astra 2 + 5, Opus 3): "Prices unavailable", "History unavailable",
  saved targets visible while loading, compact cards (merged from `codex/wishlist`).
- PR 7 (`feat/ui-council-2`) is merged to main. `feat/ui-council-5` holds the
  wishlist work and still needs its own PR.
- Round-5 workers (deals, updates, mastheads, patch-classifier,
  audit-additions) are merged into `feat/ui-council-5`:
  - deals: the featured deal leads with the Steam saving; unmatched editions
    are compact rows; free CTAs read "Get it free at"; the phone ribbon is
    an inline badge.
  - updates: counts follow the tab and say "in 30 days"; patch rows show
    nerf/buff counts. The API computes `patchCounts`, so the full notes
    never reach the client.
  - mastheads: the page word fits and fades; the art starts at 1024px; the
    Home and Library nits are done.
  - patch reader: the last from/to match is used; values must be numeric;
    "buildup" counts as costly; every row has a chip; the glance caption
    says "sorted automatically".
  - audit: asserts the fonts render and that detail pages have a back link.
- Deadlock "Free on Steam" (nit) is **won't fix**: Steam's appdetails
  reports `is_free: false` (invite-only), so the honest "No store is listing
  a price" stays.

**Round 5 (2026-11-17):** astra 9.0 (9.2 weighted, capped by gates), Opus 8.9.
Full reviews: `ux/reviews/opus-r5.md`, `ux/reviews/astra-r5.md`. PR 8 merged.

**Round-6 workers merged** into `feat/ui-council-6`: deals, heroes,
wishlist, updates, art-audit (each covers its round-5 blocking fixes; see
`ux/reviews/*-r5.md`). Checks pass: validators (154 tests), typecheck,
e2e (61).

**Round 6 (2026-11-17): astra 9.4, Opus 9.1, every gate passes.** Reviews:
`ux/reviews/astra-r6.md`, `ux/reviews/opus-r6.md`. Round-7 workers (specs in
`../gemuzu-wt/specs7/`, worktrees `../gemuzu-wt/<task>`, branches
`codex/<task>`):

- `art`: resolve hashed Steam art via appdetails; hide fallback covers in
  the masthead (astra 4, Opus 1, resolver and masthead side).
- `deal-layout`: singleton matched card from 768px, phone edition rows,
  billboard without art (astra 3 + 4 billboard side, Opus 1 billboard side,
  Opus 2, Opus 4).
- `chrome`: readable wrapped nav over game heroes at 640–1023px, touch back-link
  spacing and arrow (astra 1, Opus 3).
- `digest`: "Fixed … would occur" leads, no generic subjects, Known Issues
  aren't changes, bounded fallback excerpt, phone topic separator (astra 2,
  Opus 5).

`isFallbackArt`, `GameArt onMissing` (game-ui.tsx) and the `X-Gemuzu-Art: fallback` header were
added before the workers branched. Workers launched 2026-11-17 (outputs in
`../gemuzu-wt/specs7/out-<task>.md`). Next: merge workers, verify, re-audit,
round-7 reviews.

**Round 7 (2026-11-17): all four workers are merged.** Also landed, at the
owner's request: top-aligned mastheads, a 68px nav on wide screens, and the
cover fan on hover. Checks: validators 190, typecheck, e2e 71/71, and the
audit with every gate passing. The astra and Opus round-7 reviews are
running (packet `council/r7` in the session scratchpad). Next: save the
reviews as `ux/reviews/*-r7.md`, then dispatch their blocking fixes.

**Codex usage limit hit again (2026-11-17).** The astra round-7 review failed
before writing anything; Codex resets at 2026-11-18 02:59. To resume, rerun
astra on `council/r7`:
`codex exec -m gpt-6.2-astra -s read-only --skip-git-repo-check -o ../astra-r7.md - < prompt.md`
from the `r7` folder. Rebuild the packet first if the scratchpad was cleared.

**Round 8 (2026-11-18): astra 6.2 9.0 (9.31 capped), Opus 9.0 (9.2 capped).**
Reviews: `ux/reviews/astra-r8.md` and `ux/reviews/opus-r8.md` (with deck
verdicts, QoL, competitor features and modernisation lists). Round-9 workers
on `gpt-6.2-sol` (specs in `../gemuzu-wt/specs9/`):
- `r9-fixes`: Deals placeholder overflow, cents-safe game ledger, instant
  colour changes, Steam-comparable deals first.
- `r9-riot`: Riot games get no target controls and no Steam launch.

The masthead deck (keyboard access, the 1024px overlap, and the per-page
verdicts) waits for the owner's per-page decision.

**Owner decision (2026-11-18): the deck stays on every page for now.** A
deck on every page may be redundant, but it stays until per-page
alternatives are designed and agreed. The candidates are in the round-8
reviews:
- an "up next" hand with tags for Home;
- progress tags for Library;
- price tags for Wishlist;
- Steam-saving pills or a podium for Deals;
- a 30-day patch-activity strip for Updates.

Round-9 work merged: `r9-riot` and `r9-fixes` (79/79 e2e). Running:
`r9-polish`:
- deck keyboard and screen-reader access;
- the deck no longer overlapping text at 1024px;
- a compact deck at 768–1023px;
- the phone chip scroll hint;
- Deals stat copy;
- free-row alignment;
- Library launcher-first meta.

Gemini review: `ux/reviews/gemini-r8.md` (9.0).

## Resume here (session ended 2026-11-18)

State: `feat/ui-council-6` is pushed with no PR yet. Round 9's `r9-riot`,
`r9-fixes` and `r9-polish` are merged, and the full e2e suite passes (85
tests). The round-9 audit and reviews haven't run yet.

Next, in order:
1. **Wire in the Gemini art** (in `apps/nextjs/public/art/`, from
   `ux/handoff/gemini/`):
   - Show the empty-state SVGs inline on the empty Library, Wishlist,
     Updates and Deals pages. Map `--art-ink`, `--art-muted` and
     `--art-accent` to the theme tokens; the art is decorative
     (`aria-hidden`).
   - Tweaks: crop the Wishlist and Updates viewBoxes so the art is centred;
     replace Deals' ✓ with a neutral dash; turn Library's hovering cartridge
     into a card; make the cartridge label an outline with a light tint.
   - The cartridge appears only in the boot and loading moments (brand
     motif: cards lead; see the Gemini README).
   - Fallback and share art: prefer the v2 outputs if the owner ran
     `tasks/B-card-back-v2.md` and `tasks/C-share-background-v2.md` (raw
     files in `ux/handoff/gemini/reviews/`, gitignored). Otherwise use
     `fallback-*.webp` and `og-background.jpg`.
2. **Masthead concepts:** astra's design consult is in
   `ux/reviews/astra-consult.md`. The owner picks a concept per page; the
   deck stays on every page until then.
3. **Round 9:** `pnpm --filter @acme/nextjs ux:audit`, then reviews from
   astra (`gpt-6.2-astra`), Opus (a subagent) and optionally Gemini (task E
   with fresh screenshots).
4. **Open the PR** for `feat/ui-council-6` → main and merge when CI is
   green.

Housekeeping:
- The poller workflow is disabled on GitHub (it never worked: no
  deployment, secrets or endpoint). A local edit to `cron-poller.yml` is
  deliberately uncommitted.
- Codex needs CLI 0.170.0 or later for the 6.2 models.
- Worktrees `r9-*` and branches `codex/r9-*` can be removed (they're
  merged).

**Owner's next features (2026-11-18):**
1. **Edition matching:** ITAD lookup gives editions a Steam comparison.
2. **Price history:** a 90-day sparkline and dated 3- and 12-month lows,
   from ITAD plus our own snapshots.
3. **Steam import:** owned games, playtime and wishlist from a public
   profile.
4. **Patch alerts:** keyword watch on parsed patch notes; delivery needs
   the site deployed with a scheduled job.

Masthead concepts are still being explored (astra's consult plus a
brainstorm). The deck stays until a direction is chosen.

**Masthead decisions (owner, 2026-11-18):**
- **Home:** leave the card deck as it is for now.
- **Deals:** **Price Radar**. Each dot is a matched deal; its distance from
  the centre is how far it's below Steam (verified, cent-safe comparisons
  only); lime marks a dated 12-month low once price history exists; hover or
  focus names the game. It gets richer as edition matching lands.
- **Library:** keep the current card system (the tucked hand).
- **Wishlist:** a **dynamic arrow price chart**. It shows the price history
  of the closest-to-target game over a selectable period (30 days, 90 days
  or 12 months) as a stepped line that jumps up or down at each recorded
  price change and ends in an arrowhead at today's checked price. The target
  is a dashed line, and each step's date and store show on hover or focus.
  The line draws left to right once (transform/opacity only, instant under
  reduced motion). It shows only observed prices with their dates; gaps
  read "no data", never interpolated. It needs price history; until then
  the chart says how many observations exist.
- **Updates:** undecided (candidates: Patch Calendar, Watchlist Pings,
  Signal Meter).

Sequencing: the Radar and the arrow chart lean on price history and edition
matching, so build those data features first (or alongside), then the two
mastheads.

**Round 9 (2026-11-18): astra 6.2 9.0 (9.32 capped), Opus 9.3 (no cap).**
Reviews: `ux/reviews/astra-r9.md` and `ux/reviews/opus-r9.md`. The owner
asked to review the fix list before any jobs are sent.

**Round 10 workers (2026-11-18), on `gpt-6.2-sol`, specs in
`../gemuzu-wt/specs10/`:**
- `r10-price`: offline/stale price honesty, unknown spend, alert reasons,
  Riot price exclusion, outage de-duplication, Deals ranking pool, copy.
- `r10-polish`: Riot launcher everywhere, card transition, empty masthead
  band, art end-state and a Home illustration, copy.
- `r10-data`: `price_snapshots` table with daily snapshots, dated
  CheapShark low, the `getPriceHistory` route, and Steam title-based edition
  matching (`steamMatch`).

**IsThereAnyDeal is NOT used.** Its API terms forbid competing apps
("MUST NOT make an app that could be considered a competition to
IsThereAnyDeal"). Price history comes from our own snapshots plus
CheapShark's dated low; edition matching uses Steam's store search.

Next: a masthead worker (`r10-mastheads`: Deals Price Radar and the Wishlist
arrow chart) once `r10-data` merges.

**Round 10 merged (2026-11-18):** `r10-price`, `r10-polish`, `r10-data`
and `r10-mastheads`.
- **Deals:** the Price Radar replaces the deck. It spans 0–100% below Steam,
  with rings at 25%, 50% and 75%.
- **Wishlist:** the arrow price chart replaces the deck. It's sparse ("1
  price observed") until snapshots accumulate.
- **Local database:** Postgres runs via `docker compose up -d postgres`;
  `0003_price_snapshots.sql` is applied by hand (the project has no migrate
  script, only `db:push`).
- **Tests:** e2e 98/99; "compact masthead decks clear the heading" is a
  load flake that passes alone.

Follow-ups:
- **Edition matching:** title search rarely matches editions (2 of 40).
  Match against the base game's `package_groups` in Steam appdetails
  instead.
- **Updates masthead:** still undecided.
- **Next:** the round-10 audit and reviews (done; see below).
- **Later features:** Steam import, then patch alerts (which need a
  deployment and scheduled job).


**Round 10 (2026-11-19): astra 9.0 (9.20 capped), Opus 9.0 (9.1 capped).**
Both reviewers failed the honesty gate on the same thing: Steam edition prices
were cached 24 h and shown as checked just now. Reviews:
`ux/reviews/astra-r10.md` and `ux/reviews/opus-r10.md`. All audit gates passed
(worst CLS 0.092). The Wishlist "I own this" class bug is fixed.

**Round 11 workers (2026-12-01), `gpt-6.2-sol`, specs in
`../gemuzu-wt/specs11/`:** base commit adds `SteamMatch.checkedAt` and
`isSteamMatchFresh` (15 min).
- `r11-data`: match cached 24 h, price re-read every 5 min with a true
  `checkedAt`; searchDeals waits ≤ 1.5 s; the shared price hook expires after
  5 min while online.
- `r11-deals`: one cent-based comparison drives eyebrow, radar, ledger and Buy
  (Steam offers never win; a cheaper Steam package gets the Buy); billboard art
  and light-theme contrast; ledger rows after the first three cards; Radar with
  store sectors, 50/75/90 rings, HTML labels and legend, one tab stop.
- `r11-states`: Wishlist chart sparse state, gaps and free games; the game
  outage message moves into the price card; Home, nav badge, Updates chip and
  "Steam · not confirmed" leftovers.

**Round 11 (2026-12-01): astra 9.0 (gates: honesty, layout, states), Opus 9.0
(9.2 weighted; layout gate by hand).** Reviews: `ux/reviews/astra-r11.md`,
`ux/reviews/opus-r11.md`. Audit: every gate passes; e2e 108/108.
Round-10 fixes 1–3 and 6 resolved per Opus; Deals is half as long and its LCP
went from 3.4 s to 1.8 s. Integration lessons:
- The Tailwind Prettier plugin trims a leading space inside className template
  literals (`" col-span-full"`); use `cn()` for conditional classes.
- Late client data must not reorder visible content: hold ranked lists hidden
  (space kept) until the first check settles, capped at 3 s.
Open for round 12 (owner to approve before dispatch):
- Honesty: + Wishlist on an edition saves the base app (its price can trigger
  the edition's target); direct Steam quotes need the upstream `checkedAt`;
  a provider failure must read "Steam price unavailable · Retry", not "No Steam match".
- Layout: chart target label under the arrowhead; phone billboard title broken
  mid-word; 768 strip reason clipped; "· save" orphan at 840.
- Deals: late base-game prices leave a saving below "No Steam match" rows;
  ledger names ("Track", "Find on Steam") need the game; 12 px Track; wraps;
  "partner store" seller names.
- Radar: count ties and Steam-cheaper results; collapse at zero dots; small
  savings collapse on the centre; legend only for shown symbols; "PriceRadar".
- Chart: two sparse days draw no segment; per-period availability; a 3 s blank
  Wishlist while loading.

**Round 12 workers (2026-12-01), `gpt-6.2-sol`, specs in `../gemuzu-wt/specs12/`:**
`r12-deals` (Steam quotes with upstream `checkedAt` and status, edition wishlist
saves the base game, radar counts and geometry, ledger names and widths, store
names, freshness line) and `r12-chart` (consecutive-day rule, tracking-start
axis, per-period availability, label clear of the arrow, skeleton Wishlist
cards, two new audit gates). `r12-deals` hit the Codex usage limit during its
final lint pass; its work was complete and is merged.
Integration: phone Retry is a real 44 px box; radar labels break only between
words; Wishlist cards keep their track slot in an outage; default Wishlist sort
is Title A–Z (no reorder in view). Audit: all gates pass; e2e 117/117.
Phone Deals is 5,275 px (was 10,515).

**Round 12 Opus (2026-12-01): 9.0 (9.2 weighted), capped by a11y and layout,
both one-line cascade bugs.** Review: `ux/reviews/opus-r12.md`. Fixed the same
morning before astra's review: the Wishlist alert badge on its own page (dark
text on lime); the Deals strip's ≥ 768 rules (scoped to `.deals-page` to beat
`md:grid-cols-3`); Steam `success:false` = "Not sold on Steam"; honest offline
strip copy; one-line ledger cells at 768–1023; one row per edition (client
grouping + server alias match when exactly one package fits); Wishlist outage
row and "Price unavailable" cards; one offline notice on Deals; chart gaps as a
hatched axis band. Audit: all gates; e2e 118/118.
Lesson: when two stylesheets in the same layer target one element, the later
file wins at equal specificity; scope page rules (`.deals-page …`).

**Round 12 astra (2026-12-01): 9.0 (9.31 weighted), capped by honesty, layout
and states.** Review: `ux/reviews/astra-r12.md`. Reviewed after the Opus fixes.
Round-13 blocking list:
1. Honesty: `getGamePrices` stamps cache hits with `verifiedAt` = now, so a
   9-minute-old read still shows "$95.00 less than Steam" on Wishlist, Home
   price watch and game detail. Carry retailer and Steam read times through
   the route (incl. Steam fallback); expire each claim from its inputs; chart
   snapshot uses the original observation date.
2. States: a cold edition lookup past the server cutoff returns `none` → "No
   Steam match". Return a per-offer lookup status: "Checking Steam…" while a
   follow-up is pending, "Steam check unavailable · Retry" on failure, "No
   Steam match" only after a completed miss.
3. Grouping: two confirmed packages (Deluxe 1001, Digital Deluxe 1002) collapse
   into one row. Group by package ID; merge title-only aliases only when one
   identity fits. Legacy edition-title watches for a base app must show the
   base title and say the target is a base-game target before alerting.
4. Layout: chart "No data" gap label can overlap "Your target $25.00". Move
   the target into the caption when boxes intersect; extend the audit gate to
   both labels at 840/1024.
5. Ledger: 1024 truncates the edition ("Realms of Ruin…"); give the suffix its
   own line or the three-line title through 1279. At split widths use "No
   match" / "Not sold" with full accessible text.
6. Partial coverage: "No target hits among 1 of 2 games checked" + retry on
   Deals strip and Wishlist summary; wide Deals eyebrow "0 of 24 compared".
Also open from Opus 3: longer chart periods only when they add coverage.
Nits: reclaim the empty observations line at 840; "Only Steam listed a price".


**Round 13 workers (2026-12-01), specs in `../gemuzu-wt/specs13/`.** The
`gpt-6.2` models were refused by the old Codex CLI (0.163.0, `/usr/bin/codex`);
these three ran on `gpt-6.1-sol`. `codex update` installed 0.172.0 in
`~/.npm-global/bin`, which serves `gpt-6.2-*`; call it by full path until PATH
is fixed. `r13-prices` (upstream `offersCheckedAt`/`steamCheckedAt` on
getGamePrices, expiry on the shared clock for Wishlist/Home/game detail; legacy
edition watches need base-game confirmation), `r13-deals` (per-offer Steam
lookup status pending/failed/none with follow-up and Retry; group by package
ID; edition names through 1279; "No match"/"Not sold" at split widths; partial
coverage copy), `r13-wishlist` (gap vs target labels with caption fallback and
pairwise audit gate; periods only when they add coverage; Wishlist partial
coverage; nits).
Integration: worktree installs fail (esbuild postinstall / missing native
optional deps), so worktrees get `cp -al` of the main `node_modules`. Found
and fixed a real bug: `layout.tsx` imported `guestStateCookie` from a
`"use client"` module, so the server never saw saved guests and every saved
guest got the sample note then a 36 px jump. The name now lives in
`src/utils/guest-cookie.ts`. Audit: all gates; e2e 145/145; validators 267;
api 15; lint 10 known.
Lesson: never import values (only types) from a `"use client"` module into a
server component.

**Round 13 reviews (2026-12-01): two Opus agents (Codex usage exhausted).**
Opus A 9.3 (9.26 weighted, all gates pass): `ux/reviews/opus-r13.md`.
Opus B, astra's lens, 9.0 (9.28 weighted, states gate fails):
`ux/reviews/opus-b-r13.md`. Round-14 list (merged, both reviews):
1. Aged price ≠ outage (B1, A2, states gate): when a read passes the TTL,
   refetch (refetchInterval / staleTime from the upstream read), show "checking"
   or "checked N min ago", never "Couldn't reach the stores". Tolerate small
   clock skew (future-stamped reads). Price clock back to 30 s (round 13 made
   it 1 s; re-renders Deals and the navbar every second). Server and client
   TTL overlap leaves only ~2.5 min of live time; budget it.
2. Coverage wording (B2): "Only Steam listed a price" only when other stores
   were checked; stale Steam baseline on game detail must be marked; Home and
   Wishlist agree on Hades copy.
3. Wishlist masthead (A1, B3): default captures show the sparse state with a
   75–110 px empty block; outage leaves ~180 px empty; gap band sits at the
   low price, not the axis, and hides a target near the low; no "History
   unavailable" next to a drawn chart.
4. Deals lower half (A3): unmatched offers as loud as compared ones; eyebrow
   "12 of 12 beat Steam" vs radar "12 can't compare"; phone unmatched rows
   keep ~36 px blank.
5. Mid widths (A4): "Track▾" cramped in 60 px; "ed." cryptic; 768 card title
   truncated; 1024 title column ~172 px beside empty space.
6. Edition-check states (A5, B4): offers past the 40-lookup cap or a full
   queue are marked failed without asking Steam; ledger Retry needs the game
   in its name; missing full stop in partial-coverage copy.


**Round 14 (2026-12-01).** Items 1, 2 and 6 of the round-14 list fixed in this
session; items 3–5 by Codex `gpt-6.2-sol` workers (`specs14/r14-wishlist`,
`r14-deals`) after the usage reset.
- Aged ≠ outage: price queries are stale and re-checked when the oldest
  upstream read ages out (`priceExpiryOptions`: staleTime/refetchInterval from
  `readExpiresIn`, 1 s after expiry, 60 s back-off only when the answer itself
  came back expired), also on game detail's getGameDetails. "Couldn't be
  checked" counts only failed fetches, catalog data or offline. Reads up to
  2 min ahead of the device clock count as fresh. Price clock back to 30 s.
- Coverage copy: "Only Steam listed a price" only from a live check (shared
  `ONLY_STEAM`, Home = Wishlist); stale Steam baseline on game detail gets its
  own "checked N min ago".
- Edition checks: over-cap offers and a full lookup queue stay "pending" (the
  client follows up), never "failed" unasked; Retry is named for its game;
  full stops on partial-coverage copy.
- Workers: Wishlist chart defaults to the game with the most history (picker),
  history stays drawn in an outage, the gap band sits below the plot; Deals
  eyebrow and radar share one denominator, compared offers lead, uncompared
  rows are compact on phones, Track padded at mid widths, "Edition" label, wider
  title column at 1024–1279. Reverted the worker's "Find it on Steam to track"
  for offers Steam doesn't sell (they aren't on Steam; Track works by app id).
Integration: the coarse-pointer block in styles.css is unlayered, so it beats
every page stylesheet; phone Deals title padding (13 → 14 px, 43 → 45 px tall)
had to go there. Audit: all gates (106 captures); e2e 150/150; validators 269;
api 16; lint 10 known.

**Round 14 reviews (2026-12-01): astra 9.0 (9.35 weighted; honesty, layout,
states), Opus 9.0 (9.34 weighted; layout).** Reviews: `ux/reviews/astra-r14.md`,
`ux/reviews/opus-r14.md`. Round-15 list:
1. Chart target text on the hatched gap band (both, layout gate): include the
   gap rectangle in the target text's collision test (3 px margin), fall back
   to the caption; audit must measure text box vs band.
2. One freshness result per render (astra 1, honesty): game-detail ledger shows
   −$95 after the Steam read expired while the headline withdrew it; Deals
   comparison accepts reads 10 min ahead. Check each timestamp at render
   (TTL + 2 min forward tolerance) for headline, ledger, age label, Deals.
3. Count fresh checks explicitly (astra 3) and close the expiry gap (Opus 3):
   zero fresh results must not read "Nothing has hit your targets yet";
   re-check ~30 s before expiry; cap server cache reuse at 60 s so a re-check
   gets a new read; alerts/nav badge must not blink on idle pages.
4. Back off after a failed expiry refresh (astra 4): currently retries every
   1 s on 503; next automatic attempt at 60 s, manual Retry immediate.
5. Legacy edition watch in the Wishlist masthead (astra 2): base title, no
   target line or verdict until "Keep target for base game".
6. "Lowest seen" (astra 5): compute from stored observations plus the live
   read; today's live rise must not hide today's stored low.
7. Deals uncompared Buy link (Opus 2, layout gate): overflows into Find at
   768–1279 and wraps everywhere; use the empty "You save" cell. Uncompared
   tier still ~57 % of ledger height at 1440.
8. Wishlist masthead loading (Opus 4): text over a blank block, then a 43 px
   (desktop) / 93 px (phone) jump when history lands; today's mark is a plain
   dot; the arrowhead never shows in captures.

**Round 15 (2026-12-06), merged with PR #9, not yet reviewed.** Items 2–4 of
the round-15 list fixed in this session; 1, 5, 6, 8 by `r15-chart` and 7 by
`r15-deals` (`gpt-6.2-sol`, specs in `../gemuzu-wt/specs15/`).
- Freshness: one reading per render on game detail (price clock advanced at
  each expiry by `usePriceDeadline`); Deals rejects reads > 2 min ahead and
  withdraws a saving at its expiry, not the next 30 s tick.
- Re-checks 30 s before expiry; the server reuses a price read only while it
  has ≥ 90 s left (`PRICE_REUSE_MS`), so the re-check gets a new read; 60 s
  back-off after a failed re-check. Verdicts count only fresh checks ("No
  current prices to compare yet." / "No target hits among X of N games
  checked.").
- Chart: target text vs gap band collision with caption fallback; legacy
  watches use the base title with no target claim; arrowhead today mark;
  "Lowest seen" keeps today's stored low; loading footprint reserved; the
  outage keeps the same frame (axis + saved target) instead of collapsing
  (that collapse was CLS 0.118 on phone).
- Deals: uncompared Buy spans the empty saving cell; uncompared rows pair at
  ≥ 1280. Phone fixes in the unlayered coarse block: inline price links
  `inline-flex` (were 15 px tall), short inline titles padded to 44 px wide.
Audit: all gates (111 captures, 89 interaction checks); e2e 152 + 3 load
flakes that pass alone; validators 269; api 17; lint 10 known.
Known issues and future scope: `docs/known-issues.md`.

**Round 15 reviews (2026-12-06).** Opus 9.0 (9.18 weighted; layout and states
gates): `ux/reviews/opus-r15.md`. astra 9.0 (9.28 weighted; honesty, layout,
states and touch gates): `ux/reviews/astra-r15.md`, re-run after a Codex usage
limit against the 06:41 live audit (the first round-15 audit ran while
CheapShark was down). PR #9
merged to main (`cad3763`); CI fixes in PR #10 (`7f5a0e8`).

Round-16 list (Opus 1–5, astra A1–A6 merged in):
1. Deals buy links truncate the store name ("Get it free at Epic Ga…",
   "Check price at Epic Games St…") at 768–1440 (layout gate): the round-15
   one-line fix clips. Show the full store name: shorter verb ("Buy ↗" with
   the store on the seller line, as compared rows do) or allow two lines
   with a fixed row height; test with the longest real store names.
2. Steam-only verdicts (states gate), owner decision 2026-12-06: when other
   stores fail, Steam stays the default price source, but
   - positive verdicts stand ("Target met at Steam" is true and buyable);
   - negative verdicts must not claim full coverage: "Steam is above your
     target · other stores couldn't be checked · Try again" on Home,
     Wishlist and the Deals strip; Steam-only rows do not count as fully
     checked for "Nothing has hit your targets yet".
3. Deals outage falls back to Steam, owner decision 2026-12-06: when
   CheapShark is unreachable, show Steam's current specials (live) instead of
   the month-old saved catalog, labelled "Other stores are unreachable.
   Showing Steam's current sales."; hide the radar and the "You save vs
   Steam" column (nothing is compared); the saved catalog stays the last
   resort when Steam is also down. Also fixes Opus 4 (catalog ledger kept the
   live columns; ISO date in the banner).
4. Wishlist chart header in outage/sparse states: no empty bordered box or
   unlabelled dashed line; no jump when sparse history lands (phone CLS
   0.066, desktop 43 px, phone 109 px).
5. Chart labels: "No data" belongs on its band, not the target line; today's
   arrowhead must read as the line's end, not an icon.
6. Done by the integrator before dispatch (astra 1–2, honesty gate):
   - Deals applies the 5-minute TTL and 2-minute forward tolerance to the
     store read and the Steam read separately (it checked only the older);
     e2e for each read alone stamped 10 min ahead.
   - `usePriceDeadline` advances the shared price clock at once when a
     claim is already past its expiry on real time while the clock lags
     (game detail showed −$95.00 from a 5:05-old Steam read); e2e for a
     response that arrives with its Steam read already expired.
7. Wishlist masthead, summary and Deals strip share one coverage count
   (astra 3): no "0 of 2 at your price" at zero fresh checks; Steam-only
   misses say "Neither target was met at Steam. Other stores couldn't be
   checked." with Try again (with item 2).
8. Free offers and editions (astra 4): keep **Free** in the price column,
   "Get at Epic Games Store ↗", edition suffix gets a second line; add the
   long free-store label to the geometry fixture (with item 1).
9. Short phone titles (astra 5): a real 44 × 44 px minimum hit box on
   coarse pointers, clamping on an inner text element; verify taps near both
   edges of a `FEZ` link at 390 px.
10. Chart loading vs outage (astra 6): "Loading price history…" while
    pending; after failure keep the axis and saved target, hide the empty
    control outline, keep Try again (with item 4).

**Round 16 integration (2026-12-06).** Three Codex workers (`r16-deals`,
`r16-verdicts`, `r16-chart`) covered items 1–5 and 7–10; item 6 landed
before dispatch (`af7a53d`). Integrator fixes on top:
- The branch was cut from a stale local `main`; PR #10's two test fixes were
  carried over.
- Paired uncompared rows (≥ 1280) wrapped "Buy at Green Man Gaming": they
  now drop the verb ("Green Man Gaming ↗"; the accessible name keeps it)
  and give the price a fixed 56 px track so prices align.
- The worker turned an aged live offer (kept after a failed re-check) into
  a "Saved Dec 6" catalog tag; it keeps "Last checked N min ago" again. The
  dated tag is for the saved catalog only.
- The sparse chart note collided with today's mark at 768/840 (chart gate):
  it now tries the two-line, three-line and short ("1 price observed so
  far") layouts in three bands (centre, above and below the target) and
  falls back to the caption.
- Live Steam fallback (CheapShark rate-limited the audit with 429s) showed
  Deals CLS 0.335/0.414 at 768/840: the subtitle vanished and the store
  filter note wrapped onto a new row. The subtitle stays, and the note is
  "Stores: Steam only" (sr-only "until other stores respond"); CLS is now
  0.028/0/0.035 at 768/840/1440. Steam-sale rows get their own layout
  (normal titles, price · was-price · discount on one line under "Steam
  price").
- FEZ edge-tap test: the link sat under the fixed phone tab bar; the test
  now centres it and stubs the game page.

**Round 16 continued (2026-12-06, owner away until ~11:00).** CheapShark
rate-limited us (429) after three live audits; consulted astra
(scratchpad `ratelimit/astra.md`) and shipped its plan: a CheapShark breaker
with a single probe (`6cccc27`), `CHEAPSHARK_CONTACT` in the User-Agent,
cached identities and batched `games?ids=` lookups (`40ba5ee`), and audit
replay (`7d5084b`, `ux/upstream/README.md`). Codex was out of usage until
09:56, so the integrator did these and the outstanding findings:
- Home: What changed stacks under Price watch at ≥1024 (no gap beside Play
  next); news leads cut at 140 characters end with "…".
- Wishlist: the chart verdict gets its own line (768 px CLS 0.107 → 0.002);
  outage cards say "Stores didn't respond · Try again" and why the track is
  missing; the summary names a single unchecked game.
- Deals: Steam-fallback layout and CLS; full store names; "Still checking
  Steam · Retry" for a stalled lookup; re-check 30 s before the oldest
  offer/quote expires (Steam quotes reused only within PRICE_REUSE_MS);
  radar caption one figure per line; billboard action column fits its
  button; phone rows reserve two ledger lines; titles wrap pretty.
- Game detail: "Lowest recorded $17.99 · saved Oct 29"; wrapped hero buttons
  share one width. Updates: corner count badges below 1200 px (no reserved
  blank, no reflow). Phone tab-bar badges clear their icons. App icons in
  the current palette. "Wishlist base game" accessible name without "+".

**Round 16 reviews (2026-12-06).** Opus 9.3 (9.26 weighted, no gate failed;
first round without a cap): `ux/reviews/opus-r16.md`. Every round-15 blocking
item from both reviewers resolved. astra runs after the Codex reset (09:58).

Round-17 work (integrator, Codex out of usage; `1f7cd8f` and after):
1. One statement, one control (Opus 1): the API reports `otherStoresRetryAt`
   while the CheapShark breaker is open; Wishlist puts the verdict in the
   masthead and the coverage once in the summary with one retry, or "next
   check about 1:05 PM" with no retry while paused; cards repeat coverage
   only when theirs differs from the page's; the chart's retry moved to the
   summary; Deals' banner owns the retry or next check and the strip doesn't
   restate it; Home's Price watch footer gives the next check. e2e for the
   paused Wishlist and Deals.
2. Offline Wishlist (Opus 2): cards say "Offline" with no button, the chart
   keeps its frame ("Price history returns when you reconnect."), and the
   summary row says "You're offline. Your targets are saved."
3. Phone fallback (Opus 3): Steam-sale Buy is a full-width button aligned
   with the price; strip separator " · "; the coarse strip retry no longer
   grows its line.
4. Desktop fallback (Opus 4): a "Steam sales" status block (games · checked,
   other stores · next check) fills the radar slot; Steam-sale rows have a
   64 px art column, one-line Buy, and a header aligned with the price. Not
   done: collapsing the strip in the fallback (it keeps its loading height so
   alerts arriving never move the results; collapsing after load would trade
   a 60 px shift for the blank).
5. Captures (Opus 5): the audit adds compared Deals at 390/840/1024/1280/1440
   and the saved catalog, from fixed data (`ux/deal-fixtures.ts`).
Nitpicks done: fallback "Searching Steam only" for a search; fallback sorts
by discount; no lone Steam baseline row on game detail in Steam-only;
loading label "Lowest"; "Tracking since today"; roomier sparse note;
Steam-only cards drop the blank tail.

**astra round 16 (2026-12-06):** 9.0 (9.29 weighted; honesty, layout and
states gates): `ux/reviews/astra-r16.md`. All in round 17:
1. A dated catalog low keeps its own value; a lower price seen today no longer
   inherits "saved Oct 29" (API test).
2. Uncompared titles allow three lines; edition suffixes fit at 768–1440 (e2e
   asserts fit at six widths).
3. Fallback title searches read "Steam prices" / "Showing Steam search
   results"; "Steam sales" only for the specials feed.
4. Deals listings are reused only within PRICE_REUSE_MS, so the 30 s early
   re-check gets a newer read.
5. A history-only failure offers "Retry history" (refetches the history only).
6. One recovery control / next check time / offline copy: done with Opus 1–2.

**Round 17 reviews (2026-12-06).** Opus 9.3 (9.33 weighted, all gates
pass): `ux/reviews/opus-r17.md`. astra hit the Codex limit; it re-runs at
15:00. Round 18 (integrator):
1. Game detail gives the next check time instead of a retry while paused;
   coarse inline retries don't grow their line (e2e).
2. Phone Deals rows lead with a 16 px offer price (Steam amount and saving
   12 px, store name quiet); the phone billboard keeps its full label; the
   free short label is "Get free".
3. Outage/offline Wishlist: the chart draws the saved target across its frame
   ("$25.00 target"); cards show a target-only track and one "Offline ·
   price unavailable" line; the global offline toast stays off Wishlist.
4. Steam-fallback masthead: eyebrow "Other stores unreachable", next check
   only in the status block at ≥900 px, and the deepest Steam cuts as three
   capsules filling the band.

**Round 18 review (2026-12-06).** Opus 9.4 (9.41 weighted, all gates pass):
`ux/reviews/opus-r18.md`. Round 19 (integrator):
1. Offline/outage Wishlist cards: the missing-price message is one line
   across the row; no empty source cell or comparison slot; no legend under
   a lone target tick; the offline chart caption names the target only.
2. Saved catalog: dated eyebrow at every width ("Saved Oct 29 · stores not
   responding"), saved discounts as capsules in the masthead, catalog sorted
   by discount, each row shows "−65% · was $69.99"; uncompared art sits on
   the ledger's left edge (titles still aligned with compared rows).
3. Catalog lows read "· saved Oct 29" on Wishlist (as on game detail); the
   Home tile says "at Steam · other stores paused" while paused.
Also: the UX audit builds into `.next-ux` (it had been replacing the files
of a running `next start` on `.next`, giving 500s on :3100), and its
price-font check measures a shown price only.

**Round 19 review (2026-12-06).** Opus 9.4 (9.45 weighted, all gates pass):
`ux/reviews/opus-r19.md`. Round 20 (integrator):
1. Phone Wishlist cards size to their content (no fixed 416 px reserve;
   tails 58–79 px → 13 px of padding); the loading card matches a live
   card's lines, so a card only ever loses the comparison line a Steam-only
   listing hides.
2. A wishlisted deck card keeps its price in line at 768–1023: the wishlist
   chip is an equal peer of "I own this" and reads "♥ Wishlisted" below
   1024 px (e2e at 768/840/1024).
3. The Home alert tile's caption doesn't repeat its value's "at Steam"
   ("other stores paused" / "other stores didn't respond"; e2e).

**Round 20 reviews (2026-12-06).** Opus **9.5** (9.51 weighted, no gate
fails, no blocking fixes): `ux/reviews/opus-r20.md`. astra 9.0 (9.39
weighted; honesty and states gates): `ux/reviews/astra-r20.md`. Round 21
(astra's list):
1. Offline or without a current check, the chart's low reads "Previously
   recorded low $17.99 · Nov 2026" (caption and marker); e2e for a warm
   online → offline transition.
2. Steam title searches count "N search results", not "on sale" (e2e at
   1024 px).
3. A failed configured history read is an error (the client shows Retry
   history); an unconfigured store stays an empty history.
   `PRICE_HISTORY=off` runs without the snapshot store; the UX audit and the
   e2e server use it (no local or e2e database).
4. Deals schedules the "next check" its banner announces even with no offers
   (e2e: one request after the deadline, none before).
5. Offline with no target, the chart says "Reconnect to see price history";
   a saved target's amount is in the accessible caption.

**Round 21 reviews (2026-12-06).** Opus **9.5** (9.53, no blocking fixes):
`ux/reviews/opus-r21.md`. astra hit the Codex limit; it re-runs at 20:02.
Round 22 (Opus's polish list, so the evidence stops contradicting itself):
a failed snapshot read keeps the CheapShark low beside Retry history
(`historyUnavailable`); retained lows keep "(CheapShark)"; saved dates and
times never break; a no-price track is unfilled; the compact Track bookmark
is filled for tracked games and labelled; the audit fixture's wishlist strip
agrees with its deals (Hades $9.99 under its $10 target); the free capsule
reads "Free"; game detail doesn't say Steam twice; deck cards lift under the
pointer and a just-wishlisted chip flashes once (not with reduced motion).
e2e 193/193. The known parallel-load flake, when it appears, is "compact
masthead decks clear the heading and wrapped navigation" (smoke.spec.ts
~1035); it passes alone.

**Round 23 (2026-12-06): Gemini's audit quick wins and owner decisions.**
Gemini's UI/UX and conversion audit is `docs/ux-conversion-audit-2026-12.md`.
Owner: hide the boot intro for now (plays only with `?boot`); add Google
sign-in (shown in a Sign in menu when `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`
are set; Discord-only otherwise, named on phones); brand focus is video-game
motifs (the card deck is just the Library widget); the Wishlist chart and the
repeated decks are up for redesign (Gemini is drafting masthead directions).
Quick wins shipped: light `--subtle` 4.74:1 on muted; Track options close on
Escape/outside click; the Wishlist badge always counts games (alerts get a
dot); "Save target" button in the wishlist prompt; Deals count says "from N
offers" only when grouped; "Stores · Steam" pill in the fallback; sort menus
and table cells don't wrap; opaque phone tab bar; 24 px radar/chart hit
areas; patch reader tabs with arrow keys; game description Read more; "Spent
on unplayed". Not reproduced: "/" typing into the search (a real key press
leaves it empty).

**Round 22 astra review and round 24 fixes (2026-12-06).** astra **9.0**
(9.46; honesty and states gates): `ux/reviews/astra-r22.md`. Its two
blockers are fixed: the chart qualifies a low by the charted game's own
price check (a retained low says "Previously recorded low … (CheapShark)"
only when that game's check is stale, offline or failed), and a failed
history refresh with data on screen keeps the series, says "Couldn't
refresh price history" and offers Retry history. Audit (cheapshark-429
replay): 124 captures, 96 interaction checks, all gates pass, 0 live
calls. e2e 195/195.

**Round 24 astra review and round 25 fix (2026-12-06).** astra **9.0**
(9.51 weighted; capped by the pricing-honesty gate): `ux/reviews/astra-r24.md`.
Both round-22 blockers verified fixed. One remaining case: a fresh offer with
a history read past its 5-minute freshness still said "Lowest ever". Round
25: the low reads "Previously recorded low … (CheapShark)" (caption and
marker) when the charted game's history read is stale or its fresh offer is
below the recorded low; when the offer is rechecked after a stale history
read, the chart re-reads the history, and "Lowest ever" returns once that
read lands. e2e covers both (the aged-history test fails without the fix);
197/197.

**Round 25 astra re-check and round 26 fixes (2026-12-06).** astra **9.0**
(9.51 weighted; pricing-honesty gate): `ux/reviews/astra-r25.md`. The
round-24 case is verified fixed. Round 26, its two items:
1. The CheapShark low carries its own read time (`allTimeLow.checkedAt`,
   kept through server reuse); the chart qualifies the low ("Previously
   recorded low … (CheapShark)", caption and marker) once that read is
   5 minutes old, even when our history read is fresh (API and e2e tests).
2. The automatic history re-read runs once per offer check (game and offer
   time); a failing read leaves Retry history instead of looping (e2e: one
   read where the old code made 53).
e2e 199/199; api 41; validators 269.

**Round 26 astra re-check and round 27 fix (2026-12-06).** astra **9.0**
(9.51 weighted; pricing-honesty gate): `ux/reviews/astra-r26.md`. Both
round-26 fixes verified. Owner: fix item 2 only. Round 27: the automatic
history re-read remembers the last offer check per game, so switching games
and back doesn't retry the same check (e2e extended: one read per game; the
previous code made two). Item 1 (qualify a fresh CheapShark low while the
snapshot history is unavailable) is not adopted for now: that low is a fresh
CheapShark read, and Opus's round-21 polish asked to keep it beside Retry
history. Nitpick (require `allTimeLow.checkedAt`) is open.
e2e 199/199.

**Round 27 reviews (2026-12-08).** astra **9.5** (9.51, all gates pass, no
blocking fixes): `ux/reviews/astra-r27.md`; it withdrew round-26 item 1 (a
fresh, dated CheapShark low beside a failed snapshot read is honest). Opus
**9.4** (9.44, all gates pass, 3 blocking fixes): `ux/reviews/opus-r27.md`.
Round 28 (Opus's list):
1. The Deals wishlist strip leads with target hits and fits two games at
   768–1023 px (the third is "+1 more on Wishlist", not a hidden scroll);
   e2e checks every strip price stays inside the strip at 768/840/1000.
2. Tracked ledger rows say "♥ Wishlisted ▾" / "In library ▾", like the deal
   cards; the 1024–1279 actions column widens to 216 px (Steam column 116 px)
   so the label fits; e2e checks the fit at 1024/1280/1440.
3. Home's What changed names the posts it leaves out ("1 more patch note on
   Updates") instead of "Nothing else in the last 30 days" (e2e fails on the
   old code).
Also: the Sign in menu closes on Escape/outside click on every page (picker
hook moved to the navbar); `allTimeLow.checkedAt` is required; "saved" and
its date never split. e2e 200/200; audit all gates.

**Round 28 review (2026-12-08): 9.5 reached.** Opus **9.5** (9.52, all gates
pass, no blocking fixes): `ux/reviews/opus-r28.md`; with astra's round-27
9.5, both reviewers are at the goal. From here 9.5 is a floor checked at
milestones (both reviewers on the same build), and improvements climb
measurable metrics instead: peak CLS, layout shifts on a slow connection,
web-design-guidelines findings, speed. Design decisions are made with the
agent skills (`docs/agent-tooling.md`); Codex implements exact specs; Opus
and astra still score.

Step 1 (Opus r28 nits): "+N more on Wishlist" counts every hidden target hit
(it never went past "+1"); the strip says "over target"; Deals says
"Wishlisted" on cards and rows; the ≥1280 actions column fits the label;
"Gemuzu's price history didn't load" says whose history failed; phone pages
lose ~40 px of bottom space; nav badges 12 px. Also the new logo: the
cartridge mark with a "G" label (Gemini's `05-cartridge-v2-b`) in the
navbar, tab icon and app icons, with sources and `brand:icons` in
`apps/nextjs/brand/`.

**M2.7 closed (2026-12-08).** Same build, `main` at `5bb6c41`: Opus **9.6**
(9.56, `ux/reviews/opus-m27.md`) and astra **9.5** (9.51,
`ux/reviews/astra-m27.md`), all gates pass, no blocking fixes. Opus notes the
audit's tall captures stretch `.page-shell`'s `min-height: 100dvh`, so the
"blank space above the phone tab bar" was mostly a capture artefact (fix in
the audit script, not the app). Improvement step 2 (sweep quick wins): the Add
game dialog opens instantly; the page follows the theme's `color-scheme`;
search inputs get `name`, `autoComplete="off"`, `spellCheck={false}`;
dialog, results and menus contain overscroll; radar dots enter from 0.9; the
1024–1279 ledger gives "♥ Wishlisted ▾" room (224/108 px); the 768 strip
leads with the target gap; the navbar mark's viewBox is cropped to the
cartridge.

**PRs #26–#37 (2026-12-08 to 2026-12-13).** These landed the header redesign:
- the Deals HUD radar;
- the Wishlist segmented price cells;
- the Home health bar;
- the Updates 30-day timeline;
- the Library deck that follows the filters;
- the small cartridge mark;
- the page polish pass.

The owner's decisions are in "Owner decisions" above and in the M2.8 brief.

**M2.8 milestone (2026-12-13, `main` at `7b2a415`): below the 9.5 floor.**
- **Audit:** all 15 gates pass, from 124 captures and 96 checks, replaying `cheapshark-429`.
- **Opus 9.4** (9.445, all gates pass, 3 blocking fixes): `ux/reviews/opus-m28.md`.
- **astra 9.0** (9.28, capped by the a11y, layout, states and touch gates; 6 blocking fixes): `ux/reviews/astra-m28.md`. This was its first round on `gpt-6.3-astra`.
- **What both reviewers say:** the redesign is the strongest identity yet (keep it); the regressions are in the new interactive states.

The fixes went to four `gpt-6.2-sol` workers. Specs are in the session scratchpad; branches `codex/m28-{radar,cells,updates,home-deals}`, merged into `feat/m28-fixes`:
- **radar:**
  - pseudo-elements pause off screen and in hidden tabs;
  - no bracket blink after a dismissal;
  - no ripple when the radar is hidden;
  - the dollar leader is reserved among the 30 contacts;
  - Escape dismisses a mouse lock;
  - legend, ring label and ring contrast nits.
- **cells:**
  - the glint pauses;
  - 44 px Save, Cancel and cell hit area on phones;
  - phone copy, "Target cleared", a $0 target reads "Free";
  - the phone price and seller get their own line;
  - "Now · Steam" when the two prices are equal.
- **updates:**
  - keyboard focus stays visible after Escape;
  - the figure is the hover/tap boundary;
  - 44 px previous/next on phones;
  - one 30-day cutoff;
  - the timeline follows the selected game;
  - "Recent activity unavailable" when coverage fails.
- **home-deals:**
  - the health bar's lime marks *completed*, with "% cleared" on its own row;
  - the Steam fallback states the next check once at 640–899 px, without the blank band.

Phones still have no radar: both reviewers advise keeping it off phones (Opus suggests at most a 56–64 px decorative scope beside the heading). That decision is the owner's.

**M2.8 closed (2026-12-14).** Five fix rounds after the M2.8 review.
- **Final scores,** both on the same build, `feat/m28-fixes` at `831758f`, with all gates passing and no blocking fixes:
  - astra **9.6** (9.585, `ux/reviews/astra-m28f.md`);
  - Opus **9.6** (9.61, `ux/reviews/opus-m28f.md`).
- **The path:**

  | Round | Opus | astra |
  |---|---|---|
  | M2.8 | 9.4 | 9.0, capped by a11y/layout/states/touch |
  | b | 9.4 | 9.4 |
  | c | 9.6 | 9.0, capped by states |
  | d | 9.6 | 9.0, capped by states |
  | e | 9.6 | 9.0, capped by states |
  | f | 9.6 | 9.6 |

- **What closed it:**
  - the radar pauses fully off screen, its lock zooms instead of popping, and the dollar leader is kept;
  - price-watch cells fade by opacity, never exceed 40 cells, and are 44 px on touch;
  - the Updates timeline works by keyboard and touch, and keeps readable posts through outages: per game, across navigation and partial responses, with a named, timed refresh notice;
  - the price watch and the game's card share one save sequence (`target-edits.ts`);
  - Home's health bar lights completed games;
  - the Deals fallback states things once.
- **Follow-ups (nits, not blocking), from both final reviews:**
  - a failed *request* for a newly followed game should name it and show "Loading" in the rail while it loads;
  - the try count should survive Back and be kept per game (`dataUpdateCount + errorUpdateCount`, module scope);
  - one vacuous assertion (`m28c-updates.spec.ts:243`);
  - phone coverage of edit sequences C/D;
  - an obsolete numeric draft after the card commits the same value;
  - Library at 1024 px;
  - CLS headroom.


**M2.8 follow-ups (2026-12-14), after the closure at `831758f`.** The nits from both final reviews:
- **A newly followed game:** `readCollection` now tells a loading request from a failed one.
  - While the first request for a new game list loads, there's no gap line and its pill reads "Loading patch notes count".
  - If the request fails, FeedGaps names the game ("Steam news for Hollow Knight couldn’t be loaded.") beside the kept games' notice, and the pill reads "count unavailable".
- **Try counts:** kept per game and per view (collection or single game) in module scope, beside the kept posts.
  - Each completed check is identified by the query's own `dataUpdateCount + errorUpdateCount`, so the count works with a frozen clock and survives Back.
  - The notice shows the highest count among the stale games, never another view's.
- **Notice wording:**
  - "showing … posts" only when kept posts are on screen in the current tab, after the sequel and community filters;
  - a read in the same minute as the attempt drops the second time ("· still showing its posts");
  - times don't break across lines;
  - "Checking…" is at 0.7 opacity (4.5:1+ in light);
  - FeedGaps and the notice share one `gameList` naming rule.
- **Server guard:** the kept store and the counts write nothing on the server.
- **Wishlist:**
  - successful saves record the target they committed (`target-edits.ts`);
  - a price-watch draft that the card has since saved exactly is forgotten, so a later card change can't revive it as Unsaved;
  - the edit-sequence test runs C, D and the new revival case E at 390 px too, and asserts Save and Cancel are both gone.
- **Library at 1024 px:**
  - "Paid $29.99" and "not confirmed" no longer split;
  - narrow cards (a `library-card` container under 300 / 276 px) tighten Launch's padding and the action gap, so Launch, View game and Remove share one row at every width from 680 to 1440.
- **CLS:**
  - **Game page:** the hero reserves the usual store-check result's room (Buy, comparison, Steam page) for games you don't own from 640 px. Deadlock 0.086 → 0.015 and Hades 0.042 → 0.008 at 1024 (dev-server probe); a game no store sells keeps that room below its Steam page button.
  - **Still open:** the empty-collection mastheads. The server renders the sample games because it can't read the browser's saved collection, and the client then swaps in the empty state. That needs a pre-paint guest-state hint (like the theme script), not a nit fix.
- **Tests:**
  - the vacuous assertion at `m28c-updates.spec.ts:243` now waits for the response and expects "(2 tries)";
  - new: a retry right after Back, a read from another day and an Events tab without kept posts, and a newly followed game's load then failure.
  - Each new assertion was checked to fail with its fix disabled.
- **Still open from the reviews** (not in the follow-up list):
  - audit captures of the new states;
  - Home's What changed and the navbar dot don't read the kept store;
  - the Wishlist's optimistic status during signed-in saves, and an error variant for `.save-feedback`;
  - the carried-over Deals, radar and timeline nits.
