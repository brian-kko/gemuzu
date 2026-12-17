# Opus review: milestone M2.8 re-check

SCORE: 9.4/10 (9.44 weighted, no gate fails)
Categories: 1 9.6 · 2 9.6 · 3 9.4 · 4 9.4 · 5 9.5 · 6 9.6 · 7 9.5 · 8 8.7

(Weighted: 1.44 + 1.92 + 1.41 + 0.94 + 0.95 + 0.96 + 0.95 + 0.87 = 9.44. M2.8 was 9.445; M2.7 was 9.555.)

Reviewed `feat/m28-fixes` (`998aefe`, `main` `7b2a415` plus four worker branches) against my M2.8 review and astra's. Method:
- the diff `7b2a415..feat/m28-fixes -- apps packages` (20 files). I read hud-radar, target-cells, updates-timeline, the Updates page, the Home counts and the Deals fallback in full, plus the four new `m28-*.spec.ts` files;
- the audit of this build (124 captures, 96 checks, cheapshark-429 replayed, 32 responses, 0 missing, 0 live). I cropped and enlarged the radar (1440 dark and light, 1024, 840), the price watch (390 dark and light, 390 draft, 768 light, 840, 1024, 1440), the health bar (1440 dark and light, 840, 390) and the timeline (1440 dark and light, 840, 768 touch, 390, 390 and 1440 outage);
- the shipped `hud-radar.css` and `target-cells.css` loaded into Playwright's Chromium on a scratch page, to check the idle pause (pseudo-elements included) and to sample the lock brackets frame by frame through the intro. I didn't run the dev server or the audit, and I didn't read astra's re-check.

**Verdict: eight of the nine blocking fixes landed cleanly, and most are locked in by good tests. Two regressions came with them, so the build stays just under the floor.**
- **Landed:**
  - The motion promise is kept: every infinite animation, pseudo-elements included, pauses off screen and in hidden tabs, and the flares resume in phase with the sweep.
  - The lock no longer blinks.
  - The Deals Steam fallback is said once at split widths.
  - Home's bar now lights what its headline counts.
  - The phone price watch is finished.
  - The Updates header and feed agree.
- **Regression 1, Updates outage and offline.** The Updates fix took the feed's designed outage panel away. When Steam news fails or you're offline, the main column is now empty, and the only explanation is a 14 px muted line in the corner of the masthead. A failed background refetch also blanks a feed you're already reading.
- **Regression 2, the radar intro.** The intro's lock-on now pops in instead of zooming when the biggest saving is late in the sweep. That includes the audit's own Red Dead Redemption 2.
- Both are small to fix. With them fixed I'd expect about 9.56 (states 9.5, motion 9.6, hierarchy 9.5).

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:** The radar still plots only `cheaper`/`same` comparisons in cents. With the leader reserved, "Biggest saving $42.00 · Red Dead Redemption 2" always has its dot and brackets, and it matches the billboard. "Now · Steam $39.99" appears only when the cents are equal (`steam === liveOffer.cents`). The cells' freshness and "Lowest ever" logic are untouched. Outage and offline frames show "No live price" with only the saved target.
- **a11y P:** 0 serious or critical axe findings in 124 captures, and 25/25 focus stops show an indicator. The timeline's focused post keeps a 2 px `--foreground` outline after Escape (`m28-updates.spec.ts`). The phone pager announces "n of N. Title." in a status region. The slider reads "Free target" at $0.
- **layout P:** 0 overflow, 0 clipped text, 0 price-watch label overlaps. Phone prices and sellers wrap instead of ellipsizing, tested with Green Man Gaming and Epic Games Store in dark and light.
- **stability P:** Peak CLS is still 0.095 (laptop-dark-game-outside-collection). The Updates outage frames rose to 0.049 (desktop) and 0.03 (phone): the 169/209 px slot collapses to one line when the error lands. Console errors appear only in simulated outage and offline captures.
- **states P, narrowly:** Every state exists, is honest, and offers a next step (one "Try again"). No spinner hangs. But the Updates outage and offline frames are now the least-designed states in the app (fix 1). The Deals fallback regression from M2.8 is fixed.
- **touch P:** 0 phone targets under 44 px. New 44 px targets: Save target, Cancel, Clear target and the cells' hit surface (drawn cells stay 16 px); the Updates ‹ › pager and its action link.

## What changed, area by area

**Radar** (desktop-dark/light-state-deals-compared, laptop, split, tablet)
- **Idle model:**
  - One `data-idle` attribute now follows IntersectionObserver and `document.hidden`. The pseudo-element rules sit outside `:is()`.
  - Measured with the shipped CSS: after `data-idle`, all of `hud-turn`, `hud-sweep`, `hud-dot-flare::before` and `hud-lock-pulse::after` report `paused`, and `target-cell-glint::after` too.
  - `syncScan` re-aligns the flares, dot-ins and intro to the sweep's `startTime` on resume. The e2e asserts that every animation, pseudo-elements included, is paused off screen and in a hidden tab, and resumes in sync. This is exactly the test I asked for.
- **Readout:**
  - The legend's "beats Steam" key is a 6 px lime dot.
  - Ring labels are 11 px at 0.9 alpha and now read on light paper. The dashed rings use `--control-border` (0.35 dark / 0.43 light), so the scale is visible without competing with the contacts.
- **Leader reservation:** the 30th slot goes to the dollar leader when it falls outside the deepest 30, and the legend then says "Deepest 29 + biggest saving shown" (e2e with 32 offers).
- **Lock:**
  - The dismissal blink is gone: × leaves the default brackets at opacity 1 within 150 ms (e2e).
  - Escape now releases a mouse lock from anywhere on the page except inputs and dialogs.
- **Ripple:** skipped for a 0×0 radar or a hidden tab.
- **New regression: the intro lock-on (fix 2).**

**Wishlist price watch** (phone dark and light, phone draft, tablet light, split, laptop, desktop)
- **Phones:**
  - "$39.99 at GOG" gets its own line with the verdict under it: a steady 44–48 px two-line area. Heights vary by at most 4 px across the hint, draft, failed-save, saved and cleared states (e2e).
  - Save target, Cancel and Clear target are 44 px. The hit surface is 44 px tall around 16 px drawn cells.
  - The hint says "Set a target: tap or drag the cells". Clearing says "Target cleared."
- **Equal prices:** when now equals Steam, one label sits under the shared tick, "Now · Steam $39.99" (desktop-dark-wishlist, phone-dark-state-wishlist-edit-target). That fixes my "Now off its caret" nit.
- **Split widths:** at 640–899 the widget starts 20 px under the description (split-dark-wishlist-price-watch, y≈290 → 312).
- **Glint:** it pauses off screen and in hidden tabs, and is gone under reduced motion (e2e).
- **Transitions:** the colour transitions moved inside `prefers-reduced-motion: no-preference`. In M2.8 they also ran under reduced motion, so this is a quiet improvement.

**Home health bar** (desktop dark and light, split, phone)
- Segments run completed → playing → unplayed, with completed in `--signal`, playing at 40% signal and unplayed at 55% muted.
- "Backlog … 33% CLEARED" sits on its own row above the bar, and the legend keys match.
- In light theme, the olive completed segment against light olive and grey reads at a glance. With an uneven backlog the lime now matches the headline (e2e "Home leads with the completed share of an uneven backlog").

**Deals Steam fallback** (split-dark-deals, tablet-dark-deals, desktop-dark-deals, phone-dark-deals)
- At 768 and 840 the status block reads "STEAM SALES · 9 games on sale". The amber note "Other stores are rate-limiting us. Next check about 12:28 AM." follows, then three 16:9 capsules (≈178×100 at 840). The banner is hidden. One statement, no dead band.
- The toolbar no longer repeats the outage.
- On phones the banner leads with what you see ("Showing Steam's current sales."), then why, then when.

**Updates timeline** (desktop dark and light, split, tablet, phone, both outage frames)
- **Phones and coarse tablets:**
  - The readout gains 44×44 ‹ › controls and a 44 px "Show in feed" / "Read patch notes" action.
  - The selected blip carries a lime ring (phone-dark-updates y≈354), so the readout and the trace are visibly linked.
- **Mouse:** the figure is the hover and tap boundary, so the readout's link is reachable, and a tap on it no longer dismisses.
- **Keyboard:** focus keeps its outline after Escape.
- **Data:**
  - One rolling cutoff (`recentUpdatesCutoff`) drives the trace, eyebrow, rail and tab counts. The axis says "Now".
  - A selected game uses its own feed, and the community toggle filters the trace too.
  - The legend says "0 patch notes · 1 event · 1 announcement", and the tab and eyebrow follow suit.
- **New regression: the outage and offline frames (fix 1).**

## BLOCKING FIXES

**1. The Updates outage and offline states lost their designed panel, and a failed refetch now blanks a feed you're reading.**
- **Where it shows:**
  - desktop-dark-state-outage-updates: the feed column (x 136–1008, y≈290 to the bottom of the capture) renders nothing. The only message is "Recent activity unavailable · Try again", 14 px muted, in the masthead's right column at y≈141, the farthest point from the reading path. The rail still says "Patch notes in the last 30 days" over pills that have no counts.
  - phone-dark-state-outage-updates: the same line sits under the description, then the picker, then nothing down to the tab bar (y≈305–948).
- **The cause:**
  - `updates/page.tsx` renders the feed section only when `posts !== undefined || loading`, so on an error or while offline it disappears.
  - M2.8 put `FeedStatus`'s `offline-panel` there. Its own comment says "A designed outage state, not one line floating in empty space." It read "**Steam news didn't load.** Your games, filters and read state are saved; posts appear as soon as Steam responds." with Try again.
  - Compare desktop-dark-state-offline-deals, the house standard: an amber-ruled panel, a bold lead, reassurance and next steps.
- **Refetch errors:**
  - `collectionPosts` and `gamePosts` require `!isError`. In React Query 5, a failed background refetch sets `isError` while keeping `data`: query-core 5.90.8 has `isRefetchError: isError && hasData`.
  - So after a window-focus refetch fails (game feeds go stale after 30 s, the collection after 5 min), the feed you were reading is replaced by the blank state. With the client's `retry: 1` and a 1.5 s delay, one failed retry is enough. M2.8's `CollectionFeed` and `BacklogFeed` kept showing the data.
- **The CLS cost:** the slot collapsing from 169/209 px to one line is most likely what raised these frames to 0.049 and 0.03.
- **Fix:**
  - **Feed column:** render the house panel where the feed goes, at the tabs' position:
    - On error: `offline-panel` with "**Steam news didn't load.** Your games, filters and read state are saved; posts appear as soon as Steam responds." and a secondary **Try again** (44 px on coarse pointers). This is the page's one recovery control.
    - Offline: "**You're offline.** News loads when you reconnect.", with no button.
    - When every followed game is in `unavailable`, use the same panel.
  - **Masthead:** keep the reserved height (169 px fine, 209 px coarse) and draw the empty instrument instead of a text line:
    - the 30-day ruler (30 muted ticks) with the "30 days ago … Now" axis;
    - the readout kicker "NO SIGNAL" in place of "LATEST", and the title "Steam news didn't load" (offline: "Offline");
    - no button.

    This stays in the HUD language, keeps CLS at 0, and isn't a blank reserve.
  - **Rail:** hide "Patch notes in the last 30 days" while the counts are unavailable.
  - **Data:** derive posts from `data` whenever it exists (drop `!collection.isError` and `!gameFeed.isError`). On a refetch error, keep the feed and add one quiet line under the tabs: "Couldn't refresh · showing posts from 3:05 PM · Try again".
- **Tests:**
  - At 1440 and 390, the 503 outage shows the panel in the feed column with exactly one "Try again" on the page.
  - Offline shows the panel with no button.
  - The masthead's height is identical in the loading and error frames.
  - A 503 on refetch after a successful load keeps the entries visible.

**2. The intro lock-on pops instead of zooming for late contacts (a regression from my own M2.8 fix 1c).**
- **The cause:**
  - The done timer sets `data-intro-done` at `introMs` (1,800 ms), which removes `hud-lock-in` (hud-radar.tsx `done` timer; hud-radar.css `:where(…:not([data-intro-done]))`).
  - But the lock-in runs from `turn × 1.8 s + 120 ms` for 320 ms, so it can last until 2,240 ms.
  - I suggested setting the attribute in that timer last round; that advice was wrong.
- **Measured in Chromium with the shipped CSS** (opacity / scale of `.hud-radar-lock`):

  | Contact's turn | At 1,800 ms | Result |
  |---|---|---|
  | 0.70 | animation already finished | no change |
  | 0.85 | 0.93 / 1.04 → 1 / none | invisible snap |
  | 0.90 | 0.51 / 1.29 → 1 / none | visible snap |
  | ≥ 0.93 | animation not started | hard pop, no zoom at all |
- **In the audit fixture:**
  - Red Dead Redemption 2 is the leader. It sits in the last sector ("Other"), at about 146° with the layout starting near 180°, so its turn is ≈0.91.
  - So the default Deals view at every width ≥ 640 shows the snap on first load and after Reset filters, right as the ripple fires: the payoff of the signature intro.
- **A related glitch:** the timer runs while the radar is idle. If Deals loads with the radar off screen or in a background tab, CSS holds the intro paused but the attribute still lands at 1.8 s. When you scroll back, the brackets are already lit around a dot that hasn't appeared yet (`hud-dot-in` is still in its backwards fill).
- **Fix:** set the attribute when the lock-in actually ends.
  ```ts
  let live = true; // cleared in the effect's cleanup
  const done = window.setTimeout(() => {
    introRun.played = true;
    const lockIn = figure.current
      ?.querySelector(".hud-radar-lock")
      ?.getAnimations()
      .find((a) => a instanceof CSSAnimation && a.animationName === "hud-lock-in");
    const finish = () => {
      if (live) figure.current?.setAttribute("data-intro-done", "");
    };
    if (lockIn) void lockIn.finished.then(finish, finish);
    else finish();
  }, introMs);
  ```
  - `finished` waits through an idle pause.
  - It rejects (and so still finishes) when a hover lock cancels the intro animation.
  - The `live` flag stops an old intro from marking a new one after Reset filters.

  The minimal alternative is a fixed `introMs + 440` (2,240 ms). It fixes the pop but not the idle case.
- **Test:** put the leader in the last sector with turn > 0.93. Sample `.hud-radar-lock` opacity at 1.75, 1.85, 2.0 and 2.3 s: it should rise from 0 to 1 over ≥ 250 ms with no step larger than 0.4 between frames. Then scroll the radar away during the intro and back: the brackets should stay at opacity 0 until the sweep reaches their dot.

## The three deliberate choices

**1. Cell colour transitions kept. I accept them.**
- **They're bounded:** at most 40 cells of about 8×16 px. The only shadow is a 1 px inset on zone cells.
- **They run only on interaction:** typing, dragging or switching games. They're never perpetual and now never run under reduced motion.
- **The cost is small:** per change, about 10 repaints of a strip at most 360×16 px.
- **The rule's purpose holds:** the "transform/opacity only" rule protects software rendering, and this stays well inside that purpose. It also answers the owner's "less static" request.
- **The alternative is worse:** crossfading prepainted layers would double the cell DOM to 80 spans with no visible gain.
- **During drags:** the 80 ms decay reads as LED phosphor next to a handle that moves directly by transform, which suits the HUD.
- **Conditions:** keep them out of anything idle, and don't extend them to the glint or to new properties.

**2. The phone Wishlist masthead budget of 404 px. I accept it.**
- **What it costs:** one 16 px row plus its 4 px gap (383 → 403 px measured).
- **What it buys:** a steady two-line price and status area. It never ellipsizes a seller ("$39.99 at Green Man Gaming" is about 206 px) and holds within 4 px through every editor state.
- **The other rows:** each is at its touch or legibility minimum.
- **The copy:** shortening the owner's description is the owner's call, and I wouldn't ask for it.
- **Make the space earn its keep:** the 16 px low row is blank whenever no dated low exists (phone-dark-wishlist-price-watch, y≈420–440, which with the centred "Clear target" reads as about 40 px of gap). Put the lime key there, e.g. "Lime: $20.00 less than Steam" in 12 px muted with a 10 px lime swatch. That also closes my M2.8 nit about the lime run being unexplained on phones, at no height cost.

**3. Phones still have no radar. Keep it that way.** Nothing has changed my reasoning:
- **Space:** a compact scope plus readout is about 290 px and would push the first deal off a 390×844 screen.
- **Repetition:** the phone billboard already leads with "Biggest saving vs Steam".
- **Touch:** 30 contacts in 216 px can't meet 44 px targets.

If the owner wants the brand moment on phones, a 56–64 px decorative scope beside "DEALS" adds 0 px of height. It would play the intro sweep and one ripple on load, with no ambient loop, `aria-hidden`, and a tap would scroll to the billboard.

## KEEP
- **The idle model:**
  - one `data-idle` per animated header, from IntersectionObserver and `visibilitychange`;
  - pseudo-element pause rules outside `:is()`;
  - `syncScan` on resume;
  - the e2e that asserts every animation (pseudo-elements included) pauses and stays in phase.
- **Radar:**
  - the reserved dollar leader and its legend wording;
  - Escape releasing a lock page-wide (except in inputs and dialogs);
  - the lime legend dot;
  - the 11 px ring labels and `--control-border` rings;
  - no ripple for a hidden radar or tab.
- **Price watch:**
  - the phone two-line price/verdict area;
  - 44 px Save, Cancel, Clear and surface around 16 px drawn cells;
  - "tap or drag the cells";
  - "Target cleared.";
  - "Now · Steam $X";
  - the 20 px gap at 640–899;
  - transitions only under no-preference and only during interaction;
  - the glint pausing off screen.
- **Updates:**
  - one rolling cutoff for trace, counts and feed;
  - the selected game's own feed driving the trace;
  - the focus outline surviving Escape;
  - the figure as the hover/tap boundary;
  - 44 px ‹ › with an "n of N" status and a ringed selected blip on touch;
  - announcements counted as announcements.
- **Home:** completed in lime first, and "Backlog · 33% cleared" on its own row.
- **Deals fallback:** warning plus next check once in the status block from 640 px, 16:9 capsules filling the slot, and no outage repetition in the toolbar or static picker.
- **Everything in my M2.8 KEEP:**
  - the radar's canvas plus transform/opacity layers;
  - the sticky lock;
  - the sr-only data lists;
  - one axis from $0 on the cells;
  - save only on confirm, with per-game drafts;
  - the Library hand following the filters;
  - the cartridge launch;
  - the pricing honesty rules;
  - 44 px phone targets;
  - the type and palette.

## Status of the previous blocking fixes

**Mine (M2.8)**

| # | Fix | Status | Evidence |
|---|---|---|---|
| 1a | Radar pseudo-elements pause off screen | **Resolved** | Rules split out of `:is()`; flares and pulse report `paused` under `data-idle` (scratch Chromium); e2e checks off screen and hidden tab, plus phase. |
| 1b | Wishlist glint never rests | **Resolved** | IntersectionObserver plus `visibilitychange` on `.target-cells`; e2e checks off screen, hidden tab and reduced motion. |
| 1c | Lock brackets blink after dismissal | **Resolved, with a regression** | e2e: opacity 1 within 150 ms of ×. The `data-intro-done` timing cuts the intro zoom for late contacts (fix 2 above). |
| 2 | Fallback states the next check twice at 640–899, plus a dead band | **Resolved** | split-dark-deals and tablet-dark-deals: the warning and "Next check about 12:28 AM" appear once, the banner is hidden, and the 16:9 capsules fill the slot; e2e at 840. |
| 3 | Home bar lights the wrong segment | **Resolved** | completed is lime and first, "33% CLEARED" sits on its own "Backlog" row, legend keys match; e2e with an uneven backlog. |

**astra's (M2.8)**

| # | Fix | Status | Evidence |
|---|---|---|---|
| 1 | Finish the phone Wishlist editor | **Resolved** | Save, Cancel, Clear and the surface are 44 px on coarse pointers and ≤ 480 px; "tap or drag the cells"; "Target cleared."; $0 reads "Free" (copy nit below); the 390 e2e covers drag, cancel, failed save, save and clear in both themes. |
| 2 | Timeline keyboard and pointer | **Resolved** | 2 px focus outline after Escape; the figure is the boundary; 44×44 ‹ › on touch. A diagonal path can still steal the lock (nit). |
| 3 | One definition of a recent post | **Resolved as specified, with a regression** | Shared rolling cutoff, selected game's own query, no zero verdict on failed coverage, no blank reserve. But the feed's error panel went with it, and refetch errors now hide data (fix 1 above). |
| 4 | Pause all perpetual animation | **Resolved** (one item declined, which I accept) | Pseudo-elements, hidden tabs, glint and the 0×0 ripple are all handled. The cell transitions were kept as deliberate choice 1. |
| 5 | Keep the dollar leader in larger lists, plus Escape | **Resolved** | 30th slot reserved, with "Deepest 29 + biggest saving shown"; document-level Escape tested with focus on `body`. |
| 6 | Seller and verdict at phone width | **Resolved** | Own lines, a 44–48 px steady area, wrapping instead of ellipsis; e2e with Green Man Gaming, Epic Games Store, no target and failed save in dark and light; masthead ≤ 404 px. |

**My M2.8 nits**

| Nit | Status |
|---|---|
| Radar legend key a lime dot | **Resolved.** "○ matched by title" and "• same as Steam" are still text glyphs (not in this fixture). |
| Radar ring labels and ring contrast | **Resolved** (11 px at 0.9; `--control-border` rings) |
| Cells: "Now" off its caret | **Resolved** ("Now · Steam $39.99") |
| Cells: 8 px gap at 640–899 | **Resolved** (20 px) |
| Announcements vs events | **Partly resolved.** Updates says "1 event · 1 announcement"; Home still says "Nothing else in the last 30 days" (page.tsx:244). |
| Radar at 640–899 left-aligned with ~256 px blank | Open (split-dark-state-deals-compared) |
| "Epic Games / Store" wraps | Open |
| Tablet touch: 24 px sector buttons, 16 px dot radius | Open |
| Sector button name flips with state | Open |
| Arrow keys disagree (radar Down = next; timeline Up = next) | Open |
| Cells on phones: lime unexplained | Open (see deliberate choice 2) |
| Two "Target price" controls | Open |
| Timeline "+n" at 9 px | Open |
| Updates states the zero three times | Open (eyebrow, legend, rail) |
| Peak CLS 0.095 on laptop game detail | Open (unchanged) |
| Ripple radial-gradient raster | Open |
| M2.7 carry-overs: phone alert dot, "+N more" at 768–1023 only, no "?" sheet, audit footer | Open |

## Nits (not blocking)
- **"Target Free".** The $0 marker reads "Target Free" and the offline verdict "Offline · your Free target is saved". Use "Free target" for the marker (matching the slider's "Free target") and a lowercase "your free target" mid-sentence.
- **The phone Wishlist outage says it five times.** Showing the phone price line in every state brought back "No live price" above "Prices return when stores respond.", under a "Prices unavailable" eyebrow, above "Couldn't reach the stores just now…" and per-card "Price unavailable" (phone-dark-state-outage-wishlist). Keep "No live price" on the first line and make the second line the useful one, "Your $25.00 target is saved"; the banner below already says why.
- **The diagonal path steals the timeline lock.** `nearest()` accepts any vertical distance within ±14 px of a column. Moving from a blip up and left to "Read patch notes" crosses other columns and moves the lock (the e2e hovers straight onto the link). Use the radar's 70 ms hover intent.
- **Timeline pager glyphs.** ‹ › are 22 px text guillemets, thin and small in their 44 px boxes. Wishlist's picker draws 16 px SVG chevrons with a 1.5 stroke; use the same.
- **The timeline title on touch tablets.**
  - At 768 the pager takes about 100 px beside the title, which truncates to "Helldivers 2 Releases…" (tablet-dark-updates).
  - On coarse pointers, put the pager at the readout's bottom right, level with the 44 px "Show in feed" row (`position: absolute; right: 0; bottom: 0`). The title then gets the full 320 px.
- **Desktop doesn't mark the readout's blip at rest.** Phones ring the selected (latest) blip; fine pointers show "LATEST · 13 DAYS AGO" with nothing on the trace. A 1 px `--signal` ring at rest would link them.
- **Escape does two things on Deals.** With a radar lock set, Escape in the Stores or More filters menu (`closeOnEscape`) or the Track ▾ menu (deal-cards.tsx:712–720) closes the menu and also drops the lock and the card outline, because neither closer calls `preventDefault()`. Have them call it; the radar listener already checks `defaultPrevented`.
- **Tablet number input.** On coarse pointers the price watch's target input is still 28 px tall (`.target-cells-actions input`). Add it to the coarse 44 px list next to Save and Cancel.
- **The 640–899 compositions.** The radar (560 px) and the price watch (520 px) still hug the left of a 792 px column, leaving about 250 px blank at split widths (split-dark-state-deals-compared, split-dark-wishlist-price-watch). Centre the block or let the readout take `minmax(0, 1fr)`.

## Compared with M2.8

| Category | M2.8 | Re-check | Why |
|---|---:|---:|---|
| 1 Value clarity | 9.6 | 9.6 | The leader's dot always exists; Home's bar finally says what its headline says. |
| 2 Visual craft & identity | 9.6 | 9.6 | Legend dot, ring contrast and bar colours fixed. Offset by the unfinished Updates outage frame, the 640–899 compositions and the pager glyphs. |
| 3 Hierarchy | 9.3 | 9.4 | Home, the fallback and "Now · Steam" are fixed. New: the Updates outage message is the quietest thing on its page, and the phone Wishlist outage repeats itself; the triple zero and the unexplained phone lime remain. |
| 4 Interaction & motion | 9.0 | 9.4 | The rest-when-idle promise is kept and tested, the blink is gone, Escape works and the timeline is reachable. The intro lock-on now pops in the default fixture (fix 2); diagonal hover and the arrow-key mismatch remain. |
| 5 Responsive | 9.4 | 9.5 | The phone price watch and the Updates pager are properly designed now, with 20 px at 640–899. Still open: tablet touch sizes (sector buttons, number input), the timeline title at 768, and the left-hugging split compositions. |
| 6 Accessibility | 9.6 | 9.6 | The focus-after-Escape hole astra found is closed, and the pager status is good. Naming nits remain. |
| 7 Trust & honesty | 9.5 | 9.5 | Gains: the header and feed agree and the leader is kept. Offsets: "Recent activity unavailable" no longer says whose news failed (M2.8 said "Steam news didn't load"), and Home and Updates still disagree about the announcement. |
| 8 States & resilience | 9.4 | 8.7 | The Deals fallback is fixed and the Wishlist editor states are excellent. The Updates outage and offline frames regressed to an empty main column, a failed refetch now hides loaded posts, and CLS rose on those frames (fix 1). |

**Bottom line.** This round did what it set out to do, and the tests are the best the project has had: they measure pause states, phase, touch sizes and height stability rather than just presence. The build misses the floor only because two fixes had side effects:
- the Updates error handling threw away the panel it should have kept;
- the intro-done marker fires 440 ms too early.

Fix 1 is about 40 lines (a panel, a masthead variant, and `data` instead of `!isError`); fix 2 is 10. Both come with tests that would have caught them.
