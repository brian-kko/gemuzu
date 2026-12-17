# Opus review: milestone M2.8

SCORE: 9.4/10 (9.445 weighted, no gate fails)
Categories: 1 9.6 · 2 9.6 · 3 9.3 · 4 9.0 · 5 9.4 · 6 9.6 · 7 9.5 · 8 9.4

(Weighted: 1.44 + 1.92 + 1.395 + 0.90 + 0.94 + 0.96 + 0.95 + 0.94 = 9.445. M2.7 was 9.555.)

Reviewed `7b2a415` (`main`, PRs #26–#37) against my M2.7 review of `5bb6c41`. Method:
- the diff `5bb6c41..7b2a415 -- apps packages` (43 files), with hud-radar, target-cells, updates-timeline, the Home header, the Library deck, and the e2e specs read in full;
- the 2026-12-14 audit (124 captures, 96 interaction checks, cheapshark-429 replay, 34 responses replayed, 0 missing, 0 live);
- the new headers cropped and enlarged at 390 / 768 / 840 / 1024 / 1280 / 1440, in dark and light;
- the shipped `hud-radar.css` and `target-cells.css` loaded into Playwright's Chromium 1248 on a scratch page. This checks how the browser resolves the idle rules and the lock state. I didn't run the dev server or the audit.

**Verdict: the redesign is the biggest identity gain since the rename, but this build doesn't hold the 9.5 floor yet.**
- **What landed well.** Every page now has its own instrument in one game-HUD language:
  - a radar on Deals;
  - charge cells on Wishlist;
  - a health bar on Home;
  - a signal trace on Updates;
  - a hand of cards on Library.

  The deck is no longer repeated on every page. Honesty, accessibility and states held through a large rewrite.
- **What's holding it back.** Three things, all small:
  - the owner's condition for perpetual motion ("pauses off screen") is only half met, and the half that isn't makes the radar's glow lose sync with its sweep;
  - one #36 regression repeats the next check time at split widths;
  - Home's new bar lights the wrong segment for its headline number.

  With those fixed I'd expect about 9.6 (motion 9.6, hierarchy 9.5, states 9.6 → 9.555).

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:** The radar plots only `cheaper`/`same` comparisons, and "Biggest saving" is the largest verified dollar saving ($42.00 · Red Dead Redemption 2, matching the billboard). The cells reuse the chart hook's freshness logic (`historyStale` includes `allTimeLow.checkedAt` expiry, price-chart.tsx:175–187). "Lowest ever" follows the cards' `alertFor`. Offline and outage frames show "No live price" with only the saved target (desktop-dark-state-offline-wishlist).
- **a11y P:** 0 serious or critical axe findings across 124 captures. 25/25 focus stops show an indicator. The radar and timeline put their data in sr-only lists with one roving tab stop, arrow keys and Escape. The cells use `role="slider"` with `aria-valuetext` "$25.00 target".
- **layout P:** 0 overflow, 0 clipped text, 0 label overlaps on the price watch at any width or theme. No collisions in the crops.
- **stability P:** CLS stays under 0.1 everywhere. Peak CLS is 0.095 (laptop-dark-game-outside-collection), up from M2.7's 0.091 (see nits). Console errors appear only in simulated outage and offline captures.
- **states P:** The cells hold one frame through loading, live, outage and offline (desktop CLS 0 to 0.024). The timeline reserves 169 px while the feed loads. Library empty states name the filter. See fix 2 for a split-width regression in the Steam fallback.
- **touch P:** 0 phone targets under 44 px. On phones the cells' handle, the picker arrows and Clear target are 44 px. The radar isn't shown on phones.

## The new headers

**Deals: the HUD radar** (desktop-dark-state-deals-compared, laptop, desktop-1280, split, tablet, desktop-light)
- **What works:**
  - The scope is the strongest piece of identity in the app. Thin dashed rings, bezel ticks, store sectors on the diagonals and slowly turning arcs read as a sci-fi motion tracker (Halo's or Destiny's radar) without becoming a toy.
  - The readout leads with the one number that matters ("Biggest saving · $42.00 · Red Dead Redemption 2"), then "3 can't compare" and the legend.
  - Lock brackets centre on their contact at every width (#37 holds).
  - Light theme works: olive dots on paper, and the brackets still read.
  - At 640–899 the stacked radar keeps its full 216 px scope. That's the right call for split windows.
- **What doesn't:**
  - The legend's "●" is a grey text glyph (`--muted-foreground`), while every plotted dot is lime (hud-radar.tsx:636 vs hud-radar.css:263).
  - The ring labels are 10 px canvas text at 0.75 alpha: 3.38:1 on light paper.
  - At 640–899 the 560 px cap (deals.css:44) leaves about 256 px blank to the right at 840.
- **Motion (read from code):**
  - intro: a 1.8 s sweep, each dot in over 360 ms as the sweep reaches it, then a two-ring 2.2 s ripple from the biggest saving;
  - ambient: a 9 s sweep, dots flaring for about 0.8 s as it passes, 60 s bezel arcs, and a 2.6 s pulse on a locked contact;
  - pointer: hover intent 70 ms, the lock glides in 320 ms with `--ease-out`, and the readout swaps in 120–200 ms;
  - everything that moves is a transform or opacity layer over a canvas painted once (and repainted on theme or DPR change), so it's within the owner's updated constraint. Reduced motion drops the sweep, flares, arcs, ripple and intro.
  - The off-screen pause is where it breaks (fix 1).

**Wishlist: segmented price cells** (desktop-dark-wishlist-price-watch, desktop-dark-wishlist, split, tablet-light, laptop, phone, outage, offline, loading)
- **What works:**
  - The best single information-design move in the build. One axis from $0 shows:
    - the outlined target zone;
    - the grey "still to drop" run;
    - the "Now" caret;
    - the lime "saved vs Steam" run;
    - the Steam tick.

    "$39.99 at GOG · $14.99 above your target" sits on top. It answers "why Gemuzu" in one glance.
  - Interaction is excellent:
    - drag with rAF-throttled preview and the handle moved directly;
    - a tap on the cells sets a draft, and a vertical pan cancels it (`touch-action: pan-y` on the surface, `none` on the 44 px handle);
    - arrows ±$0.50, Shift ±$5, Home $0, End Steam;
    - Enter saves and Esc cancels;
    - nothing saves without "Save target", and each game keeps its own draft.
  - Fixed grid rows keep loading, live, outage and offline the same height.
- **What doesn't:**
  - When now equals Steam, the label packer pushes "Now" about 50 px left of its caret ("Now  Steam $39.99", desktop-dark-wishlist).
  - Phones drop the legend (target-cells.css:605–608), so the lime run is unexplained there.
  - At 640–899 the widget starts 8 px under the description (`gap: 8px`, target-cells.css:556). On Deals at the same width the radar starts 16 px under it, inside a taller block.

**Home: the backlog health bar** (desktop-dark-dashboard, desktop-light, laptop, split, phone)
- **What works:**
  - A calm, legible strip: "3 owned · 2 on your wishlist · 33% CLEARED", a 10 px bar, and a legend whose links carry the numbers (the bar is `aria-hidden`).
  - Hovering or focusing a legend link lights its segment.
  - The bar fills 420 ms per segment, staggered 110 ms, and stays still under reduced motion.
- **What doesn't:** the lit segment is "playing", while the lime headline counts "completed" (fix 3).
- **Trade-off:** losing the deck makes Home the least image-led masthead. That's acceptable because Play next carries the art one scroll later.

**Updates: the 30-day signal trace** (desktop-dark-updates, desktop-light, split, phone)
- **What works:**
  - A GitHub-contribution-style trace, today ticked in lime, with weekly ticks and a "Latest · 13 days ago" readout.
  - Hover inspects. A click jumps to the post and flashes it (1.1 s), switching tabs if needed.
  - On touch the first tap inspects and the second jumps. It's honest when quiet: the audit month has 0 patches and 2 events, and it shows exactly that.
  - Mark all as read in the header is the right move.
- **Nits:** the legend counts an announcement as an "event", and the stacked "+n" is 9 px.

**Library: the tucked deck, enhanced** (desktop-dark-library, state-library-playing, laptop, split)
- **What works:**
  - The hand follows the status filter and search (one Cyberpunk card under "Playing"), and joining cards rise in, staggered 30 ms.
  - With no matches the hand sinks behind the toolbar under a 0.6 scrim and becomes `inert`. The backdrop art stays put.
  - A press sinks the art 80 ms to 0.98.
  - On touch the first tap lifts and the second opens. Keyboard opens directly.
- **Fallback:** `@starting-style` is used as progressive enhancement, as CLAUDE.md's Baseline rule asks.

**Also checked:**
- the cartridge launch (220 ms seat, 160 ms press, 120 ms LED, and "Opening Steam to launch …" in a live region);
- the 180 ms tab underline drawing from the centre;
- the small optical mark: crisp at 1×, and the lockup gap is now about 13 px against M2.7's 16 px.

## BLOCKING FIXES

**1. Perpetual motion that doesn't pause off screen (owner's constraint), plus two visible glitches it causes.**

- **a. The radar's idle pause misses its pseudo-elements.**
  - **The problem.** hud-radar.css:368–377 puts `.hud-radar-dot::before` and `.hud-radar-lock::after` inside `:is()`. `:is()` can't match pseudo-elements, and as a forgiving list it silently drops them.
  - **Measured in Chromium 1248 with the shipped CSS:**
    - The CSSOM serialises the rule as `.hud-radar[data-idle] :is(.hud-radar-arcs, .hud-radar-sweep, .hud-radar-dot)`.
    - After `data-idle`, `hud-turn` and `hud-sweep` are `paused`, but `hud-dot-flare::before` (up to 30 of them) and `hud-lock-pulse::after` stay `running`.
    - After 3 s off screen, the flare cycle drifts 3,000 ms from the sweep: a third of the 9 s turn, so dots glow about 120° after the sweep has passed them.
    - The drift stays for the visit, because the `startTime` re-sync only runs when the contacts or the intro change (hud-radar.tsx:449–460).
    - Scrolling down Deals and back up is the normal path, so the signature "dots glow as the sweep passes" breaks after the first scroll.
  - **Fix:** list them explicitly:
    ```css
    .hud-radar[data-idle] :is(.hud-radar-arcs, .hud-radar-sweep, .hud-radar-dot),
    .hud-radar[data-idle] .hud-radar-dot::before,
    .hud-radar[data-idle] .hud-radar-lock::after { animation-play-state: paused; }
    ```
- **b. The Wishlist glint never rests.**
  - **The problem.** `target-cell-glint` runs 4.8 s infinite on every saved and hit cell's `::after` (target-cells.css:279–289; 10 cells in desktop-dark-wishlist-price-watch, about 15 for a game like Hades at $9.99 against $24.99). Nothing pauses it off screen.
  - **Fix:** give TargetCells the radar's IntersectionObserver (`data-idle` on `.target-cells`), and add `.target-cells[data-idle] .target-cell::after { animation-play-state: paused }`.
- **c. The lock brackets blink out after every dismissal.**
  - **The problem.** `intro.play` never resets (hud-radar.tsx:360, 406), so `data-sweep="play"` lasts the whole visit. When ×, Esc or an empty click removes `data-locked`, the element matches `.hud-radar[data-sweep="play"] .hud-radar-lock:not([data-locked])` again (hud-radar.css:354–357). `hud-lock-in` then restarts with its intro delay and `backwards` fill.
  - **Measured:** opacity 0 at scale 1.6 for `turn × 1.8 s + 120 ms`, which was 1.56 s for turn 0.8. The brackets then zoom back onto the biggest saving.
  - **Fix:** in the `done` timer (hud-radar.tsx:439–441), set `figure.current.dataset.introDone = ""` (and remove it in the Reset-filters listener). Scope the rule to `.hud-radar[data-sweep="play"]:not([data-intro-done]) .hud-radar-lock:not([data-locked])`.
- **Test:** add an e2e that scrolls the radar and the price watch out of view and asserts every `document.getAnimations()` entry, pseudo-elements included, is `paused`. On return it should assert the sweep-to-flare offset is unchanged, and after ×, `.hud-radar-lock` should have opacity 1 within 100 ms.

**2. The Steam fallback at 640–899 px states the next check twice (a #36 regression of the round-17 "one statement" rule).**
- **Where it shows.**
  - split-dark-deals (840): the status block says "Other stores · next check about 11:32 PM" (y≈320). The banner then says "Other stores are rate-limiting us. Showing Steam's current sales. Next check about 11:32 PM." (y≈948).
  - tablet-dark-deals (768): the same.
  - At 1440 the banner drops the sentence (desktop-dark-deals y≈795).
- **The cause.** #36 shows `.deals-fallback-status` at 640–899 (deals.css:49–51), but `.deals-banner-next` is hidden only `@media (width >= 900px)` (deals.css:184–193).
- **Fix:** move that hide rule to `(width >= 640px)`.
- **The blank band in the same slot.** The status block is about 167 px tall in the 252 px slot, leaving about 85 px of blank above the search at 768 and 840 (y≈370–478).
  - Make the three "Deepest Steam cuts" capsules `aspect-ratio: 16/9` across the 560 px slot (about 176×99 instead of 164×62).
  - Add `align-content: center` to the slot.
- **Test:** an e2e at 840 in the fallback asserting "next check" appears once.

**3. Home's health bar lights the wrong segment for its headline.**
- **The problem.** "33% CLEARED" is lime (`.backlog-cleared`, styles.css:1366) and counts completed games (page.tsx:433). The bar's only lime segment is *playing* (styles.css:1348), and completed is the dimmest fill (styles.css:1354).
  - In desktop-dark-dashboard the fixture is 1 / 1 / 1, so the lime third happens to be 33% and the mismatch hides.
  - A real 1 playing / 5 unplayed / 4 completed backlog would show a lime "40% CLEARED" over a 10% lime segment.
- **Two smaller problems.**
  - At ≤899 the label sits straight after "2 on your wishlist" and reads as a wishlist stat (split-dark-dashboard y≈236; phone y≈265).
  - The accent's documented meaning is "verified savings and met targets" (styles.css:26). A finished game is a met goal; "playing" isn't.
- **Fix:**
  - Order the segments completed → playing → unplayed.
  - Colours: completed `var(--signal)`; playing `color-mix(in oklab, var(--signal) 40%, var(--muted))`; unplayed `color-mix(in oklab, var(--muted-foreground) 55%, transparent)`.
  - Move "33% cleared" onto its own row directly above the bar, right-aligned, with "Backlog" on the left. Keep "3 owned · 2 on your wishlist" on the line above.
  - Update the legend keys to match.

## KEEP
- **M2.8:**
  - **Radar:**
    - the canvas still layer with transform/opacity layers;
    - the lime-only signal palette;
    - "Biggest saving" as the biggest dollar saving, matching the billboard;
    - the sticky lock with ×, Esc and empty-click release;
    - the sr-only contact list with one tab stop and arrow keys;
    - touch's first tap inspects and second jumps;
    - full size at 640–899;
    - no radar on phones;
    - reduced motion removing every ambient layer and the ripple.
  - **Cells:**
    - one axis from $0 with the target zone, still-to-drop, saved-vs-Steam and the Steam tick;
    - save only on confirm, with per-game drafts;
    - the slider's keyboard map;
    - the 44 px handle with `touch-action: none` and a pan-y surface;
    - fixed row heights across states;
    - the art-and-title picker over a transparent select;
    - the masthead verdict cycling to the next alert.
  - **Home:** the bar is `aria-hidden` and the legend links carry the numbers into `/library?status=`.
  - **Updates:**
    - the trace's honest quiet month;
    - jump-and-flash into the feed;
    - Mark all as read in the header;
    - `readNewsSeen()` read directly (the hydration bug fix);
    - `?tab=events` in the URL.
  - **Library:**
    - the hand follows filters and search;
    - the sunk, `inert` hand on no matches;
    - the first tap lifts on touch while keyboard opens directly;
    - empty states that name the filter, with "Search all statuses".
  - **Elsewhere:**
    - the cartridge launch with its live-region status;
    - one `--ease-out` token;
    - the instant Add game dialog;
    - `color-scheme` and `theme-color` following the chosen theme;
    - the crisp small mark;
    - the 768 strip leading with "$6.99 over target";
    - "♥ Wishlisted ▾" fitting at 1024–1279.
- **M2.7 and earlier:** everything in my M2.7 KEEP, notably:
  - the chart-era honesty rules, now in the cells (per-game "Previously recorded low … (CheapShark)", "Lowest ever" only with a current check, Retry history keeping data, one automatic re-read per offer check, required `allTimeLow.checkedAt`);
  - "+N more" counting every hidden hit;
  - "Free" / "Get free";
  - one recovery control per page, and the announced next check;
  - 44 px phone targets;
  - Barlow Condensed and Plex Mono;
  - the olive and lime palette in both themes.

## Nits (not blocking)
- **Radar legend key.** Render the "beats Steam" key as a 6 px `--signal` dot, not a grey "●" glyph (hud-radar.tsx:636). Do the same for "○ matched by title" (a 1.5 px `--signal` ring) and "• same as Steam" (a 5 px `--muted-foreground` dot), with the glyphs `aria-hidden`.
- **Radar scale contrast.**
  - The ring labels are 10 px at 0.75 alpha (hud-radar.tsx:257, 297): 3.38:1 on light paper and 5.81:1 on dark. Draw them at 11 px and full alpha.
  - The dashed rings use `--border`: 1.22:1 light and 1.40:1 dark, barely visible. `--control-border` would make the scale readable.
- **Radar at 640–899.** The block is capped at 560 px and left-aligned, so 840 has about 256 px of blank to the right. Let the readout take `minmax(0,1fr)` up to the content width (816 px), or centre the 560 px block.
- **"Epic Games / Store"** wraps in every capture: the sector `maxWidth` is `166 − |lx|`, about 70 px. Use the short store name ("Epic") for sector labels; the full name stays in the readout.
- **Tablet touch.**
  - Sector buttons are `min-height: 24px` (hud-radar.css:470–474) and not in the unlayered coarse block, so they're 24 px tall on a 768 touch tablet.
  - Radar dots hit within 16 px (a 32 px circle).
  - Add `button.hud-radar-sector` to the coarse `min-height: 44px` list. `nearest()` could take a 22 px radius when `pointer.current !== "mouse"`.
- **Sector button names.** The accessible name flips from "Highlight Fanatical deals" to "Show every store" while `aria-pressed` toggles (hud-radar.tsx:892–893). Keep "Highlight Fanatical deals" and let `aria-pressed` carry the state.
- **Arrow keys disagree.** On the radar ArrowDown means next (hud-radar.tsx:549–554); on the timeline ArrowUp means next and ArrowDown previous. Pick one: Right/Down = next on both.
- **Cells, "Now" off its caret.** When now equals Steam, merge the labels: "Now · Steam $39.99" under the shared tick (desktop-dark-wishlist, y≈267).
- **Cells on phones.** With the legend hidden, put "Lime: $20.00 less than Steam" in the empty low row. It's 16 px tall and blank when no dated low exists (phone-dark-wishlist-price-watch y≈398–445).
- **Cells at 640–899.** Use `gap: 20px` instead of 8 px under the description (target-cells.css:556), matching the radar's 16 px margin plus its block.
- **Two "Target price" controls.** The slider and the number input share one name. Name the input "Exact target price"; the visible box has no "$" either, so a `$` prefix would help.
- **Announcements vs events.**
  - Updates' legend says "2 events", but one is Hades' "New Hades Merchandise!", which `classifyAndCleanSteamNews` files as `general`. Home drops announcements (page.tsx:185, 213–215) and so says "Nothing else in the last 30 days".
  - Fix: say "1 event · 1 announcement" in the legend, or count announcements in Home's leftover line ("1 more announcement on Updates").
- **Timeline "+n"** is 9 px (`.updates-timeline-more`); use 11 px, like the axis.
- **Updates states the zero three times:** "0 patches in the last 30 days" in the eyebrow, "0 patch notes" in the legend, and the rail. Drop the legend count when the eyebrow already gives it for the active tab.
- **Peak CLS rose** 0.091 → 0.095 (laptop-dark-game-outside-collection; split 0.07).
  - The likely cause is the new full-row "Checking stores…" (game.module.css:11–21, `flex: 1 0 100%`, line-height 40 px; game-hub.tsx:468). When no store lists the game (Deadlock), the row disappears and everything below moves up.
  - Fix: render the checking text inside a fixed 40 px purchase-button slot rather than a full row, and reserve the comparison line's 20 px only when an offer exists.
- **Ripple raster.** Each 2.2 s ping rasterises two rings up to 3200 px wide with a radial-gradient fill (hud-radar.css:513–529). A border-only ring is far cheaper to raster on software-rendered machines and looks the same at 8% fill.
- **Carried from M2.7:**
  - the phone alert dot still sits left of the heart with the count on the right (phone-dark-state-deals-compared tab bar);
  - "+N more" is still named only at 768–1023 (deals.css:1168–1184);
  - no "?" shortcut sheet;
  - the audit's `shoot()` still stretches `.page-shell` and never pictures the footer.

## Phones and the radar (owner question)

Keep phones radar-free.
- **It costs the deals.** A compact scope plus its readout is about 290 px. On a 390×844 phone that moves the search from y≈266 to about y≈556 and the billboard from y≈873 to about y≈1,160, so the first deal leaves the first screen. Phones are for quick price checks.
- **It repeats the billboard.** "Biggest saving vs Steam" already leads the phone page, which is the radar's main fact.
- **It can't be touched properly.** At 216 px, 30 contacts can't get 44 px touch targets.
- **What I'd do instead.** If the owner wants the brand moment on phones, put a 56–64 px decorative scope beside the "DEALS" heading, adding 0 px of height.
  - It plays the intro sweep and one ripple on load, with no ambient loop on battery.
  - It is `aria-hidden`, and a tap on it scrolls to the billboard.

## Compared with M2.7

| Category | M2.7 | M2.8 | Why |
|---|---:|---:|---|
| 1 Value clarity | 9.6 | 9.6 | The cells show the Steam saving and target gap on one axis; the radar names the biggest saving. Offset by Home's "Nothing else" vs Updates' count. |
| 2 Visual craft & identity | 9.6 | 9.6 | Identity up clearly: a game-HUD instrument per page, the deck no longer repeated, a crisp small mark. Held back by the legend key, the 640–899 compositions and Home's colour semantics. |
| 3 Hierarchy | 9.5 | 9.3 | Home's headline points at the wrong segment; split-width fallback repeats the next check; phone cells unexplained; "Now" off its caret. |
| 4 Interaction & motion | 9.4 | 9.0 | Far more ambitious and mostly excellent. But the owner's pause-off-screen condition fails for the flares, lock pulse and glint, causing a visible sweep/glow desync after scrolling, plus a lock blink of up to 1.9 s. 9.0 is "strong, with issues a demanding user would notice"; fix 1 makes it about 9.6. |
| 5 Responsive | 9.5 | 9.4 | The radar reaching split windows is a gain. Slips: 8 px Wishlist gap and lopsided radar at 640–899, 24 px sector buttons on touch tablets. |
| 6 Accessibility | 9.6 | 9.6 | The sr-only data lists, the slider and the live regions are well built. Small naming nits only. |
| 7 Trust & honesty | 9.6 | 9.5 | Pricing logic intact through the rewrite. The announcement/event count disagreement between Home and Updates is minor. |
| 8 States & resilience | 9.6 | 9.4 | New frames hold through every state, and the Library empty states got better. The Steam fallback at 640–899 regressed (double next check, about 85 px dead band); peak CLS crept to 0.095. |

**M2.7 nits:**

| Nit | Status | Evidence |
|---|---|---|
| Lockup gap | **Resolved** | About 13 px optical gap with `mark-small` at 24×26 (desktop-dark-dashboard, 4× crop). |
| 768 strip meta | **Resolved** | "$6.99 over target · lowest…" now leads with the gap (deals/page.tsx:276). |
| Wishlisted at 1024–1279 | **Resolved** | About 10 px each side in laptop-dark-state-deals-compared. |
| "+N more" at every width | Not done | Still shown only at 768–1023. |
| Audit footer | Not done | `shoot()` unchanged. |
| Phone alert dot | Not done | Same placement in the phone tab bar. |
| "?" shortcut hint | Not done | No shortcut sheet. |

**Bottom line.** M2.7 was a polished but static product. M2.8 is livelier and more distinctive, and closer to what the owner asked for. It slips under the floor only because the new motion doesn't yet keep the "rest when off screen" promise, plus two small hierarchy and state regressions. All three blocking fixes are CSS or under 20 lines each, and each comes with a test to lock it in.
