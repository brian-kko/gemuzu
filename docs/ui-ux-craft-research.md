# Practical UI/UX Craft Research (Beyond Scroll Effects)

- **Date:** 2026-12-06
- **Scope:** Research-backed synthesis across **practicability & daily workflow efficiency**, **navigation & faceted filtering**, **typography & dark/light optical contrast**, **functional motion engineering**, **responsive CSS layout systems**, and **tactile game-UI accessibility**—mapped directly to Gemuzu ([`PLAN.md`](file:///wsl$/Ubuntu/home/brian/projects/backlog/PLAN.md), [`docs/ux-conversion-audit-2026-12.md`](file:///wsl$/Ubuntu/home/brian/projects/backlog/docs/ux-conversion-audit-2026-12.md), [`docs/masthead-directions.md`](file:///wsl$/Ubuntu/home/brian/projects/backlog/docs/masthead-directions.md), [`docs/interactivity-ideas.md`](file:///wsl$/Ubuntu/home/brian/projects/backlog/docs/interactivity-ideas.md)).

---

## 1. Practicability & Daily Utility UX

A price-checker and backlog tracker succeeds on **repeat speed and emotional forgiveness**, not novelty chrome. Five empirical principles govern high-craft daily tools (`Linear`, `Raycast`, `NN/g`, `Laws of UX`):

| Principle & Source | Core Finding | Direct Application to Gemuzu |
| :--- | :--- | :--- |
| **Tesler's Law** (`lawsofux.com`) | Inherent complexity cannot disappear; either the system absorbs it or the player absorbs it. | Compute `Steam baseline − Best store` dollar savings, store launcher defaults (`Steam (assumed)`), and genre tags automatically instead of making players do mental spreadsheet math. |
| **Doherty Threshold (<400 ms) & Skeletons** (`lawsofux.com`, `nngroup.com`) | Perceived latency jumps when waits cross `400 ms`–`1 s`; **never flash loaders below `400 ms`**, and use fixed-layout **skeletons** (not spinners) for `1–10 s` waits. | Reserve fixed heights on mastheads/HUD tiles (`0` CLS), rely on cached searches below `400 ms`, and restrict spinners strictly to localized button commits (`"Saving…"`). |
| **Optimistic UI + "Undo" Over "Confirm"** (`Emil Kowalski` / `Linear` craft) | Interrupting frequent reversible flows with `"Are you sure?"` modals creates chore fatigue; instant action + directional toast with `Undo` wins. | Add subtle transient `"Moved to Library · Undo"` / `"Removed · Undo"` toasts on Wishlist `I own this` and Pruner drops instead of silent disappearance or confirmation popups. |
| **Inline Editing Context Preservation** (`nngroup.com`) | Editing price, status, or target in-place preserves spatial anchor inside tables/cards; commit uncertainty destroys trust. | Keep inline controls (`Library` cards/tables, `Wishlist` target), flush pending state smoothly across field transitions (preventing blur resets), and always pair drag/inline numeric inputs with explicit `"Save target"` or unmistakable `"Saved"` confirmation. |
| **Keyboard-First Zero-Delay Invocation** (`Linear`, `Raycast`, `Steam Deck` patterns) | High-frequency keyboard shortcuts (`Cmd+K`, `/`, `Esc`) must respond instantaneously with zero artificial entrance lag. | Open `+ Add game` (`/` or `Ctrl/⌘+K`) in `0 ms` without sluggish modal zoom animations, while saving expressive `300–450 ms` motion for rare moments (`Launch in Steam` cartridge dock). |

---

## 2. Navigation, Facets & Mobile Thumb-Zone Ergonomics

Research from **Steven Hoober** (*A List Apart* / *Smashing Magazine*), **Baymard Institute**, and **Nielsen Norman Group (`NN/g`)** clarifies where web apps quietly bleed retention:

### Mobile Reach & Fixed Bottom Bars
- **49% one-handed hold, ~75% thumb interactions** (Steven Hoober observational studies): Top corners and wrapping top bars sit in the high-strain zone; bottom tab bars belong in the natural sweep of the thumb (`>= 44–48 px` touch targets per `Fitts's Law` & `NN/g`).
- **Gemuzu Watchouts (verified live at `390 px`):**
  1. Never occlude bottom tab icons with count pills or let background page text bleed through semi-transparent bars.
  2. Never trap `44 px` target sizing exclusively inside `@media (pointer: coarse)`—touch-capable narrow viewports (`<= 639 px`) also deserve accessible hit targets regardless of desktop testing heuristics.
  3. Keep high-frequency actions (`Mark caught up`, `Save target`, `+ Wishlist`) reachable without pinching crowded inline disclosures (`Track ▾`) lacking `Escape` / outside-click handling.

### Faceted Search, Filtering & Comparison Matrices
- **80% price-filter usage** (`Baymard`): Price sliders alone frustrate exact targeting on phones; **always pair sliders with numeric inputs or step buttons** (`$−1` / `$+1` + typed dollars) and prevent extreme high-price outliers from squashing `$5–$30` budget ranges.
- **Show Live Match Counts (`NN/g`):** Placing live counts on filter facets (`Unplayed (3)`, `Fanatical (6)`) prevents zero-result dead ends and turns filters into navigation cues.
- **Progressive Disclosure (`Hick's Law`, `NN/g`):** Keep `3–4` high-signal presets visible (`Under $15`, `50%+ off`, `Activates on Steam`), hide secondary sliders inside `More filters`, and **collapse >4 per-game chips into a native `<select>` on `<640 px`** (directly fixing mobile `/updates` pill wrapping).
- **Sticky Headers & `"What Changed"` Highlighting (`NN/g Comparison Tables`):** Pin table column headers and game identity when comparing 15 stores vertically, and foreground what actually beats Steam instead of forcing players to compare equal prices row by row.

---

## 3. Typography, Optical Physics & Dark/Light Calibration

Modern dark/light typography craft focuses on **eye strain under low light**, **optical stroke bloom**, and **numeric vertical scanning**:

| Technical Rule | Why It Matters Psychophysically | Gemuzu Implementation Check |
| :--- | :--- | :--- |
| **Warm Off-Black + Off-White (Avoid `#000`/`#fff`)** (`raw.studio`, `Medium` optics) | Pure `#000` + `#fff` (`21:1`) triggers **halation** (glowing edge bleed), fatiguing readers—especially those with astigmatism. | Gemuzu's `#121411` obsidian ground + `#f2f4eb` crisp ivory text already nails anti-halation comfort cleanly. |
| **Stepped Contrast Hierarchy (`12:1` → `7:1` → `4.5:1+`)** (`WCAG`, `then.agency`) | Pushing every label to maximum white kills hierarchy; slipping below `4.5:1` fails WCAG 1.4.3 AA. | Keep body metadata `>= 4.5:1` in **both** modes (audit caught light-mode `--subtle` `#68715f` on `--muted` `#eaece3` at `4.28:1`—must stay `<= #5b6453`, and swap lime `#c8ed78` to deep olive `#3c5e16` on `#f4f3ed`). |
| **Dark-Mode Optical Weight & Line Height** | Light letters on dark surfaces bloom outward optically and look heavier; tight line-height blurs edges. | Prefer regular (`400`) over medium (`500`) for long patch notes in dark mode, keep `1.45–1.6` body line-height, and give uppercase `Barlow Condensed` micro-labels subtle letter-spacing (`+0.04em` to `+0.08em`). |
| **Tabular Numerals (`tabular-nums`)** | Variable-width proportional numerals cause columns of prices (`$11.49` vs `$28.88`) to zigzag during fast vertical scanning. | Enforce `font-variant-numeric: tabular-nums;` on all `IBM Plex Mono` / sans-serif counts, tables, badges, and price tracks (`Deals`, `Library`, `Wishlist`). |
| **Instant Scannability Over Delayed Reveals** | Players treat `/deals` and `/wishlist` like financial tickers; hiding copy behind scroll-triggered `opacity: 0` destroys speed. | Keep prices, titles, and primary badges `opacity: 1` on paint; animate *depth/focus*, never text legibility. |

---

## 4. Motion Engineering & Interaction Timing

Synthesizing UI craft engineering (`Emil Kowalski`, `Rauno Freiberg`'s *Invisible Details*, and W3C `@supports (animation-timeline: view())`):

1. **Animate by Frequency, Not Uniformly:**
   - **High-frequency utility triggers (`/` modal, sort switches, tab clicks):** **`0 ms`** or near-instant (`<= 120 ms` color/border fade). Waiting for animations 50 times a session feels sluggish.
   - **Tactile state presses (buttons, cards, drawers):** **`150–200 ms`**, responsive immediately on pointer-down (subtle `scale(0.97)` compression rather than cartoonish `0.85` bounces), cleanly **interruptible** if reversed mid-motion.
   - **List staggers (`Play next`, deal shelves):** Cap at **`30–80 ms`** max per item and **never lock clicks** until entrance finishes.
   - **Rare milestone / ceremonial transitions (`Launch Cartridge Dock`, `Level Up` shimmer):** **`300–450 ms`** using GPU-composited `transform` and `opacity` only.
2. **Spatial Continuity & Progressive Enhancement:**
   - Use **View Transitions (`document.startViewTransition`)** or compositor transforms cleanly when moving an item (e.g., clicking an `Up next` slot into the `Play next` spotlight) so the eye tracks *where* it went.
   - Wrap scroll-linked depth (`Layered Parallax` on `/game/[appId]` hero or `Card Arc` sweeps on `/library`) inside `@supports (animation-timeline: view())` over a `100%` usable static baseline.
   - Globally guard transitions with `@media (prefers-reduced-motion: reduce)` (`animation: none; animation-timeline: auto;`).

---

## 5. Layout Architecture & Tactile Game-UI Accessibility

Bridging modern responsive CSS (`MDN`, `web.dev`) with **Xbox Accessibility Guidelines (XAGs)** and **Game UX Summit** principles:

### Modern CSS Layout Discipline
- **CSS Container Queries (`@container`) over Brittle Viewports:** Wrap `.card-wrapper` in `container-type: inline-size` so game and deal cards automatically adapt between vertical stack (`<420 px` narrow sidebar / phone) and compact horizontal strip (`>= 450 px` wide slot) regardless of where they are mounted (`Home`, `Deals`, `Wishlist`).
- **CSS `grid-template-rows: subgrid` for Aligned Card Shelves:** In multi-column grids (`/deals`, `/wishlist`, `/library`), `subgrid` ensures titles, store-beat bars, price badges, and action rows share identical horizontal baselines across every row without hardcoded pixel heights.
- **Explicit Sticky Anchors (`position: sticky`):** Use sticky editorial headers on `/updates` date groups and sticky totals on multi-store selection bars cleanly clear of `390 px` bottom navigation.

### Game-UI Tactility & Inclusive Accessibility (XAGs + WCAG 2.2)
- **High-Contrast Geometric Focus Rings (XAG UI Focus):** Faint shadow-only focus rings disappear over bright Steam game key-art (`HeroBackdrop`, `Play next`, `CoverDeck`). Pair an outer `#c8ed78` lime (`#3c5e16` in light mode) solid `2 px` ring with a `2 px` `#121411` / `#f4f3ed` inner offset gap so focus stays unmistakable everywhere.
- **Non-Color Redundancy:** Follow Game UX Summit & XAG standards by backing every semantic hue with distinct geometry + text (`★★★ LEGENDARY`, `● Playing`, `◐ Within 20%`, `◇ Recorded Low`), never color alone.
- **Tactile Game Affordances without Visual Clutter:** Communicate hierarchy through **recessed matte tracks** (`#252a22` slots behind XP/Target gauges), hairline pixel-crisp borders (`1 px solid`), and **notched cartridge / HUD pill geometry** instead of heavy drop-shadows or glossy gradients—making Gemuzu feel authentically built *for gamers* while scanning as cleanly as Linear.

---

## 6. High-Leverage Takeaways for Gemuzu (Summary Action List)

1. **Apply `font-variant-numeric: tabular-nums` + `subgrid` across `/deals`, `/library`, and `/wishlist`** so prices, discounts, and action footers align cleanly at every viewport width.
2. **Adopt `0 ms` instant keyboard modals + `<200 ms` micro-press feedback + non-blocking `"Undo"` toasts** on Wishlist moves and Pruner actions.
3. **Migrate card layouts cleanly toward `@container` queries** so responsive grids stop needing brittle page-specific pixel overrides across `1440 / 1024 / 840 / 390 px`.
4. **Upgrade focus-ring contrast & touch-target parity (`>= 44 px` on mobile viewports regardless of `pointer: fine/coarse`)** alongside XAG non-color icons (`★`, `●`, `◇`) and light-mode AA contrast locks.
5. **Keep scroll/parallax effects subtle and CSS-native (`@supports (animation-timeline: view())`) on decorative hero/card depth only**—never gating text, prices, or actions behind motion.
