# Opus review: round 28

SCORE: 9.5/10 (9.52 weighted, no gate fails)
Categories: 1 9.6 · 2 9.5 · 3 9.5 · 4 9.4 · 5 9.4 · 6 9.6 · 7 9.5 · 8 9.6

(Weighted: 1.44 + 1.90 + 1.425 + 0.94 + 0.94 + 0.96 + 0.95 + 0.96 = 9.515. Round 27 was 9.44.)

Reviewed `e9b59e7` (`main`; round 28 is PR #23's last commit `eada938`) against my round 27 (`3950201`). Same method as round 27:
- the diff `3950201..eada938` (deals/page.tsx, page.tsx, deals.css, deal-cards.tsx, navbar.tsx, the new picker-menus.ts, price-ui.tsx, validators price-history.ts) and the new e2e assertions in smoke.spec.ts;
- the 2026-12-08 audit of this code (124 captures, 96 interaction checks, cheapshark-429 replay with 29 responses, 0 missing and 0 live, `PRICE_HISTORY=off`);
- the captures cited by my round-27 blockers, re-read at 768 / 840 / 1024 / 1440 and on phone.

**This round reaches 9.5.** All three round-27 blockers are fixed at the cause. The captures show each one, and each has an e2e test that fails on the old code. I found nothing new that a player would hit as a defect. What's left is copy and spacing polish (nits below), plus the items already slated for redesign. The rubric calibration defines 9.5 as "only nitpicks remain", and that is where this build is.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - The changes don't touch the price claims. "Lowest ever · $6.99 above your target" on Helldivers 2 still comes from the compared fixture's live-shaped CheapShark read.
  - `allTimeLow.checkedAt` is now required (`packages/validators/src/price-history.ts:26`). A timestamp-less low can no longer skip the 5-minute expiry. The e2e fixtures stamp it from the page's clock (`historyLowCheckedAt`).
  - Home no longer says "Nothing else in the last 30 days" while Updates has a patch from those 30 days (blocker 3 below).
- **a11y P:**
  - 0 serious or critical axe findings across 124 captures, and heading structure passes.
  - 25/25 focus stops show an indicator.
  - Add game opens focused and closes on Escape (785 ms desktop, 787 ms phone).
  - The tracked-row heart is `aria-hidden`. The button keeps its accessible name, "Helldivers 2 is on your wishlist, tracking options", which the new test asserts.
- **layout P:**
  - 0 overflow, 0 clipped text, 0 broken images and no chart collisions.
  - The strip `ul` no longer scrolls at 768–1023 (`overflow-x: visible`). The e2e test asserts `scrollWidth − clientWidth ≤ 1` and checks every visible strip price's right edge against the strip at 768, 840 and 1000.
- **stability P:**
  - Every new-state capture has CLS 0 (all `*-state-deals-compared`, desktop-dark-dashboard 0.002, phone-dark-dashboard 0).
  - Worst CLS is still 0.091 (desktop empty Library, unchanged).
  - Console errors appear only in the simulated outage and offline captures.
- **states P:** the empty-digest branch still names wishlist patches. The non-empty branch now names the posts it leaves out, too.
- **touch P:** 0 phone targets under 44 px.

## Round-27 blocking fixes: resolved / partial / not

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | At 768–1023 px the strip hides the price of the game that meets its target | **Resolved** | See below. |
| 2 | On the desktop and laptop ledger, a wishlisted game looks untracked | **Resolved** | See below. |
| 3 | Home says "Nothing else in the last 30 days" while Updates has a patch | **Resolved** | See below. |

**1. The wishlist strip at 768–1023 px.**
- **Ordering.** Alerts are sorted TARGET_MET → ALL_TIME_LOW → the rest before the slice (deals/page.tsx:181–185). Hades now leads at every width.
- **Layout.** At 768–1023 the CSS sets `grid-auto-columns: minmax(0, 1fr)`, an li of `56px minmax(0, 1fr) auto`, a 1-line meta, and hides items from the third on, which a "+N more on" span in the heading link names instead (deals.css:1160–1181).
- **Captures:**
  - tablet-dark-state-deals-compared (768): "Hades / $0.01 under target / **$9.99** at GameBillet ↗" (y≈470–510). Helldivers 2's "$31.99 at Fanatical ↗" ends at x≈722, inside the strip's right edge at x≈743.
  - split-dark-state-deals-compared (840): "$9.99 at GameBillet ↗" is whole (y≈462–500), and "$31.99" ends at x≈795, inside the strip's edge at x≈815.
  - laptop (1024) and desktop (1440): Hades first, with the full "$6.99 above your target" on Helldivers 2.
- **Tests:** e2e asserts Hades first and the fit at 768, 840 and 1000.

**2. Tracked rows on the ledger.**
- **The label.** `DealActions` renders "♥ Wishlisted" (heart in `--signal`, `aria-hidden`) or "In library" in place of "Track" (deal-cards.tsx:782–798). The 1024–1279 grid is now `120px minmax(0,1fr) 80px 116px 96px 216px` (deals.css:565).
- **Captures:**
  - laptop-dark-state-deals-compared, Helldivers 2 row (y≈1492–1536): "♥ Wishlisted ▾" beside Buy; Hollow Knight keeps "Track ▾".
  - desktop-dark and desktop-light-state-deals-compared, y≈1513: the same. The heart reads lime on dark and olive on light.
  - The 1024 Steam column still holds "$14.99 / $39.99" without crowding, and the title column is unchanged.
- **Tests:** e2e checks the label and that every span stays inside the button at 1024, 1280 and 1440.

**3. Home's What changed.**
- **The rule.** `more` counts every recent non-general post that isn't shown: wishlist patches, extra posts per game, and posts beyond the 4-card cap. The link reads "N more patch note(s) / event(s) / update(s) on Updates". "Nothing else in the last 30 days" now appears only when `more` is 0 (page.tsx:209–249).
- **Captures:**
  - desktop-dark-dashboard y≈996: "1 more patch note on Updates" under the Helldivers 2 event.
  - phone-dark-dashboard y≈1538: the same.
  - Both match Updates' "1 patch in the last 30 days" (Helldivers 2 7.2.3, Nov 11).
- **Bonus.** The old code also said nothing when four cards were shown and more existed. That case now gets the link as well.
- **Tests:** a dedicated e2e test feeds a recent event and a recent patch per game.

**Round-27 nits that landed:**
- **Sign in menu:** closes on Escape and outside click on every page. `usePickerMenus` is mounted in `Navbar` (picker-menus.ts, navbar.tsx:98), and `closeOnEscape` is on `details.sign-in-picker`.
- **`checkedAt`:** required, as above.
- **"saved Oct 29":** now one unit with U+00A0 (price-ui.tsx:662–665).

**Not done (mine, non-blocking, carried to nits):**
- "Price history unavailable" wording
- phone bottom whitespace
- 11 px nav badges
- phone alert-dot placement
- keyboard-shortcut discoverability

## What improved
- **The strip now leads with what it promises.** "Worth buying from your wishlist" opens on the game that hit its target, with its price, at every width. At split widths it fits two games instead of hiding a scroll.
- **One vocabulary for tracked games.** Deck cards say "♥ On your wishlist" / "♥ Wishlisted", and ledger rows say "♥ Wishlisted ▾" / "In library ▾". A player scanning the ledger no longer has to cross-check the strip to know what they already track.
- **The digest keeps its promise.** "1 more patch note on Updates" turns a false "nothing else" into a lead to the page that has it. This is the PLAN.md §0 reason for Home's digest.

## BLOCKING FIXES

None.

## KEEP
- **Round 28:**
  - target-hit-first ordering in the strip;
  - two fitted columns at 768–1023 with the overflow named in the heading link, not scrolled;
  - "♥ Wishlisted ▾" / "In library ▾" on ledger rows with an unchanged accessible name;
  - the digest's "N more … on Updates" and the e2e tests that pin all three.
- **Everything on the round-27 KEEP list:**
  - Chart honesty: per-game "Previously recorded low … (CheapShark)" qualification, "Lowest ever" only with a current check, Retry history keeping the series, one automatic re-read per offer check.
  - Deals: "Free" and "Get free", store-initial art, the filled lime bookmark on compact rows, the "Stores · Steam" fallback pill, the announced next check, the search-result wording.
  - Nav: the Wishlist badge counting games, plus its alert dot with an sr-only count.
  - Wishlist: "Save target" and the fast target-edit acknowledgement (26 ms desktop, 22 ms phone).
  - Home: "0 at Steam / other stores paused" and "Spent on unplayed".
  - Game detail: Read more, the outage illustration, and Launch only for owned Steam games.
  - Barlow Condensed and Plex Mono; the olive/lime palette and light theme; reduced motion; 44 px phone targets.

## Nitpicks (not blocking)
- **"+N more on Wishlist" can undercount.** `live` is `alerts…slice(0, 3)`, so `live.length - 2` is never more than 1. With 5 wishlist hits at 768–1023, the link says "+1 more" while 3 are hidden. Use `alerts.length - 2` (deals/page.tsx:216). At ≥1024 the strip shows 3 and never names a 4th; the same count could read "+N more on Wishlist" there when `alerts.length > 3`. The audit doesn't catch this because its fixtures have only 2 hits.
- **The strip meta truncates at split widths.**
  - What shows: "Lowest ever · $6.99 above…" at 768 and "…$6.99 above your…" at 840 (y≈505 / 492).
  - Why: the strip already shortens "under your target" to "under target" but not the "above your target" case.
  - Fix: add `.replace("above your target", "over target")`. At 768 also drop the "Lowest ever · " prefix when the target gap is present, or let the meta take 2 lines there (the row is 56 px, which fits two 16 px lines).
- **"♥ Wishlisted ▾" is tight in its button at ≥1280.** The label nearly fills the ~112 px track button (desktop-dark-state-deals-compared, x≈1186–1294). That leaves about 4 px of inline space, against about 16 px around "Buy ↗" beside it. The e2e check confirms it fits, not that it breathes. Use a ~232 px actions column at ≥1280 (152 → 140 px Steam column, which only holds "Steam $39.99"), or shrink the heart's trailing space.
- **Two wordings for the same state on one page.** At ≥1024 the deck card says "♥ On your wishlist" and the ledger says "♥ Wishlisted". Tablet deck cards already say "Wishlisted". Consider one word everywhere at ≥1024 too.
- **Carried from round 27:**
  - "Price history unavailable" next to "Lowest ever $17.99 (CheapShark)" still reads as a contradiction. Use "Gemuzu's price snapshots didn't load · Retry history".
  - Phone pages end with about 150–170 px of empty space above the tab bar (phone-dark-dashboard y≈1870–2040). Use `padding-bottom: calc(72px + env(safe-area-inset-bottom))`.
  - Phone nav badges are 11 px (2 tiny-text hits per phone capture). 12 px clears the metric.
  - The phone Wishlist alert dot sits left of the heart while the count sits right. Put both top-right.
  - Category 4: a "?" hint listing "/" and Esc would make shortcuts discoverable.
- **Slated for redesign, so no fixes spent here:**
  - the Home and Updates card decks;
  - the Wishlist chart masthead (the one-point instrument at 390 is still my priority in that redesign);
  - the logo.
