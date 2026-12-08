# Opus review: round 27

SCORE: 9.4/10 (9.44 weighted, no gate fails)
Categories: 1 9.6 · 2 9.5 · 3 9.2 · 4 9.4 · 5 9.2 · 6 9.6 · 7 9.4 · 8 9.6

(Weighted: 1.44 + 1.90 + 1.38 + 0.94 + 0.92 + 0.96 + 0.94 + 0.96 = 9.44. Round 21 was 9.53.)

Reviewed `3950201` (`feat/ui-council-19`, PR #23 on `6ea1dc1`) against my round 21 (`0f2a952`). I used the 2026-12-08 audit (124 captures, 96 interaction checks, cheapshark-429 replay, `PRICE_HISTORY=off`), the diff since round 21 and the e2e specs for the new behaviour.

**This round drops from 9.5 to 9.4.** It is not a regression in the code that changed. Rounds 22–27 are good work:
- my whole round-21 polish list landed;
- the Gemini quick wins are restrained and correct;
- astra's chart-honesty items are now precise down to the CheapShark read time.

Round 22 also fixed the compared fixture, so the Deals wishlist strip now finally shows its happy path in the audit. That capture exposes three things a player would hit, and none of them were visible before:
- At 768–1023 px the strip hides the price of the one game that meets its target.
- The desktop ledger doesn't show that a row's game is already on your wishlist.
- Home tells you nothing else changed while Updates lists a patch from the same 30 days.

Each fix is small. The rubric calibration defines 9.5 as "only nitpicks remain", and these three are not nitpicks.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - The chart's low is qualified per charted game. "Previously recorded low $X · <month> (CheapShark)" appears in the caption and the marker in these cases:
    - offline;
    - no current check;
    - a failed refresh;
    - stale history, including CheapShark's own `allTimeLow.checkedAt` older than 5 minutes;
    - a current offer below the recorded low.
    (price-chart.tsx:1026–1031, 1163–1168.)
  - The automatic re-read runs once per offer check per game (`reread` Map, price-chart.tsx:224–243). The e2e test asserts one read per game across A→B→A.
  - Saved catalog lows still read "Lowest recorded $6.24 · saved Oct 29" (phone-dark-wishlist y≈918–941), with no "Lowest ever" in the replay.
  - The compared fixture's "Lowest ever" on Helldivers 2 comes from a live-shaped CheapShark fixture with `historicalLow = current` (deal-fixtures.ts). That is legitimate for that scenario.
  - **astra r26 item 1 (not adopted by the owner):** I agree with the owner. With `historyUnavailable: true` and a fresh CheapShark low, "Lowest ever $17.99 (CheapShark)" is a live history claim from CheapShark's own record. What failed is Gemuzu's snapshot series, not CheapShark's low. It is source-attributed and passes the gate. The copy beside it still reads as a contradiction; see the nits.
- **a11y P:**
  - 0 serious or critical axe findings across 124 captures, and heading structure passes.
  - 25/25 focus stops show an indicator.
  - Add game opens focused and closes on Escape (786 ms desktop, 787 ms phone).
  - The new Wishlist alert dot carries sr-only ", N price alerts" (navbar.tsx). The light `--subtle` is now 4.74:1.
- **layout P:**
  - 0 overflow, 0 clipped text (automated), 0 broken images and no chart collisions.
  - The strip cut-off in blocking fix 1 is inside an `overflow-x: auto` scroller, so the content can be reached and the gate passes. It is still a visible defect.
- **stability P:**
  - Worst CLS is 0.091 (desktop empty Library, unchanged), and phone-dark-wishlist is 0.
  - Console errors appear only in the outage and offline captures.
  - Replay: 31 responses, 0 missing, 0 live.
- **states P:**
  - "Couldn't refresh price history · Retry history" keeps the series.
  - The outage game page now shows an illustration and "Patch notes and events load when Steam responds."
  - The no-price target track is unfilled (desktop-dark-state-outage-wishlist y≈748; phone-dark-state-offline-wishlist y≈951, 1328).
  - The no-target offline caption now has its test (smoke.spec.ts:6496).
- **touch P:** 0 phone targets under 44 px.

## Previous blocking fixes and polish: resolved / partial / not

**Opus round 21 (no blockers; polish list, shipped in r22):**

| Item | Status | Evidence |
|---|---|---|
| Compared fixture contradicts itself | **Resolved** | The strip shows "Hades $9.99 at GameBillet · $0.01 under target" over the Hades card (desktop-dark-state-deals-compared y≈585–607). An e2e test covers it at 1440. |
| No-target offline caption untested | **Resolved** | smoke.spec.ts:6496 expects "Reconnect to see price history" and no "Your target". |
| Retained low drops its source | **Resolved** | "Previously recorded low … (CheapShark)" in both the caption and the marker. |
| History failure drops the CheapShark low | **Resolved** | `historyUnavailable` keeps the low beside Retry history (e2e at smoke.spec.ts:6500). |
| Compact Track hides wishlist state | **Resolved on phone/tablet only** | Filled lime bookmark on Hades and Helldivers (phone-dark-state-deals-compared y≈1610, 1933; tablet y≈1445). **The ≥1024 labelled button still doesn't show it** (blocking fix 2). |
| Phone date breaks | **Partial** | The date no longer splits ("Oct 29" stays together), but "saved" and the date still separate: "$25.57 · saved / Oct 29" (phone-dark-wishlist y≈1337–1356). |
| Lone target track reads as progress | **Resolved** | Unfilled track with a tick. |
| Radar caption repeats eyebrow; free capsule; game detail "Steam" twice | **Resolved** | The radar legend reads "3 can't compare"; "Free" in the Offer column; game detail reads "Steam price $17.99 / Lowest recorded …". |
| Deck lift and wishlist flash | **Resolved** | 150 ms `translateY` under `pointer: fine` and no reduced motion (deals.css:1519+). |
| Name the e2e flake | **Resolved** | COUNCIL.md names "compact masthead decks clear the heading and wrapped navigation". |

**astra r22–r26:** all verified in code. The r26 item 1 was not adopted; I agree with that call (see honesty above). astra's `checkedAt`-optional nitpick is still open; I agree it should be required (nits).

## What improved
- **The chart is now exact about what it knows.** Every way the low can be retained (offline, stale, failed, aged CheapShark read, offer below the recorded low) gets the same wording in the caption and the marker, and the re-read can't loop.
- **Quiet trust fixes on Deals.** "Free" instead of "−100% saved". Store initials instead of a broken-looking placeholder. A filled bookmark for tracked games on compact rows. "Stores · Steam" in the fallback, as wide as the picker it replaces.
- **Better small interactions.**
  - Track options close on Escape and outside click.
  - The patch reader tabs move with the arrow keys.
  - Game descriptions get Read more (desktop-dark-game-owned y≈388).
  - Deck cards lift under the pointer.
  - The Wishlist badge no longer jumps from a game count to an alert count.
- **Home spending speaks gamer.** "Spent on unplayed $39.99 · across 1 unplayed game" (desktop-dark-dashboard y≈1064–1127) is the backlog-guilt number Steam will never show you.

## BLOCKING FIXES

1. **At 768–1023 px the wishlist strip hides the price of the game that meets its target.**
   - **Where it shows:**
     - tablet-dark-state-deals-compared (768): the Hades row shows "Hades / $0.01 under target" with **no price at all** (y≈470–510). "$9.99 at GameBillet" is past the right edge.
     - split-dark-state-deals-compared (840): it is cut mid-glyph to "**$9.**" and "**at GameBille**" at x≈795 (y≈470–495).
   - **Cause:** at `768px <= width < 1024px`, `.deals-page .wishlist-strip ul` uses `grid-auto-columns: minmax(380px, 1fr)` with `overflow-x: auto` (deals.css:1150). Two items need about 772 px but the card has about 680 px. There is no scroll affordance, and headless and macOS overlay scrollbars show none.
   - **It also leads with the wrong game.** Helldivers 2 ("Lowest ever · $6.99 above your target") comes before Hades, the one that actually meets its target. So the target hit is exactly the item that gets cut.
   - **Fix:**
     - At that band, use `grid-auto-columns: minmax(0, 1fr)` when there are ≤ 2 items (two columns of about 330 px).
     - Set the li to `56px minmax(0, 1fr) auto`. The title already truncates, and the meta clamps to 1 line.
     - With 3 items, show 2 and a "+1 on your wishlist" link rather than a hidden scroll.
     - Order `alerts` as TARGET_MET first, then ALL_TIME_LOW, then by saving.
     - Extend the existing strip e2e test to 840 px: assert the "$9.99" element's `getBoundingClientRect().right` ≤ the strip's right edge, and that Hades is first.

2. **On the desktop and laptop ledger, a wishlisted game looks untracked.**
   - **Where it shows:** desktop-dark-state-deals-compared, Helldivers 2 row: the Track button (x 1184–1296, y 1492–1536) reads "Track ▾", the same as Hollow Knight's untracked row (y 1424–1468). The strip 900 px above lists Helldivers 2 as on your wishlist. The same happens in laptop-dark-state-deals-compared (y≈1513) and desktop-light (y≈1513).
   - **Cause:** at ≥1024 the label is shown and `.deal-track-icon` is `display: none` (deals.css:535). The `data-tracked` state is visible only on the compact bookmark. The deck cards say "♥ On your wishlist", so the same page uses two different vocabularies.
   - **Fix:** when `data-tracked="wishlist"`, render the label "♥ Wishlisted ▾" with the heart in `--signal`. When it is `"owned"`, render "In library ▾". The aria-label is already correct.

3. **Home says "Nothing else in the last 30 days" when Updates has a patch from those 30 days.**
   - **Where it shows:**
     - desktop-dark-dashboard y≈996 and phone-dark-dashboard y≈1538 show the Helldivers 2 event (Dec 1), then "Nothing else in the last 30 days."
     - desktop-dark-updates and phone-dark-updates open with "1 patch in the last 30 days": Helldivers 2 "Devoid of Liberty: 7.2.3", Nov 11.
   - **Cause:** in page.tsx:216–225 the non-empty branch ignores `wishlistPatches`, which only the empty branch reports. It also ignores posts dropped by the one-per-game rule.
   - **Why it matters:** this sentence is the digest's whole promise (PLAN.md §0, "one digest of what changed").
   - **Fix:** count `recent` patch and event posts not shown (wishlist patches plus extra posts per game). If that count is above 0, render "1 more patch note on Updates" (pluralised) as the link. Keep "Nothing else in the last 30 days." only when the count is 0. Add an e2e test with an owned-game event and a wishlist-game patch inside 30 days.

## KEEP
- **Chart honesty (rounds 22–27):**
  - The per-game qualification: offline, no current check, failed refresh, stale history, CheapShark `checkedAt` older than 5 minutes, or an offer below the low → "Previously recorded low … (CheapShark)" in the caption and the marker.
  - "Lowest ever … (CheapShark)" only with a current check.
  - "Couldn't refresh price history · Retry history" keeping the series.
  - The CheapShark low kept beside "Price history unavailable".
  - One automatic re-read per offer check per game.
  - The sr-only target amount, and "Reconnect to see price history" with no target.
- **Deals:**
  - the compared fixture's consistent strip;
  - "Free" capsule and "Get free";
  - store-initial art for uncompared offers;
  - the filled lime bookmark for tracked games on compact rows;
  - the "Stores · Steam" fallback pill at picker width (768 CLS 0);
  - the announced next check that actually runs;
  - the search wording ("N search results" against "N games on sale").
- **Nav:**
  - the Wishlist badge always counts games, with the alert dot and its sr-only count;
  - the opaque phone tab bar;
  - Sign in names its provider(s).
- **Wishlist:** "Save target", Track Escape/outside close, 24 ms (desktop) and 17 ms (phone) target-edit acknowledgement, and the unfilled no-price track.
- **Home:** "0 at Steam / other stores paused", "Spent on unplayed … across N unplayed game", and the sample banner with Clear / Keep / Add.
- **Game detail:** Read more on long descriptions, the outage illustration with its sentence, no "Steam" twice, and Launch only for owned Steam games (hidden on phone, desktop-dark-game-owned y≈344).
- **Everything on the round-21 KEEP list:**
  - Barlow Condensed and Plex Mono (verified in 40+ interaction checks);
  - the olive/lime palette and light theme;
  - reduced motion;
  - 44 px phone targets;
  - phone Wishlist cards sized to content;
  - the deck's equal action split and "Beats Steam" tags;
  - the saved catalog's dating.

## Nitpicks (not blocking)
- **"Price history unavailable" next to "Lowest ever $17.99 (CheapShark)" reads as a contradiction**, even though it is honest. Say whose history failed: "Gemuzu's price snapshots didn't load · Retry history". The CheapShark line then reads as the other source.
- **Make `allTimeLow.checkedAt` required** in `packages/validators/src/price-history.ts:25` (agreeing with astra). Today a timestamp-less low skips expiry, and the standard e2e fixtures can omit it.
- **"saved" still separates from its date** on phone: "$25.57 · saved / Oct 29" (phone-dark-wishlist and phone-light-wishlist y≈1337–1356). In `lowQualifier`, join "saved" and the date with U+00A0 as well (`saved ${date}`). Then the whole qualifier wraps as one unit.
- **The Sign in menu only closes on Escape or outside click on /deals.** `usePickerMenus` (deals/page.tsx:307) is mounted only there, and the navbar's `details.sign-in-picker` appears on every page. Move the hook into the navbar or layout. This is only visible when Google sign-in is configured.
- **Phone pages end with about 150–170 px of empty space above the tab bar** (phone-dark-dashboard y≈1870–2040; phone-dark-deals y≈2040–2210). The tab bar needs about 64 px plus the safe area, so trim `padding-bottom` to `calc(72px + env(safe-area-inset-bottom))`.
- **Phone nav badge counts are 11 px**, which the audit counts as tiny text (2 per phone capture, nav-count in styles.css:2072). They are legible as corner badges, but 12 px would clear the metric.
- **The phone Wishlist alert dot sits to the left of the heart while the count sits to the right** (phone-dark-state-deals-compared y≈2528). Put both on the icon's top-right, with the dot inset into the badge's corner.
- **Slated for replacement, so no fixes spent here:**
  - The Wishlist chart masthead with one point ("1 price observed · the line starts on the second day") still reads as an empty instrument at 390 (phone-dark-wishlist y≈340–420).
  - The Home and Updates card decks repeat the Library widget.
  - I'd prioritise the Wishlist masthead in the redesign: it is the first thing on the page most tied to Gemuzu's reason to exist.
- **Interaction (category 4):** now 9.4 with the lift and flash. A keyboard-shortcut hint beyond the "/" on Add game (e.g. "?" listing / and Esc) would make shortcuts discoverable, which the rubric asks for.
