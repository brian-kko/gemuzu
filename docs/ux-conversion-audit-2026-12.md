# Gemuzu UI/UX & Conversion Audit (Handoff for Claude)

- **Date:** 2026-12-06
- **Scope:** Full codebase review (`apps/nextjs/src/**`, `packages/ui/src/**`, `packages/auth/src/**`) + live walkthrough on `http://localhost:3100/` from a clean browser state across Desktop (`1440×900`), Mobile (`390×844`), Light/Dark modes, and keyboard navigation.
- **Target Audience (Owner-Confirmed):** Broad PC gamers (not limited to Discord power users).
- **Role:** Senior UI/UX designer & conversion auditor.

---

## Pass 1: Expert UI/UX & Conversion Audit

### Biggest Weaknesses (Lead Findings)

1. **Conversion cliff in first-time onboarding (no library import + Discord-only auth):**
   - For a **broad PC gamer audience**, arriving with 20–500+ games and seeing only one-by-one manual search in `AddGameProvider` (`apps/nextjs/src/components/add-game.tsx`) or manual JSON import on `/library` is a major drop-off point. Steam import is still on the M3 roadmap (`PLAN.md`).
   - Account persistence relies exclusively on **Discord OAuth** (`apps/nextjs/src/components/navbar.tsx:218-237`, `packages/auth/src/index.ts:31-37`). Many broad Steam/PC gamers will not connect a Discord account just to save a backlog or price list—making Discord-only auth a confirmed conversion blocker, not a minor trade-off. On mobile (`<640px`), the button also truncates to `Sign in` (`navbar.tsx:234`), hiding the Discord requirement until the click triggers an OAuth redirect.
2. **Core cross-store value prop breaks down visually during CheapShark rate-limiting/outages:**
   - During the live audit on `http://localhost:3100/`, CheapShark rate-limited requests, forcing Steam-only fallback.
   - On `/deals`, `PriceRadar` disappears (`deals/page.tsx:838-843`), and `placeDeals` (`deal-cards.tsx:159`) puts every `"steam-offer"` into `slot: "steam"`, hiding both the featured billboard card and the 3-column card grid. Meanwhile, `Stores: Steam only` (`deals/page.tsx:975-981`) renders as plain unstyled text next to the interactive `More filters` disclosure button, looking like a broken/missing picker, and the subtitle `9 games from 10 offers` (`deals/page.tsx:1130`) puzzles visitors seeing 9 rows.
   - On `/` and `/wishlist`, copy degrades to `"Steam prices only right now"`, `"Price alerts: 0"`, and `"Price history unavailable · Retry history"`, neutralizing Gemuzu's primary differentiator (`"compares 14 stores, not just Steam"`) on a visitor's first impression.
3. **Boot curtain + sample data delay clarity on arrival:**
   - First-ever visit shows a full-screen `#121411` overlay with a cartridge SVG animation for ~1–1.4s (`apps/nextjs/src/components/boot-intro.tsx:12-68`, `apps/nextjs/src/app/styles.css:2546-2639`), occluding the actual app before any value prop is read.
   - After boot, `/` displays 5 preloaded sample games with invented paid amounts (`$129.97` total spent) and nav badges (`Library 3`, `Wishlist 2`). `GuestBanner` sits below the masthead (`page.tsx:540-570`), and on `<640px` its explanatory copy is hidden (`guest-banner.tsx:69`: `className="max-sm:hidden"`), leaving `"You’re exploring with sample games"` plus three actions (`Clear samples`, `Keep them`, `+ Add your games`) with no explanation of browser-only persistence or why keeping samples drops invented prices/targets (`backlog-provider.tsx:511-523`).

### Detailed Evaluation

#### 1. Visual Hierarchy
- **Header CTA imbalance on mobile (`390px`):** `+ Add` uses solid lime (`--primary`), overpowering `Sign in` in the sticky top bar and competing with page-level actions (`Buy at…`, `Launch in Steam`).
- **Updates filter cloud pushes content below the fold on mobile (`390px`):** With 8 followed games, `updates/page.tsx:119` renders pill buttons instead of a `<select>`, wrapping into 4 rows (`~260px` tall) above the `Patches` / `Events` tabs and pushing updates to the bottom edge of the screen.
- **Spotlight spacing & Game Hub description truncation:** Switching to `Elden Ring` in Home's `Play next` spotlight shows blank vertical space above `UNPLAYED / ELDEN RING` (`styles.css:1257-1301`). On `/game/[appId]`, `.descriptionSlot .hero-description` clamps to 2 lines (`apps/nextjs/src/app/styles/game.module.css:15-18`) with `...` and no expand/`Read more` button.
- **Desktop `<select>` and table wrapping (`1440×900`):** Sort `<select>` controls (`Title A–Z` on `/wishlist`, `Playing first` on `/library`) wrap onto two lines. In `/library` Table view, `Bought from`, `Not set`, and `Steam · not confirmed` wrap awkwardly onto two lines.

#### 2. Navigation & Information Architecture
- **Mutating Wishlist nav badge (`navbar.tsx:170-184`):** When `alerts.length === 0`, the Wishlist nav badge shows total wishlisted games (`4` in muted grey). As soon as `alerts.length > 0`, that *same* badge slot switches to `alerts.length` (`1` in lime `.nav-alert`). Adding a game currently on sale causes the badge to jump from `4` to `1`, making users think 3 wishlist items vanished.
- **Contradictory badge counts on `/updates` (`updates/page.tsx:59-72, 165-207`, `backlog-feed.tsx:295-302`):** Tab badges (`Patches 1`, `Events 3`) and per-game chip badges count only posts from the last 30 days (`countSince`), while the panel immediately beneath renders `Last 6 months` (8+ posts) plus `Show 15 older posts`. On `<1200px`, the floating corner `1` badge on `Helldivers 2` (`updates.css:166-178`) reads like an unread notification badge rather than a 30-day count.
- **Hidden Table view on `<640px`:** `.view-toggle` is set to `display: none` on phones (`styles.css:2029-2031`), preventing table comparison even inside `.table-scroll`.

#### 3. Friction & Cognitive Load
- **Inconsistent target-price save pattern:** `/wishlist` provides `Edit target` → input + `Done` button + `"Target saved."` pill. By contrast, `TargetPrompt` inside the `Add a game` modal and `/deals` `Track` popover (`game-ui.tsx:236-267`, `PriceField` at `game-ui.tsx:680-755`) only saves on `blur` or `Enter`, with no `Save` or `Done` button—creating hesitation before clicking `✕` or navigating away.
- **Hidden tracking behind `Track` popover on `/deals`:** `DealActions` (`deal-cards.tsx:706-754`) tucks `+ Wishlist` / `I own this` inside an inline disclosure (`Track ▾` or bookmark icon on `<1024px`) that lacks `Escape` and outside-click dismissal, allowing opened popovers to remain stranded over neighboring rows.
- **Inconsistent backlog terminology:** Home reads `"Paid, never played"` linking to `/library?status=backlog`, while the Library filter tab and status picker call that state `"Unplayed"`.

#### 4. Microcopy & CTAs
- **Steam-only fallback copy quirks:** On `/deals` in Steam-only fallback, `"9 games from 10 offers"` (`deals/page.tsx:1130`) mismatches the 9 visible Steam rows. `Stores: Steam only` reads like orphaned text next to `More filters`.
- **Auth CTA truncation:** `"Sign in"` on `<640px` omits `"with Discord"`.

#### 5. WCAG 2.2 Accessibility Risks
- **SC 2.5.8 Target Size (Minimum — 24×24 CSS px) & Touch Targets:**
  - `PriceRadar` dot hit targets use `<circle className="price-radar-hit" r="9" />` (`18×18px`) on fine pointers (`price-radar.tsx:212`), and dots in a sector can sit closer than `24px`.
  - `PriceChart` step hit targets use `r="7"` + `stroke-width: 8px` (`22×22px`) on fine pointers (`price-chart.tsx:758`, `radar-chart.css:59`).
  - `styles.css:2265-2364` gates `44px` minimum target sizing behind `@media (pointer: coarse)`. Narrow desktop/hybrid viewports (`pointer: fine` at `390px`) leave `ThemeToggle` (`button.tsx:28`: `size-9` = `36×36px`), filter pills (`36px`), card status buttons (`36px`), `.target-edit` (`28px`), `.price-chart-game-select` (`28px`), `.price-chart-periods button` (`26px` height), and `.text-link` (`24px` height, narrow width on `"Show"`/`"Retry"`) below `44px` (and chart hits below `24px`).
  - Under `@media (pointer: coarse)`, `p .text-link, li p a { padding-block: 13px; }` (`styles.css:2294-2297`) lacks the matching `margin-block: -13px` present on line 2329, shifting inline line spacing.
- **SC 1.4.3 Contrast (Minimum — 4.5:1):**
  - In Light mode (`styles.css:32-34`), `--subtle` (`#68715f`) on `--muted` (`#eaece3`) measures **4.28:1** (fails 4.5:1 AA). This affects `.ledger-label` (`12px` uppercase inside `.deal-ledger` on `bg-muted/60`, `styles.css:1877-1883`) and any `--subtle` labels on muted surfaces.
- **SC 1.4.1 Use of Color & Icon Occlusion:**
  - Wishlist nav badge switches between total count (`--muted`) and alert count (`--signal`) using color alone visually (`navbar.tsx:170-184`).
  - Mobile bottom tab bar `.nav-count` badges (`styles.css:2012-2018`) visually overlap the `18×18px` Library and Wishlist icons.
  - Bottom `.nav-links` (`bg-background/97`) allows scrolled feed text to faintly bleed through behind the tab bar.
- **SC 2.1.1 Keyboard & ARIA:**
  - Pressing `/` opens the `Add a game` modal **and types `/` into the `Search games` input** on the live site despite `event.preventDefault()` at `add-game.tsx:207` (likely `dialog.showModal()` + `autoFocus` synchronously transferring focus before text insertion).
  - `DealActions` `Track` disclosure (`deal-cards.tsx:706-754`) has no `Escape` or outside-click close.
  - `PatchReader` tablist (`patch-reader.tsx:566-585`) lacks `ArrowLeft`/`ArrowRight`/`Home`/`End` navigation and roving `tabIndex` (unlike `NewsTabs` in `backlog-feed.tsx:311-331`).
  - `PriceChart` (`price-chart.tsx:751`) puts `tabIndex={0}` on every step point rather than a single roving tab stop (unlike `PriceRadar`).

---

## Pass 2: First-Time User Walkthrough (Friction & Drop-Off Log)

1. **Initial landing (`/`):**
   - Full-screen dark cartridge boot curtain delays first content paint by ~1–2s.
   - Nav immediately shows `Library 3` / `Wishlist 2` and `At a glance` shows `$129.97` spent before the user reads `GuestBanner`.
   - Under CheapShark rate-limiting, Home shows `"Steam prices only right now"` and `Price alerts: 0`.
   - In `Play next`, clicking `Elden Ring` reveals dead vertical space above the title; 8 `<img>` elements on Home had `src=""` (`0×0`), and the 5th fanned deck link (`Baldur's Gate 3`) was hidden (`visible: false`).
2. **`Add a game` modal (`+ Add game` or `/`):**
   - Pressing `/` injects `/` into the `Search games` input.
   - Searching `Hades II` and clicking `Wishlist` immediately updates the collection, but `TargetPrompt` offers only a `Not set` input with no explicit `Save` or `Done` button—creating doubt before dismissing with `✕`.
   - Realizing there is no Steam profile/library import is the biggest drop-off moment for users with >10 games.
3. **Deals (`/deals`):**
   - In Steam-only fallback, cards and `PriceRadar` vanish, `Stores: Steam only` looks like dead text next to `More filters`, and `9 games from 10 offers` mismatches 9 rows.
   - Bookmark/track controls sit behind a secondary `Track` popover that doesn't close on `Escape`.
4. **Wishlist (`/wishlist`):**
   - Wishlist nav badge flips from `4` (grey) to `1` (lime) when an alert exists, looking like items disappeared.
   - `Title A–Z` select wraps onto two lines on desktop.
   - Clicking `I own this` and the one-click `"I paid $14.99 at Steam: use this"` helper works cleanly.
5. **Library (`/library`):**
   - `Playing first` select and Table cells (`Not set`, `Steam · not confirmed`) wrap onto two lines on desktop.
   - On mobile (`390px`), `Completed 1` is clipped at the right edge of `.chip-scroller`, and `Table` view is unavailable.
   - Single-provider `Sign in with Discord` (labeled `Sign in` on mobile) is a drop-off gate for non-Discord users.
6. **Updates (`/updates`), Patch Reader (`/patch/...`), & Game Hub (`/game/[appId]`):**
   - `/updates`: `Patches 1` and pill badge `1` count only the last 30 days even though 8+ `Last 6 months` patches appear right below. On mobile (`390px`), 4 rows of game chips bury the tabs/feed.
   - `/patch/...`: `Quick read` switches cleanly, though `Publisher introduction` only lives under `Full patch notes` and tablist lacks arrow-key navigation.
   - `/game/1091500`: Hero description cuts off with `...` and cannot be expanded.

---

## Top 5 Critical Issues Ranked by Impact

| Rank | Severity (1–4) | Issue | Files & Lines | Concrete Fix for Claude |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **4 (Critical)** | **Onboarding conversion cliff: no Steam import, Discord-only auth, hidden mobile sample explanation** | `apps/nextjs/src/components/add-game.tsx`, `guest-banner.tsx:60-81`, `navbar.tsx:218-237`, `packages/auth/src/index.ts:31-37` | Pull M3 Steam public-profile (`SteamID` / vanity URL) library & wishlist import forward into `AddGameProvider` / `GuestBanner`; add a second auth provider (Google or email magic link) and show `"Sign in (Discord)"` on mobile; keep concise browser-persistence copy visible on mobile in `GuestBanner`. |
| **2** | **3 (Major)** | **Mutating Wishlist nav badge (`4` → `1`) breaks user mental model & WCAG 1.4.1** | `apps/nextjs/src/components/navbar.tsx:170-184` | Keep the Wishlist badge showing total wishlisted count at all times, and render a separate lime dot/alert indicator beside it (matching `Updates`' `.nav-dot` pattern) or `4 · 1!` with explicit `sr-only` + visual cue. |
| **3** | **3 (Major)** | **Missing Save/Done confirmation in `TargetPrompt`, `/` character leak in modal, & stranded `Track` popovers** | `apps/nextjs/src/components/game-ui.tsx:236-267`, `add-game.tsx:199-214`, `deal-cards.tsx:706-754` | Add an explicit `Done` / `Save target` button in `TargetPrompt` and flush pending `PriceField` changes on close; defer input focus (`requestAnimationFrame`) when opening via `/` so `/` is never typed into the input; wire `Escape` + outside-click closing (like `usePickerMenus`) to `DealActions`'s `Track` popover. |
| **4** | **3 (Major)** | **WCAG 2.2 Target Size (2.5.8), Light-mode Contrast (1.4.3), & Keyboard/ARIA defects** | `apps/nextjs/src/app/styles.css:34,2265-2364`, `price-radar.tsx:212`, `price-chart.tsx:751-758`, `radar-chart.css:59`, `patch-reader.tsx:566-585` | Darken light-mode `--subtle` from `#68715f` to `<= #5b6453` (`>= 4.5:1` on `--muted` `#eaece3`); increase `.price-radar-hit` (`r="12"`) and `.price-chart-step` hit circles (`>= 24px`); apply `44px` mobile targets under `@media (max-width: 639px)` in addition to `(pointer: coarse)` and add `margin-block: -13px` to `p .text-link`; add arrow-key roving `tabIndex` to `PatchReader` tablist and `PriceChart` steps. |
| **5** | **2 (Moderate–Major)** | **Degraded `/deals` fallback UI, misleading `/updates` 30-day counts, & responsive clipping/wrapping** | `apps/nextjs/src/app/deals/page.tsx:975-981,1130`, `deal-cards.tsx:159`, `updates/page.tsx:59-72,119-212`, `styles.css:2012-2018` | In Steam-only `/deals` fallback, style `Stores: Steam only` as a disabled pill/badge, keep featured/grid cards (or explain list mode), and match offer count copy to visible rows; clarify `/updates` 30-day badges (`1 in 30d` or total count) and switch to `<select>` at `games.length > 4` on `<640px`; fix `.nav-count` mobile offset (`top: 2px; left: calc(50% + 14px)`), make bottom `.nav-links` opaque (`bg-background`), and add `whitespace-nowrap` / wider min-widths to sort `<select>`s and Library Table cells. |

---

## Quick Wins vs. Bigger Redesigns

### Quick Wins
- **Contrast fix:** Darken `--subtle` in `:root, :root.light` (`styles.css:34`) to `#5b6453` (`>= 4.5:1` on `#eaece3`).
- **`/` shortcut fix:** Defer input focus in `AddGameProvider` (`add-game.tsx:206-211`) via `requestAnimationFrame` so `/` doesn't type into the search input.
- **`Track` popover dismissal:** Add `Escape` and `pointerdown` outside-click close in `DealActions` (`deal-cards.tsx:706-754`).
- **Desktop `<select>` & Table wrapping:** Add `min-w-fit` / `whitespace-nowrap` to `.collection-search select`, `.ledger-table td button.cell-edit`, and `.ledger-table th`.
- **Mobile nav badge & bleed-through:** Offset `.nav-count` clear of the icon stroke and set `.nav-links` background to solid `var(--background)` on `<640px` (`styles.css:1997-2018`).
- **Game Hub description expand + PatchReader tabs:** Add `"Read more"` toggle on `.hero-description` (`game-hub.tsx:489-492`), and add `ArrowLeft`/`ArrowRight`/`Home`/`End` + roving `tabIndex` to `PatchReader` tabs (`patch-reader.tsx:566-585`).
- **SVG chart hit sizes + mobile targets:** Bump `.price-radar-hit` (`r="12"`) and `.price-chart-step` hit area (`>= 24px`), and trigger `44px` touch rules on `@media (max-width: 639px)` as well as `(pointer: coarse)`.
- **Boot curtain:** Consider skipping or removing the ~1s `BootIntro` overlay on initial arrival (`boot-intro.tsx:12`) so first-time visitors hit content immediately.

### Bigger Redesigns
- **Steam Library/Wishlist Import + Multi-Provider Auth (M3):** Ship public-profile SteamID/vanity import for guests + Steam OpenID/Google auth alongside Discord.
- **Server-Side Deal Cache / SWR for CheapShark:** Prevent CheapShark rate-limits from stripping `PriceRadar` and deal cards on `/deals` for first-time visitors.
- **Unified Track & Target UX:** Consolidate `TargetPrompt` (`Add a game`), `TrackActions` (`/deals`), and `WatchCard` (`/wishlist`) around one consistent explicit-confirmation pattern.
- **Mobile `/updates` & `/library` IA:** Use a compact game dropdown above 4 games on `<640px` in `/updates`, and consider an optional compact list/table mode on mobile `/library`.

---

## Things Not Verified (Scope & Info Needed)

1. **Healthy multi-store `/deals` & multi-day `PriceChart` states live:** CheapShark was rate-limiting `http://localhost:3100/` during the live walkthrough, so `PriceRadar` dot interactions, `/deals` featured/grid cards, and populated multi-day `PriceChart` curves were inspected in code only.
2. **Authenticated session & `GuestTransfer` flow:** Discord OAuth was not completed live; `GuestTransfer` (`backlog-provider.tsx:598-668`) and server DB persistence were reviewed in code only.
3. **Real touch hardware (`pointer: coarse`) & PWA install prompt:** Mobile (`390×844`) was audited in desktop Chromium (`pointer: fine`), so real iOS/Android touch rules (`styles.css:2265-2364`) and `beforeinstallprompt` / iOS install hints (`pwa.tsx`) were not tested on device.
4. **Screen-reader output:** Live testing with NVDA/VoiceOver is still needed for SVG `aria-description` (`PriceRadar`, `PriceChart`) and `aria-live` status transitions.
5. **Home DOM image/deck anomaly:** Live inspection on `/` found 8 `<img>` elements with `src=""` (`0×0`) and the 5th fanned deck link (`Baldur's Gate 3`) hidden (`visible: false`); inspect rendered `CoverDeck` / `GameArt` DOM on `/` to isolate whether `MastheadHero` or image fallback rejection triggers this.
6. **Product decision still needed from owner:**
   - Primary conversion KPI (first guest game added vs. outbound store `Buy` click vs. account sign-in vs. PWA install).
   - *(Resolved)* **Target audience:** Broad PC gamers — confirming that Discord-only auth and missing Steam library import are high-priority blockers rather than acceptable niche constraints.
