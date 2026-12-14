# Opus review: milestone M2.8 second re-check

SCORE: 9.6/10 (9.595 weighted, no gate fails)
Categories: 1 9.6 · 2 9.7 · 3 9.5 · 4 9.6 · 5 9.6 · 6 9.6 · 7 9.6 · 8 9.5

(Weighted: 1.44 + 1.94 + 1.425 + 0.96 + 0.96 + 0.96 + 0.96 + 0.95 = 9.595. M2.8 re-check was 9.44, M2.8 was 9.445, M2.7 was 9.555.)

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:** Nothing that prices depend on changed. The radar plots only comparisons made in cents. The 640–899 saved fallback says "Saved Oct 29 · stores not responding" and "Biggest saved discounts · Oct 29" over dated "−80% saved" badges. In an outage the Wishlist watch says "No live price" with "Your $25.00 target is saved" and makes no claim about the price.
- **a11y P:** 0 serious or critical axe findings in 124 captures, and 25/25 focus stops show an indicator. The outage panel is `role="alert"` (`role="status"` when offline). The pager's SVG chevrons are `aria-hidden` inside buttons named "Previous post" and "Next post". The timeline names itself "Updates timeline" when it has no data.
- **layout P:** 0 overflow, 0 clipped text, 0 price-watch label overlaps. The 768 strip no longer truncates "lowest…" (tablet-dark-state-deals-compared).
- **stability P:** Peak CLS is still 0.095 (laptop-dark-game-outside-collection, unchanged). The Updates outage frames dropped from 0.049 and 0.03 to **0 and 0**. Console errors appear only in simulated outage and offline captures. 29 responses replayed, 0 missing, 0 live.
- **states P:** The Updates outage and offline states are designed again: the house panel in the feed column and a "No signal" instrument in the masthead. A failed refresh keeps the feed and says so. The Wishlist outage line now says what still holds.
- **touch P:** 0 phone targets under 44 px. The new 44 px targets are the outage Try again (e2e at 390), the coarse-pointer target input (e2e at 768) and the refresh notice's link.

Reviewed `feat/m28-fixes` (`4db955e`) against my M2.8 re-check (`opus-m28b.md`) and astra's (`astra-m28b.md`). Method:
- the diff `b599ab9..feat/m28-fixes -- apps packages` (21 files), plus the three new `m28b-*.spec.ts` files. I read the Updates page, `updates-timeline`, `backlog-feed`, the navbar, `hud-radar`, `picker-menus`, `deal-cards` (Track menu), `target-cells` and their CSS in full where they changed.
- the audit of this build (124 captures, 96 checks, `cheapshark-429` replayed). I cropped and enlarged:
  - Updates outage (desktop, phone) and loaded (desktop dark and light, laptop, split, tablet, phone);
  - Deals compared (desktop, laptop, split, tablet) and the fallbacks (split Steam; split and tablet saved);
  - Wishlist watch (desktop, split, tablet light, phone dark and light), edit-target (desktop, phone), and outage and offline (desktop, phone).
- **Chromium:** the shipped `hud-radar.css` in Playwright's Chromium on a scratch page, driven by the new done-timer logic. I sampled the lock brackets frame by frame for a contact at turn 0.935, once in view and once idle from 1.0 to 3.0 s.
- **What I didn't do:** run the dev server or the audit, or read any M2.8c review by astra.

**Verdict: both of my blocking fixes and all four of astra's are resolved, and each has a test that would have caught the original.** Nine of my eleven M2.8b nits are fixed too.
- **What's left:**
  - one resilience gap that predates M2.8: a Steam outage that arrives as a successful response still swaps a loaded feed for the outage panel;
  - a Try again that gives no feedback while it works;
  - copy and spacing nits, two of them from my own wording last round.
- None of these misleads anyone or leaves a broken state, so I'd ship this. M2.8 meets the floor from my side.

## What changed, area by area

**Updates** (desktop-dark-state-outage-updates, phone-dark-state-outage-updates, desktop/split/laptop/tablet/phone loaded)
- **Outage:**
  - The feed column holds the house panel at the tabs' position (desktop x 136–1008, y≈335–447; phone y≈504–665), with an amber rule. It reads "**Steam news didn't load.** Your games, filters and read state are saved; posts appear as soon as Steam responds." and has the page's only Try again (e2e at 1440 and 390, 44 px on the phone).
  - The masthead keeps the loading reserve: the e2e asserts the header and slot heights match the loading frame to the pixel. It draws the 30-day ruler with weekly ticks and "30 days ago … Now", with no lime "today" mark, under the muted kicker "NO SIGNAL".
  - The rail drops "Patch notes in the last 30 days" and the eyebrow drops the zero count, so nothing claims a count it doesn't have.
- **Offline:** the panel says "**You're offline.** News loads when you reconnect.", with `role="status"` and no button, and the masthead reads "Offline" (e2e). `onlineManager` is seeded from `navigator.onLine` in `trpc/react.tsx`, so an offline reload gets this copy, not the error copy.
- **Refresh errors:**
  - Posts derive from `data` whenever it exists. `isRefetchError` adds one 14 px line between the tabs and the panel: "Couldn't refresh · showing posts from 12:00 PM · Try again".
  - When the notice shows, `FeedGaps` loses its own Try again, so the page still has exactly one.
  - Both the collection and the single-game feeds are tested, and the game, tab and community filter all survive.
- **One clock:** `GroupedNews` takes `asOf = countSince + 30 d`. The e2e puts a patch 30 days minus 1 s old, moves the clock 2 s and switches tabs twice: it stays in "Last 30 days", with tab count 1 and legend "1 patch note".
- **One unread rule:** the navbar applies `ownPosts` to the same 24 ids, so it shares the query key and the cache. The e2e covers a sequel cross-post (0 dots, no Mark all as read) and a genuine patch (1 dot, which stays cleared after Mark all as read and navigation).
- **Timeline nits:**
  - 70 ms hover intent, cancelled on leave, click, focus and step.
  - 16 px SVG chevrons with a 1.5 stroke.
  - On coarse pointers the pager sits at the readout's bottom right, so the title gets the full width (tablet: "Helldivers 2 Releases Helldrivers: an all-ne…" instead of "Helldivers 2 Releases…").
  - A 1 px `--signal` ring marks the resting blip on fine pointers, and it's visible in both themes.

**Radar and Deals** (desktop, laptop, split and tablet compared; split and tablet saved; split Steam fallback)
- **Intro lock-in:** the done timer now waits for `hud-lock-in`'s `finished` promise. A `live` flag guards it, and a cancelled animation still finishes the intro. What I measured with the shipped CSS (turn 0.935, 60 Hz):

  | Time | Opacity / scale | Note |
  |---|---|---|
  | 1,822 ms | 0.18 / 1.49 | first visible frame |
  | 1,856 ms | 0.55 / 1.27 | |
  | 1,906 ms | 0.85 / 1.09 | |
  | 2,072 ms | ≥ 0.999 | |
  | 2,139 ms | — | `data-intro-done` set |

  - The largest step between frames is 0.199, so it's a zoom, not a pop.
  - **Idle from 1.0 to 3.0 s:** 0 visible frames while idle, and never marked done. After resume, the remaining 0.8 s of delay plays and the same zoom follows.
  - Both e2e tests cover this.
- **Escape:**
  - `closeOnEscape` and the Track menu both call `preventDefault`, and the radar ignores Escape while a menu is open.
  - The e2e at 840: Escape closes Stores, More filters or Track ▾ and keeps the lock; a second Escape releases it.
- **640–899:**
  - The radar block is centred (split: x≈140–700 in a 24–816 column), and so is the price watch (x≈160–680). Neither hugs the left edge any more.
  - The saved fallback anchors its 16:9 capsules to the search: 29 px between capsule and input at 840 (e2e ≤ 32).
- **768 strip:** "lowest ever" wraps whole onto a second line ("$6.99 over target / · lowest ever").

**Price watch** (desktop, split, tablet light, phone dark and light, edit-target, outage, offline)
- **Opacity-only colour:**
  - The cell's own background changes instantly.
  - A `::before` carries the lime or zone paint, and only its opacity transitions (160 ms, 80 ms while dragging).
  - The verdict's colour change is instant (e2e asserts `transition-duration: 0s`, with no background, box-shadow or color transition in either theme).
  - Resting colours match the old ones in both themes (e2e). The cells container is keyed per game, so no cross-game transitions occur.
- **Cell count:**
  - The cell size is the first listed size ≥ `ceil(top / 40)`, otherwise 1/2/5 × 10ⁿ. I checked by hand: a $1,000,000 target gives $50,000 cells × 21, and $99,999,999.99 gives $5,000,000 × 21.
  - The e2e asserts ≤ 40 cells across seven targets up to $99,999,999.99.
- **Copy:**
  - "Free target" and "your free target".
  - The outage line reads "Your $25.00 target is saved", or "Set a target when prices return" when there's no target.
  - The summaries read "Couldn't reach the stores just now." and "You're offline. Reconnect to check prices."
- **Sizes and phones:**
  - The target input is 44 px on coarse pointers.
  - Phones show "Lime: $20.00 less than Steam" with a 10 px swatch in the empty low row (phone-dark-wishlist-price-watch y≈437). It's omitted when Now equals Steam, when a dated low fills the row, and in outages.

## BLOCKING FIXES

None.

The closest candidate is nit 1 below: a Steam-side outage still replaces a feed you're reading. I weighed it as blocking:
- **For blocking:** the user-visible symptom matches what we both flagged last round.
- **Against blocking:**
  - It predates M2.8: `CollectionFeed` on `7b2a415` did the same.
  - It needs a stale feed and a refocus during the outage.
  - It now lands on the designed, honest panel rather than an empty column.

It should be the first thing the next pass does.

## KEEP
- **Updates states:**
  - the house `FeedUnavailable` panel in the feed column, with the page's one Try again;
  - the offline variant with no button;
  - the "No signal" ruler at exactly the loading height (CLS 0);
  - the rail help and eyebrow hidden when there are no counts;
  - posts from `data` whenever it exists, with the one-line refresh notice and `FeedGaps` giving up its retry to it;
  - the e2e tests for 503, offline, the collection refetch and the game refetch.
- **One clock and one unread rule:**
  - `asOf` from the page for every date group;
  - `ownPosts` over the same 24 ids in the navbar;
  - the boundary test (30 d − 1 s, +2 s, two tab switches) and the sequel and genuine dot tests.
- **Timeline:**
  - 70 ms hover intent;
  - SVG chevrons;
  - the coarse pager at the readout's bottom right;
  - the 1 px resting ring (2 px on touch).
- **Radar:**
  - the intro marked done only from `hud-lock-in.finished`, guarded by `live`;
  - brackets dark while idle;
  - menus that consume their Escape;
  - centred compositions at 640–899.
- **Deals fallbacks:** capsules anchored to the search; one statement of the next check for the Steam fallback.
- **Price watch:**
  - opacity-only `::before` paint with an instant base and verdict;
  - the ≤ 40-cell rounding and its test up to $99,999,999.99;
  - "Free target";
  - "Your $X target is saved";
  - 44 px coarse input;
  - the centred watch at 640–899.
- **Everything in my M2.8b KEEP:**
  - the idle model and its pause/phase e2e;
  - the reserved dollar leader;
  - the phone two-line price area;
  - the 44 px editor targets;
  - the Home bar;
  - "Now · Steam $X";
  - the pricing honesty rules;
  - type and palette.

## Status of the previous blocking fixes

**Mine (M2.8 re-check)**

| # | Fix | Status | Evidence |
|---|---|---|---|
| 1 | Updates outage and offline lost their panel; a failed refetch blanked a loaded feed | **Resolved** | **Outage:** panel in the feed column at the tabs' position, with exactly one Try again (44 px on phones). **Masthead:** "No signal" ruler at the reserved height, identical to the loading frame (e2e); CLS 0.049 / 0.03 → 0 / 0. **Rail and offline:** rail help hidden; offline copy with no button (e2e). **Refetch:** `isRefetchError` keeps the feed, timeline, game, tab and filter, with the notice (e2e for both feeds). The Steam-down-as-200 path predates M2.8 and is left as nit 1. |
| 2 | Intro lock-on pops for late contacts | **Resolved** | Measured zoom from 1,822 ms (0.18 / 1.49) to ≥ 0.999 at 2,072 ms, largest step 0.199 per frame, done at 2,139 ms. Idle: 0 visible frames and not marked done until the scan resumes. Two e2e tests. |

**astra's (M2.8 re-check)**

| # | Fix | Status | Evidence |
|---|---|---|---|
| 1 | Keep readable Updates when a refresh fails | **Resolved** | astra's own scenario is the e2e "a failed collection retry keeps readable posts…": two games, one unavailable, a failed retry, and the post and timeline entry survive. It also checks recovery, and the game-feed case keeps the game, tab and community filter. Same nit-1 caveat for a Steam-side failure that returns 200. |
| 2 | Feed date groups share the page clock | **Resolved** | `asOf = countSince + updatesPeriodMs`. The e2e at 30 d − 1 s with the clock moved 2 s and two tab switches keeps "Last 30 days", tab count 1 and legend "1 patch note". |
| 3 | Unread dot consistent with the filtered feed | **Resolved** | The navbar applies `ownPosts` to the same 24 ids and query. Both e2e cases pass: a sequel gives 0 dots and no Mark all as read; a genuine post gives 1 dot that stays cleared after marking and navigating. |
| 4 | Price watch within transform/opacity; a real 40-cell bound | **Resolved** | The `::before` opacity is the only transition; the base background and the verdict colour change instantly (e2e in both themes). The cell size rounds to 1/2/5 × 10ⁿ, and ≤ 40 cells holds up to $99,999,999.99 (e2e). |

**M2.8 first-round fixes (both reviewers):** no regressions.
- The radar's pseudo-elements and the glint still pause.
- There's no bracket blink.
- The Steam fallback states its next check once.
- The Home bar is unchanged.
- The phone editor is still 44 px.

**My M2.8b nits**

| Nit | Status |
|---|---|
| "Target Free" | **Resolved** ("Free target", "your free target") |
| Phone Wishlist outage says it five times | **Resolved** ("No live price" / "Your $25.00 target is saved"; the summary keeps only the reason) |
| Diagonal path steals the timeline lock | **Resolved** (70 ms intent) |
| Pager glyphs | **Resolved** (16 px SVG, 1.5 stroke) |
| Timeline title on touch tablets | **Resolved** (pager at the bottom right; tablet title gets the width) |
| Desktop readout blip unmarked at rest | **Resolved** (1 px `--signal` ring) |
| Escape does two things on Deals | **Resolved**, with one edge case (nit 7) |
| Tablet number input 28 px | **Resolved** (44 px on coarse pointers, e2e) |
| 640–899 compositions hug the left | **Resolved** (centred radar and watch) |
| Phone lime unexplained | **Resolved**, but my suggested "Lime:" wording is wrong in light theme (nit 4) |
| Home says "Nothing else in the last 30 days" | Open (page.tsx:244) |

**astra's M2.8b nits**

| Nit | Status |
|---|---|
| 1 Saved fallback spacing | **Mostly resolved.** Art to search is 29 px. The blank band moved above the block (nit 5). |
| 2 768 strip "lowest…" | **Resolved**, but the second line starts with "·" (nit 6) |
| 3 Library at 1024 | Open |
| 4 Repeated offline reassurance | **Resolved** ("You're offline. Reconnect to check prices.") |
| 5 CLS headroom | Open (0.095 laptop game detail, 0.091 empty Library) |
| 6 A real touch-pointer drag in the cells test | Open (no `touchscreen` or touch-pointer drag in `m28*-cells.spec.ts`) |

## Nits (not blocking; most important first)

1. **A Steam outage during a refresh still replaces the feed you're reading.**
   - **The cause:** `fetchCollectionFeed` reports a failed Steam read as `unavailable` inside a 200 response. `readJson` caches only successes, with a 5-minute TTL, the same as the collection's client `staleTime`.
     - So a window-focus refetch more than 5 minutes after load, during a Steam API outage, succeeds with every followed id unavailable.
     - `collectionPosts` becomes `undefined`, and the loaded feed and timeline swap for the panel and "No signal".
     - When only some games fail, their loaded posts vanish behind a `FeedGaps` line.
     - A single-game feed behaves the same way (`available: false`).
     - This is the common real-world failure; a 5xx from our own server is rarer.
   - **Fix:** keep the last good items per game on the client (a `useRef<Map<number, NewsItem[]>>` filled from available ids).
     - When a refetch marks a previously loaded game unavailable, merge its kept items back in.
     - Show the existing notice, naming the games when there are one or two: "Couldn't refresh Hades · showing posts from 3:05 PM · Try again".
     - Show the panel only when nothing has ever loaded.
   - **Test:** load two games, then refetch with a 200 that lists both as unavailable. The entries, the timeline and the tab should stay, with one notice and one Try again.
2. **Try again gives no feedback while it works.**
   - **The refresh notice:** `isRefetchError` stays true while the retry runs, and a second failure leaves the identical line. A click looks like nothing happened for ≥ 1.5 s (`retry: 1`, `retryDelay: 1500`), or forever.
     - **Fix:** while `query.isFetching`, set the status to "Refreshing…" and make the button `aria-disabled`. After a failed retry, update the time: "Couldn't refresh at 3:07 PM · showing posts from 3:05 PM".
   - **The outage panel:** a retry resets the query to `pending`, so the panel collapses to "Loading Steam news…" and the "No signal" ruler blanks to the empty reserve for ≥ 1.5 s, then both come back.
     - **Fix:** treat `isPending && errorUpdateCount > 0` as a retry. Keep the panel with a disabled "Trying again…", and switch the ruler's kicker to "SCANNING".
3. **The outage says "Steam news didn't load" twice.** The masthead title (desktop y≈159, phone y≈234) repeats the panel's lead (y≈362 and y≈531). That was my wording last round.
   - **Fix:** let the instrument state its own condition: kicker "NO SIGNAL", title "Waiting for Steam" ("Waiting for Riot Games"; offline "Waiting for a connection").
4. **"Lime:" names the wrong colour in light theme.** On light paper `--signal` is olive (phone-light-wishlist-price-watch), and the desktop legend calls the same run "Saved vs Steam". This was also my suggestion.
   - **Fix:** use "Saved vs Steam: $20.00" with the same 10 px swatch: theme-neutral, and it matches the desktop key.
5. **The saved fallback moved its blank band above the block.** At 840 and 768 (split-dark-state-deals-saved, tablet-dark-state-deals-saved) there are about 85 px of nothing between the description (y≈238) and "SAVED OFFERS" (y≈325), because `align-content: end` applies to the 252 px slot.
   - **Fix:** for the saved variant only, use `align-content: center` (about 40 px each side). The Steam variant fills its slot with the amber note and can stay anchored to the search.
6. **The 768 strip's second line starts with the separator.** It reads "$6.99 over target / · lowest ever" (tablet-dark-state-deals-compared).
   - **Fix:** put the no-break space before the dot instead: `"$1 · lowest ever"`, which gives "$6.99 over target ·" / "lowest ever".
7. **One Escape can now do nothing.**
   - **The case:** open More filters or Stores with the keyboard, then Tab out. The `details` stays open, because pickers close only on outside `pointerdown`. With a radar lock set, Escape then hits the page-wide `details[open], [aria-expanded="true"]` guard. The radar ignores it, and `closeOnEscape` never fires because focus is outside the picker.
   - **Fix:** close pickers on `focusout` when `relatedTarget` is outside them, which also fixes a popover lingering after focus leaves. Better still, scope the radar guard to `event.target.closest('details[open], .track-toggle[data-open]')`, and register the Track menu's keydown in the capture phase so it runs first.
8. **Audit coverage.** The audit has no offline Updates frame, no 840 outage frame and no frame showing the refresh notice. I judged those from code and the e2e tests. Add `desktop-dark-state-offline-updates`, `phone-dark-state-offline-updates` and `split-dark-state-outage-updates`, plus a refetch-error capture.
9. **The phone offline Wishlist leaves an empty row.** About 50 px sit empty under "You're offline. Reconnect to check prices." (phone-dark-state-offline-wishlist), in the slot where the outage frame shows Try again. Collapse that row when there's no action.
10. **The phone lime key disappears whenever a dated low exists.** The low row holds one line, so with live CheapShark history (the common case) the lime run is unexplained on phones again. That's acceptable, because "Now" and "Steam $X" bracket the run. If the row ever grows, the key belongs there first.
11. **Carried over, still open:**
    - Updates states the zero three times (eyebrow, legend, rail);
    - "Epic Games / Store" wraps (split-dark-state-deals-compared);
    - tablet radar touch targets (24 px sector buttons, 16 px dot radius);
    - the sector button's name flips with state;
    - radar Down = next but timeline Up = next;
    - two controls named "Target price";
    - the timeline's "+n" at 9 px;
    - Home's "Nothing else in the last 30 days";
    - peak CLS 0.095;
    - the ripple's radial-gradient raster;
    - astra's Library at 1024 and touch-drag test;
    - the M2.7 carry-overs: phone alert dot, "+N more" only at 768–1023, no "?" sheet, audit footer.
12. **A stale comment.** The `hud-radar.css` header says the radar "shows from 900px". It shows from 640 px.

## Compared with the M2.8 re-check

| Category | M2.8b | M2.8c | Why |
|---|---:|---:|---|
| 1 Value clarity | 9.6 | 9.6 | Unchanged strengths. The outage names its source again, and phones explain the saving vs Steam. |
| 2 Visual craft & identity | 9.6 | 9.7 | The three offsets I named are fixed: the Updates outage frame is an instrument plus the house panel, the 640–899 compositions are centred, and the pager has proper chevrons. The redesign stays the strongest identity Gemuzu has had. Small debts: the saved-fallback band, the repeated outage title and the "·" line start. |
| 3 Hierarchy | 9.4 | 9.5 | The outage message leads the reading path, the phone Wishlist outage says each thing once, and the lime is keyed. Still open: the triple zero on Updates and the repeated outage title. |
| 4 Interaction & motion | 9.4 | 9.6 | The intro zoom is measured and tested, the timeline has hover intent, one Escape does one job, and the cells are opacity-only. Offsets: retries with no pending feedback, the arrow-key mismatch and the Escape edge case. |
| 5 Responsive | 9.5 | 9.6 | Titles get the readout width on touch tablets, the coarse input is 44 px, and the split compositions are centred. Still open: tablet radar touch sizes and the saved band. |
| 6 Accessibility | 9.6 | 9.6 | Correct live-region roles for the outage, offline and refresh states, and labelled chevrons. Naming nits remain. |
| 7 Trust & honesty | 9.5 | 9.6 | One clock, so date groups, the trace and the counts agree. One unread rule, so the dot never points at nothing. "Steam news didn't load" names the source, and the outage line says what's saved. Offsets: "Lime" in light theme and Home's announcement wording. |
| 8 States & resilience | 8.7 | 9.5 | The outage and offline states are designed, height-stable and tested, and refresh errors keep the feed. Not 10 because a Steam-side outage during a refresh still swaps the feed (nit 1) and retries don't acknowledge (nit 2). |

**Bottom line.** This round closed every blocking fix from both re-checks, with targeted fixes and tests that measure the right things: exact heights, frame samples, Try again counts, and an advancing clock. It introduced no regressions I could find. From my side M2.8 clears the floor, at 9.6. The next pass should start with nit 1 and nit 2; together they're about 40 lines and one e2e test.
