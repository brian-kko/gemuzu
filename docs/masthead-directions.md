# Gemuzu Masthead Directions (Design Brief & Handoff)

- **Date:** 2026-12-06
- **Context:** Audited live on `http://localhost:3100` across `1440×900`, `1024×900`, `840×900`, and `390×844` on `/`, `/deals`, `/library`, `/wishlist`, `/updates`, and `/game/1091500`, aligned with [`PLAN.md`](file:///wsl$/Ubuntu/home/brian/projects/backlog/PLAN.md) §0 ("Why Gemuzu instead of just Steam?").
- **Mockups:** [`apps/nextjs/ux/handoff/gemini/mastheads/`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/mastheads/) (no app code modified).

---

## Executive Summary: One System, Not One Repeated Widget

Right now, Gemuzu uses the same fanned playing-card deck (`CoverDeck`) on **three** pages (`/`, `/library`, `/updates`), an opaque polar scatter plot (`PriceRadar`) on `/deals` that vanishes below `900 px` and during CheapShark outages, and a stepped time-series line chart (`PriceChart`) on `/wishlist` that expands phones to a `399 px` masthead and stalls in empty/`Loading price history…` states when observations are sparse.

The fix is **differentiation by player job**, unified by a **video-game HUD & cartridge design language** (no playing cards outside `/library`):

| Page | Verdict | Masthead Concept | 1440 px Footprint |
| :--- | :--- | :--- | :---: |
| **`/` Home** | **Replace** `CoverDeck` | **Collection HUD** (Backlog balance XP bar + Price watch / Patch pulse tiles) | `~212 px` |
| **`/deals` Deals** | **Replace** `PriceRadar` | **Store Scoreboard Strip** (top 4 Steam-beating stores as clickable bars + biggest saving) | `~220 px` |
| **`/library` Library** | **Keep** `CoverDeck` | **Exclusive Fanned Deck** (owned games tucked behind toolbar) | `~216 px` |
| **`/wishlist` Wishlist** | **Replace** `PriceChart` | **Buy-Signal Target Gauge** (Alt A: `$0 → Target → Now vs Steam` rail) *or* **Readiness Trio** (Alt B) | `~228 px` |
| **`/updates` Updates** | **Remove** right widget | **Clean Editorial Header** (title + 30d count + right-aligned `Mark all as read`) | `~164 px` |
| **`/game/[appId]` Game** | **Keep** `.game-hero` | **Full-Bleed Key-Art Hero** (+ explicit `Read more` on clamped description) | `~360–440 px` |

---

## 1. Per-Page Directions

### Home (`/`) — **Replace** `CoverDeck` with **Collection HUD**

- **Verdict & Reason:** **Replace** the fanned card deck. Repeating Library's card hand on Home duplicates visual noise right above `Play next`'s full-bleed spotlight hero and currently takes `243 px` (`1440 px`) / `235 px` (`1024 px`) before `GuestBanner` even starts.
- **Concept:** A compact **Collection HUD** panel (`540 × 156 px` on desktop) built like a clean console status strip:
  1. **Backlog balance bar (XP/HP meter):** Segmented bar proportional to real owned statuses (`Playing` in `#c8ed78` lime, `Unplayed` in `#b6bcad`, `Completed` in `#596150`), paired with explicit text counts (`1 playing · 1 unplayed · 1 finished`).
  2. **Price watch tile:** Real live readiness (`"1 ready to buy"`, `"Checking…"` with reserved space, or `"Steam only · stores paused"`).
  3. **Patch digest tile:** Real 30-day feed count (`"1 patch · 3 events"`, or `"Loading…"` / `"News unavailable"`).
  - *Why it helps:* Answers Gemuzu's core Home questions at a glance—how balanced your backlog is, whether anything is worth buying today, and whether your games patched—while reserving `CoverDeck` exclusively for Library.
- **States (fixed `156 px` HUD height at 1024–1440 px):**
  - *Loading:* Keep the card frame mounted; bar shows neutral muted track (`#252a22`) and tiles show `"Checking…"` with `aria-busy="true"`. Zero vertical shift when data arrives.
  - *Empty (0 games):* Segmented bar shows `0 owned` empty track + `"Add your first game"` link; Price watch reads `"Wishlist a game to watch prices"`. Same box height.
  - *1 game:* Bar renders 100% in that game's status color (`1 playing · 0 unplayed · 0 finished`).
  - *Outage / Offline:* Backlog bar still renders from local/account state; Price watch tile cleanly reads `"Steam only · stores paused"` or `"Offline · saved list shown"` without changing height.
- **840 px & 390 px Adaptation:**
  - *840 px:* Stack the HUD panel as a compact horizontal 3-column strip (`100%` width, `~92 px` tall) directly under the description so the top wrapped nav + masthead don't squeeze the text column.
  - *390 px:* Collapse to a dense **2-row mini HUD strip** (`Backlog bar` full width on top, `Price watch` + `Patch pulse` side-by-side below) or hide the visual completely if `GuestBanner` is visible so `Price watch` stays above the fold.
- **Accessibility:** Every bar segment is backed by plain text (`"1 playing · 1 unplayed · 1 finished"`), never color alone; status tiles include clear dot + text labels and `role="status"` when updating.
- **Visual (1440 px):** [`home-masthead-1440.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/mastheads/home-masthead-1440.svg)
  *(Phone note: stacks under the `188 px` title block as a compact `88 px` 2-row strip with `44 px` tap-height tiles, or collapses to the 1-line counts when `GuestBanner` is active.)*

---

### Deals (`/deals`) — **Replace** `PriceRadar` with **Store Scoreboard Strip**

- **Verdict & Reason:** **Replace** `PriceRadar`. Today `PriceRadar` takes `518 px` width on desktop, relies on hover-only tooltips and `9 px` dots to explain itself, disappears completely at `840 px` (`<900 px`) and `390 px`, and disappears during CheapShark rate-limiting (observed live on `http://localhost:3100`).
- **Concept:** A **Store Scoreboard Strip** (`540 × 170 px` at 1440/1024 px):
  - Displays the **top 4 stores currently beating Steam** in the loaded batch as proportional horizontal bars (e.g., `Fanatical — 6 deals`, `Green Man Gaming — 5 deals`, `GOG — 4 deals`, `Humble — 3 deals`).
  - **Every bar is a clickable filter button** (`?stores=<id>`) with `aria-pressed`, turning the masthead into an instant store jump-bar.
  - Footer row pins the **single biggest verified saving vs. Steam** (`"BIGGEST SAVING −$18.50 · Cyberpunk 2077 ($11.49 vs $29.99 Steam)"`) with an explicit freshness stamp (`LIVE · 1 MIN AGO`).
- **States (fixed `170 px` right panel on desktop / `88 px` strip on narrow widths):**
  - *Loading:* 4 skeleton bar tracks (`#252a22`) at exact row height (`24 px` each) + `"Comparing across 15 stores…"` footer.
  - *Empty (0 matching deals):* Panel keeps its frame and reads `"No deals match these filters · Reset filters"`.
  - *Outage (Steam-only fallback, as observed live):* Swap the 4 scorebars cleanly inside the *same* `170 px` box for `"Other stores paused · Showing Steam specials"` + top 3 real Steam discount cuts (e.g. `−56%`, `−50%`) + `"Next check / Try again"`—explicitly never claiming cross-store savings.
  - *Saved catalog fallback / Offline:* Header badge switches to `SAVED OFFERS · OCT 29` or `OFFLINE` in `--warn` amber; store bars hide and the box states `"Deals require a live connection · Open Wishlist / Library"`.
- **840 px & 390 px Adaptation:**
  - *840 px:* Unlike `PriceRadar` (which vanishes at 840 px), the Store Scoreboard converts into a compact **4-pill horizontal scoreboard row** (`Fanatical 6`, `GMG 5`, `GOG 4`, `Humble 3`) across the bottom of the header (`min-height: 44 px` targets).
  - *390 px:* Renders as a single horizontal scrollable chip strip (`Store scoreboard`) of `44 px`-tall store chips showing `(count)`—preserving quick filtering without pushing the `DealSearch` form down.
- **Accessibility:** Store names and deal counts are rendered as visible `<button>` labels (no SVG hover-only dot hunting, fixing the `18×18 px` WCAG 2.5.8 target issue of `PriceRadar`); color (`#c8ed78` vs `#b6bcad`) pairs with numeric deal counts.
- **Visual (1440 px):** [`deals-masthead-1440.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/mastheads/deals-masthead-1440.svg)
  *(Phone note: collapses to a 1-row horizontally scrollable strip of `44 px` store-count filter pills right above the search bar.)*

---

### Library (`/library`) — **Keep** `CoverDeck` (Exclusive to Library)

- **Verdict & Reason:** **Keep** the fanned card deck (`CoverDeck`, tucked behind `.collection-toolbar`), and remove `CoverDeck` from Home and Updates so Library owns it exclusively. Live inspection confirmed the `216 px` tucked stack at `1440` and `1024 px`, compact 4-card stack at `840 px`, and clean `124 px` text-only header at `390 px`.
- **Concept:** Your owned games displayed as a tactile hand of up to 7 portrait covers (`Playing` in front with lime outline/badge, then `Unplayed`, then `Completed`), giving Library a distinct collector identity while tucking cleanly behind the status filter bar on desktop.
- **States (fixed `216 px` height at `>=1024 px`, `182 px` at `768–1023 px`):**
  - *Loading:* Keep `.cover-mosaic` `216 px` reserved box with subtle ghosted card outlines so the toolbar never jumps once `localStorage`/DB resolves.
  - *Empty (0 owned games):* Render 1 dashed cartridge/cover slot (`"First game slot"`) in the right column at desktop/tablet so the heading & toolbar stay at identical `y` coordinates instead of shifting left/up.
  - *1 owned game:* Center 1 upright cover card (`0 deg` tilt, no fan spread) with its ambient hero glow.
  - *Outage / Offline:* Library works 100% locally; missing remote art falls back cleanly to `.artwork-placeholder` title plates inside the card frames.
- **840 px & 390 px Adaptation:**
  - *840 px:* Existing 4-card compact deck (`110×165 px`) sits cleanly above `.collection-toolbar` without tucking (`182 px` height, verified live).
  - *390 px:* Hide `CoverDeck` (`display: none`) so phones open directly onto status pills and game cards (`124 px` masthead).
- **Accessibility:** Keep `data-focus-proxy=".deck-card"` keyboard rings, add `aria-label` describing status (`"Cyberpunk 2077 — Playing"`), and respect `prefers-reduced-motion` (disable lift/fan transitions, already supported in `mastheads.css`).
- **Visual (1440 px):** [`library-masthead-1440.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/mastheads/library-masthead-1440.svg)
  *(Phone note: deck hidden at `390 px`; masthead is title + `1 of 5 finished` + 1-line description at `124 px` total.)*

---

### Wishlist (`/wishlist`) — **Replace** `PriceChart` with **Buy-Signal Target Gauge** *(+ Alt B)*

- **Verdict & Reason:** **Replace** `PriceChart`. Live testing on `http://localhost:3100/wishlist` confirmed the chart's core problems: it stayed stuck on `"Loading price history…"` (`aria-busy="true"`) after >8s despite HTTP 200, and on `390 px` phones it stacked below the description to bloat the masthead to **`399 px` tall**, pushing the actual wishlist cards down to `y=591`.
- **Concept (Primary Recommendation — Alternative A: Buy-Signal Target Gauge):**
  - Replaces the sparse time-series plot with a **price-space threshold gauge** (`$0` to `Steam baseline`) for the focused game (defaulting to the closest-to-target or alerted game, switchable via the existing dropdown):
    - **Shaded lime buy zone** (`$0 → Your Target`) with dashed vertical flag (`TARGET $10.00`).
    - **Now marker** (`NOW $14.99` at `Fanatical`, vs `STEAM $29.99` at right edge).
    - **Recorded low diamond** (`◇ Low $12.49 · Jun 2026` — shown *only* when CheapShark/history has a verified record, otherwise explicitly labeled `"No recorded low yet"`).
    - **Top-right verdict badge:** `BUY NOW · $2.00 UNDER` (lime) or `WAIT · $4.99 ABOVE` (amber) or `SET TARGET` (muted).
  - *Why it helps:* Even with **1 single live price check and 0 days of history**, the gauge is 100% meaningful, requires zero waiting for `getPriceHistory`, and answers *"is now a good time to buy?"* immediately.
- **States (fixed `176 px` panel on `768–1440 px`):**
  - *Loading:* Show game picker + track skeleton + `"Checking 15 stores…"` verdict pill (`aria-busy="true"`).
  - *Empty (0 wishlist games):* Keep clean title + `"Set targets across 15 stores"` (`124 px`, flowing straight into `empty-wishlist.svg`).
  - *1 game / no target set:* Gauge still plots `Now` vs `Steam` (`$0 → Steam`) without the target zone, and the verdict pill prompts `"No target · Set target"` (`Set` opens inline or scrolls to card).
  - *Outage (Steam-only) / Offline:* In Steam-only mode, badge clearly reads `"ABOVE TARGET ON STEAM · STORES PAUSED"` (never claims "not met anywhere"). Offline hides the live gauge cleanly inside a reserved `"Offline · your targets are saved"` card of identical height.
- **840 px & 390 px Adaptation:**
  - *840 px:* Panel narrows cleanly beside the title (`~300 px` wide) without wrapping the eyebrow or crowding the `44 px` game `<select>`.
  - *390 px:* **Do NOT render a tall `211 px` SVG on phones.** Collapse to a **1-line compact Verdict Banner** (`~68 px` tall: `[Hades II ▾]  $14.99 vs $10.00 target · WAIT`), keeping total mobile masthead under `200 px` (saving `200+ px` above the fold!).
- **Accessibility:** Plain-text verdict + legend (`Target`, `Now`, `Steam`, `Low`) carry all numbers visually and via `aria-label`; no tiny `tabIndex={0}` dots across 30 days.
- **Visuals (1440 px):**
  - Primary (Alt A): [`wishlist-masthead-1440.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/mastheads/wishlist-masthead-1440.svg)
  - Alternative B: [`wishlist-alt-b-readiness-1440.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/mastheads/wishlist-alt-b-readiness-1440.svg)
  *(Phone note: collapses to the compact `[Game ▾] · Verdict + Best vs Target` pill bar (`~68 px`), cutting phone masthead height from `399 px` down to `~195 px`.)*

---

### Updates (`/updates`) — **Remove** Masthead Visual (Clean Editorial Header)

- **Verdict & Reason:** **Remove** the right-hand `CoverDeck` and simplify to a **title + live status + `Mark all as read` action**. Players open `/updates` to triage patch notes and events, and today the right-side `CoverDeck` repeats Library while 4 rows of mobile filter pills push posts off the `390 px` screen.
- **Concept:** Clean editorial masthead (`~164 px` at 1440 px, `~116 px` at 390 px):
  - Eyebrow stat: **`1` patch · `3` events in the last 30 days** (clarifying the exact 30-day window so it matches tab counters!).
  - Display `UPDATES` + 1-line description (`Official patch notes and events from the games you own and watch. Store promotions are left out.`).
  - Baseline-aligned right utility: `Following 8 games · Mark all as read` (moving `Mark all as read` up into the masthead so it is always reachable without hunting near the tab bar).
- **States (fixed `~164 px` desktop / `~116 px` mobile):**
  - *Loading:* Eyebrow reserves `1lh` (`"Checking Steam & Riot news…"`).
  - *Empty (0 followed games):* Eyebrow stays blank (`\u00a0`), flowing directly into `empty-updates.svg`.
  - *Outage / Offline:* Eyebrow reports `"News unavailable — saved read markers kept"` or `"Offline · cached feed unavailable"` with `Try again`.
- **840 px & 390 px Adaptation:**
  - *840 px:* Clean single-column header (`~136 px`), removing the 4-card deck void and tightening vertical rhythm above the filter rail.
  - *390 px:* Title + 30d count + description (`~116 px`), with `Mark all as read` sitting cleanly on the right of the tab bar or under the eyebrow (`min-height: 44 px`). *(Pair with switching the game filter pills to a `<select>` when `games.length > 4` on phones so posts appear immediately above the fold.)*
- **Visual (1440 px):** [`updates-masthead-1440.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/mastheads/updates-masthead-1440.svg)
  *(Phone note: no right-hand graphic; stacks cleanly in `~116 px`, pulling tabs and first patch card above the fold.)*

---

### Game Page (`/game/[appId]`, e.g., `/game/1091500`) — **Keep** Hero (with Description Polish)

- **Verdict & Reason:** **Keep** `.game-hero`. On a single-game hub, Steam's wide key-art poster, transparent game logo, and immediate primary action (`Launch in Steam` or `Buy for $X at <store>`) earn the `440 px` (`1440`/`1024 px`) / `361 px` (`390 px`) hero stage.
- **Targeted Refinements:**
  1. **Expandable description:** Keep the 2-line clamp by default for vertical stability, but render an explicit `Read more` / `Show less` button when truncated (and expose a compact `"Show description"` toggle on `390 px` owned games instead of hiding it silently with `max-sm:hidden`).
  2. **Consistent button stacking at `840 px`:** Live inspection showed `.hero-actions` stacking vertically (`341×93`) beside the description at `840 px`; giving both buttons `w-full` or equal flex basis prevents ragged edges.
  3. **Optional tactile launch / depth accent:** Subtle CSS transform parallax on desktop hero art or a crisp cartridge slide-in feedback on launcher trigger, automatically disabled under `prefers-reduced-motion` or constrained mobile hardware.
- **States (fixed `440 px` desktop / `361 px` phone):**
  - *Loading:* `hero-title` reserves `160 px` (`128 px` phone) and `.descriptionSlot` reserves `2lh`—zero shift when metadata/logo resolves.
  - *Logo missing / square emblem:* `HeroTitle` falls back cleanly to bold `Barlow Condensed` `.hero-name` inside the same `160 px` box.
  - *Outage / Offline:* Live `Buy` button drops cleanly while preserving `Steam store page ↗` (for unowned) or `Launch in Steam` (for owned) without collapsing hero height.
- **Visual (1440 px):** [`game-masthead-1440.svg`](file:///wsl$/Ubuntu/home/brian/projects/backlog/apps/nextjs/ux/handoff/gemini/mastheads/game-masthead-1440.svg)
  *(Phone note: `361 px` full-bleed hero with side-by-side primary/secondary `44 px` action buttons and an optional `"About this game"` disclosure link.)*

---

## 2. Cross-Site System & Deep Dives

### Shared Motif System & Guest First Arrival
- **How they relate without repeating:**
  - **Cards** belong strictly to **Library** (your personal shelf/hand).
  - **Game HUD meters & scorebars** power **Home** (Backlog XP bar + 2 status channels), **Deals** (clickable Store Scorebars), and **Wishlist** (Buy-Signal Target Gauge).
  - **Typography-first editorial header** leads **Updates** (reading surface).
  - **Poster Key Art** leads **Game Hub** (destination surface).
- **What a guest sees on first arrival (0, 1, or a handful of sample games):**
  - *Pristine guest (sample collection):* Every masthead works immediately with real sample data and explicitly labels `GUEST SAMPLES · LOCAL` in Home's HUD (matching `Sample` tags on cards), never pretending sample purchases are real user spend.
  - *1 game:* Home's XP bar shows 100% in one state, Deals still compares live market offers, Library centers 1 upright card, Wishlist focuses the gauge on that 1 game.
  - *0 games (after clearing samples):* Home, Library, Wishlist, and Updates keep identical masthead footprints using ghosted empty slots / `"Add a game"` prompts—zero layout jump, and Deals remains 100% live immediately.

### Theme Polarity (Dark & Light), Motion & Honesty System
- **Dark (`#121411`) & Light (`#f4f3ed`) theme tokens:** Every SVG mockup uses dark-mode surfaces (`#121411` canvas, `#1a1d18` panel, `#2c3227` border, `#c8ed78` lime accent) and maps cleanly to light mode without losing contrast: swap panel grounds to `#f8f7f2` / border `#d7dbd0`, replace lime text/bars/target markers (`#c8ed78` — unsafe white-ish contrast on `#f4f3ed`) with deep olive `#3c5e16` for crisp AA contrast (`#596150` for muted copy), and use soft lime fill (`#e4f2be`) only as badge backgrounds paired with dark ink (`#263c0d`). Always implement SVGs/HUDs with CSS custom properties (`var(--accent)`, `var(--surface)`, `var(--muted)`) rather than hardcoded dark hex colors.
- **Smooth motion & graceful degradation:** Keep all continuous animations on compositor-only properties (`transform`, `opacity`) inside fixed-dimension frames so cards, scorebars, and gauge needles settle smoothly at 60 fps on laptops and phones with zero CLS. Optional rich effects (subtle hero parallax on `/game/[appId]` or WebGL/canvas glow behind `CoverDeck`) must lazy-enhance over static SSR HTML/CSS and turn cleanly into static states under `@media (prefers-reduced-motion: reduce)` or low-power/narrow mobile viewports.
- **Strict data honesty:** Every dollar figure, store bar, or recorded low uses its live label (`LIVE · 1 MIN AGO`), cached/fallback timestamp (`SAVED OFFERS · <date>` or `Other stores paused · Steam specials`), or explicit absence (`No recorded low yet`)—never inventing historical lows or claiming cross-store savings during Steam-only fallback.

---

### Wishlist Deep Dive: 2 Honest Alternatives to the Current Price Chart

Both alternatives answer **"is now a good time to buy?"** using **live cross-store data + Steam baseline + user target**, requiring **0 days of prior price history** (and gracefully incorporating CheapShark/recorded lows when present):

1. **Alternative A — Buy-Signal Target Gauge *(Recommended Primary)*** (`wishlist-masthead-1440.svg`)
   - **How it works:** Plots **price** (`$0 → Steam baseline`) rather than **time**. Shows a shaded lime buy zone (`$0 → Your Target`), a dashed target pin, today's cheapest live price (`Now $14.99 at Fanatical`), and any verified historical/recorded low (`◇ Low $12.49`) with its source/date.
   - **Strengths:** Completely solves the 1–3 observation problem—even on day 1 with 1 live read, the horizontal position of `Now` relative to `Target` and `Steam` immediately answers whether to buy or wait. Reuses the mental model of `PriceTrack` already inside each Wishlist card (`price-ui.tsx`).
   - **Trade-off:** Focuses on one selected game at a time (mitigated by auto-selecting the best buy or closest-to-target game first).

2. **Alternative B — Portfolio Readiness Trio** (`wishlist-alt-b-readiness-1440.svg`)
   - **How it works:** Replaces single-game plotting with a **4-bucket wishlist readiness meter** (`Ready now` / `Within 20% of target` / `Waiting` / `No target set`) plus a pinned **top-3 actionable buy list** (`Game · $Price at Store · BUY ↗` or `Set target`).
   - **Strengths:** Answers *"is anything on my wishlist worth buying right now?"* across the whole list in one glance, actively nudges users to set missing targets (`"1 No target"`), and stays valuable even at 0 days of history.
   - **Trade-off:** Slightly duplicates the top-ranked `WatchCard` grid directly underneath (whereas Alt A gives deep price-scale clarity for the lead candidate).

---

### Deals Deep Dive: Does `Price Radar` Earn Its Place?

**No — `Price Radar` should be replaced by the `Store Scoreboard Strip`.**
- **Cognitive cost vs. payoff:** A radial polar scatter plot with 5 store sectors, 3 dashed percentage rings, and 4 different dot glyphs asks a shopper to read a legend before spotting a single deal—and shows no game title until hovered.
- **Responsive & outage fragility:** It disappears completely below `900 px` (`840 px` laptops and `390 px` phones see nothing) and disappears whenever CheapShark throttles.
- **Accessibility:** `18×18 px` (`r=9`) SVG hit targets fail WCAG 2.2 SC 2.5.8 minimum target sizing when dots cluster in popular store sectors.
- **Why Store Scoreboard wins:** It stays visible at `1440`, `1024`, `840`, and `390 px`, doubles as one-click store filtering (`?stores=...`), highlights the single biggest dollar saving vs. Steam in plain `IBM Plex Mono`, and turns Steam-only fallback into a clean, transparent status panel inside the exact same footprint.

---

## 3. Ranked Implementation Roadmap (What to Build First)

1. **Remove `CoverDeck` from `/updates` (and move `Mark all as read` up):** Highest ROI cleanup—eliminates the repetitive card deck on a reading page, fixes the `840 px` visual clutter, and cuts mobile header + filter bloat so patches appear above the fold.
2. **Replace `/wishlist` `PriceChart` with the Buy-Signal Target Gauge (Alt A):** Directly resolves owner dissatisfaction, eliminates the stuck `Loading price history…` state with sparse history, and slashes the mobile masthead from `399 px` down to `~195 px`.
3. **Replace `/` Home's `CoverDeck` with the Collection HUD:** Gives Home its own unmistakable video-game HUD identity, removes card-deck repetition, and pulls `Price watch` + `Play next` higher above the fold.
4. **Replace `/deals` `PriceRadar` with the Store Scoreboard Strip:** Fixes the `<900 px` disappearance, adds actionable store filtering, improves WCAG target sizing, and provides a stable Steam-only fallback slot.
5. **Polish `/game/[appId]` description toggle & `/library` ghost empty-deck slot:** Adds explicit `"Read more"` on truncated descriptions, equalizes `840 px` hero buttons, and reserves Library's right column on 0-game / loading states.
