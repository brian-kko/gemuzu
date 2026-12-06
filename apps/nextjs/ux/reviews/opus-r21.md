# Opus review: round 21

SCORE: 9.5/10 (9.53 weighted, no gate fails)
Categories: 1 9.6 · 2 9.5 · 3 9.5 · 4 9.3 · 5 9.5 · 6 9.5 · 7 9.7 · 8 9.6

(Weighted: 1.44 + 1.90 + 1.425 + 0.93 + 0.95 + 0.95 + 0.97 + 0.96 = 9.525. Round 20 was 9.51.)

**This build holds 9.5 from me.** Round 21 changes no layout. It closes astra's five round-20 items, which were all about what Gemuzu says when its data is incomplete or retained. I checked each one in the diff (`23f9874`, `968def0`), the new tests and the captures. All five are resolved. Four have a regression test. The fifth, the no-target offline caption, has neither a test nor a capture (nit below). Trust and States each go up 0.1. Every other category stays where it was, because no visual, motion or responsive code changed. I compared the phone, split, laptop and desktop captures in dark and light against round 20 and found no regressions.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - The chart's low is now qualified whenever it is retained: `retained = offline || (unavailable && !current)` switches both the caption and the marker's aria-label to "Previously recorded low $X · <date>" (price-chart.tsx:829–833, 1076–1082). The e2e test "going offline qualifies the chart's low" takes a warm page with drawable history offline and asserts "Previously recorded low $17.99" with no "Lowest ever".
  - The saved-catalog captures are unchanged: dated eyebrow, "saved" capsules, no Steam column and no "save $X" (desktop-dark-state-deals-saved).
  - The Wishlist card low reads "Lowest recorded $6.24 · saved Oct 29" (desktop-dark-wishlist y≈742). With CheapShark answering 429 there is no "Lowest ever" anywhere in the replay.
- **a11y P:**
  - 0 serious or critical axe findings across 124 captures, and heading structure passes.
  - 25/25 keyboard focus stops show a visible indicator.
  - Add game opens focused and closes on Escape (791 ms desktop, 792 ms phone).
  - The outage/offline target caption now carries the amount as screen-reader text ("Your target $25.00 · Helldivers 2"). The plot is aria-hidden when there are no observations, so before this the amount was missing for screen-reader users.
- **layout P:** 0 overflow, 0 clipped text, 0 broken images and no chart collisions.
- **stability P:**
  - Worst CLS is 0.091 (desktop empty Library, unchanged). phone-dark-wishlist is 0.
  - Console and request errors appear only in the simulated outage and offline captures.
  - Replay: 29 responses, 0 missing, 0 live.
- **states P:**
  - A failed configured history read now throws "Price history unavailable" (price-history.ts:111–113), so the client shows "Price history unavailable · Retry history". An unconfigured store or `PRICE_HISTORY=off` still returns an honest empty history. The API test covers all three cases.
  - Deals schedules the check its banner announces even with no offers (`refetchInterval` falls back to `otherStoresRetryAt + 2 s`). The e2e test makes 0 requests before the deadline and exactly 1 after it.
  - Offline with no target, the chart says "Reconnect to see price history" instead of drawing a bare frame.
- **touch P:** 0 phone targets under 44 px.

## Previous blocking fixes: resolved / partial / not

**astra, round 20**

| Fix | Status | Round-21 evidence |
|---|---|---|
| **1**: offline "Lowest ever" on retained history | **Resolved** | The caption and the marker both read "Previously recorded low …" when offline or without a current check. The e2e test covers a warm online → offline transition with the line still drawn (`/\b[HLV]\s/`). The source attribution is dropped in this branch (nit). |
| **2**: Steam title search says "7 games on sale" | **Resolved** | A query now gives "N search results" and the banner reads "Showing Steam search results." Specials keep "N games on sale" (desktop-dark-deals y≈175, "9 games on sale"). The e2e test at 1024 px uses three full-price matches and asserts no "on sale". |
| **3**: a failed history read looked like an empty history | **Resolved** | A configured read now throws. `!db` and `PRICE_HISTORY=off` return empty. The API test covers unconfigured, failing and off. The existing e2e test covers Retry history keeping the current price. |
| **4**: the announced next check never ran | **Resolved** | `dealsExpiryOptions.refetchInterval` returns `min(base, resume + 2 s)`, or `resume + 2 s` when base is `false`. Once the deadline passes it returns base again, so there is no refetch loop. The e2e test fast-forwards with a fake clock: 0 requests before the deadline, 1 after. |
| **5**: offline chart with no target shows only "Hades" | **Resolved (untested)** | The status reads "Reconnect to see price history" when `target === undefined`. The sr-only target amount is asserted in both offline e2e tests. The no-target branch has no e2e test and no audit capture, since every offline Wishlist capture has saved targets. |
| Fixture: strip vs Hades $9.99 under its $10 target | **Not addressed** | split/desktop-dark-state-deals-compared still say "Nothing on your wishlist is at a price worth buying yet" over a Hades card at $9.99 marked "♥ On your wishlist" (desktop y≈545–1345). This is now carried for two rounds by both reviewers. |

**Opus, round 20:** I had no blocking fixes. Everything on my KEEP list is intact in the captures: card tails of about 24 px on phone Wishlist, the equal "♥ Wishlisted | I own this" split, deck prices on one line, "0 at Steam / other stores paused", the saved catalog and the Steam fallback.

## What improved
- **Retained data now says it is retained.** Offline, a player sees what Gemuzu last read ("Previously recorded low"), not a live claim. This is the distinction PLAN.md §0 depends on: Steam can't tell you how a price compares with history, and Gemuzu is now careful about when it can either.
- **A promise on screen is now kept.** "Next check about 4:01 PM" (desktop-dark-state-deals-no-results) is backed by a scheduled refetch. Before, an idle tab with zero results never asked again.
- **The search status counts what it shows.** A Steam title search is no longer described as a sale.
- **Failures are no longer hidden as emptiness.** A history read that failed now offers Retry history. That brings the Wishlist chart's error state up to the standard of the rest of the outage design.

## BLOCKING FIXES

None. Every gate passes, all five of astra's round-20 items are resolved in code and four of them are tested, and nothing regressed. The items below are polish. Two of them have now been carried by both reviewers, and they should be cleared before the next round so the evidence stops contradicting itself.

## KEEP
- **Chart honesty:**
  - "Previously recorded low" offline and without a current check (caption and marker);
  - "Lowest ever … (CheapShark)" only with a current check;
  - the sr-only target amount;
  - "Reconnect to see price history" with no target;
  - the target line drawn across an empty frame.
- **History states:** failed configured read → "Price history unavailable · Retry history" with the current price kept; an unconfigured store or `PRICE_HISTORY=off` → an empty history, not an error.
- **Deals scheduling:** the announced next check runs even with zero offers; no requests before the deadline; no loop after it.
- **Search wording:** "Steam prices / N search results / Showing Steam search results." for queries; "Steam sales / N games on sale / Showing Steam's current sales." for specials.
- **Everything on the round-20 KEEP list:**
  - phone Wishlist cards sized to content, with loading skeletons that match a live card;
  - the deck's equal action split, prices on one line, "Beats Steam" tags and "Steam $X save $Y";
  - the Home "0 at Steam / other stores paused" tile;
  - the saved catalog's dating;
  - pause honesty, with one Try again only when it can work;
  - the Steam fallback masthead;
  - the compared ledger and its light theme;
  - Barlow Condensed and Plex Mono, the olive/lime palette, reduced motion, 32–34 ms target-edit feedback and 44 px phone targets.

## Nitpicks (not blocking)
- **The compared fixture still contradicts itself (second round).** Hades is $9.99 at GameBillet under its $10.00 target, and the strip says nothing on the wishlist is worth buying (desktop-dark-state-deals-compared y≈595 vs 1195).
  - **Fix:** key the `getGamePrices` stub by app ID from `deal-fixtures.ts` so Hades returns $9.99. Assert "Hades · $9.99 at GameBillet · under your $10 target" in that capture.
  - This is the only place the audit would show the strip's happy path, which is the most Gemuzu-specific moment on the page.
- **The no-target offline caption has no test.** Add an e2e test: clear Helldivers' target, go offline, and expect `.price-chart` to contain "Reconnect to see price history" with no "Your target". Alternatively, add a `phone-dark-state-offline-wishlist-no-target` capture.
- **The retained low drops its source.** "Previously recorded low $17.99 · Nov 2026" loses "(CheapShark)". Category 7 asks that every number say where it came from. Use "Previously recorded low $17.99 · Nov 2026 (CheapShark)", and the same in the marker label.
- **A history failure also drops the CheapShark low.** `getPriceHistory` uses `Promise.all`, so a database error rejects the whole route and the CheapShark `allTimeLow` read is discarded with it (backlog.ts:228).
  - **Fix:** return `{ allTimeLow, historyError: true }` from a caught history read, or split the two, so the low and the Retry history control can appear together.
  - This is low impact: the card's dated low still shows.
- **The compact Track button hides wishlist state** (carried). The Hades row on phone shows the same outline bookmark as un-wishlisted rows (phone-light-state-deals-compared y≈1553). Fill it with `currentColor` in `--signal` when `existing`, and use the aria-label "Hades is on your wishlist, tracking options".
- **The phone date still breaks** (carried): "saved Oct / 29" on the Helldivers card (phone-dark-wishlist y≈1337–1356). Join it with U+00A0 in `lowQualifier`.
- **The lone target track reads as progress** (carried): offline and outage cards fill olive to a 50% tick (phone-dark-state-offline-wishlist y≈952, 1328; desktop-dark-state-outage-wishlist y≈748). With no price, draw the tick on an unfilled track.
- **Smaller carried items** (all from round 20):
  - The radar caption repeats the eyebrow ("6 beat Steam / 6 of 9 compared").
  - The saved masthead band is about 100 px tall.
  - The saved sort has no "No Steam match" divider before the Find rows.
  - The free capsule reads "−100% saved".
  - The uncompared art placeholder looks like a broken image.
  - The outage game page has about 330 px of blank.
  - Game detail says "Steam price / $17.99 at Steam".
- **Code tidiness** (not UX): in deals/page.tsx:118 the JSDoc "Wishlist games with a fresh price, best buys first." now sits on `interface DealsPage`. The comment "A title search returns full-price matches too." appears twice (lines 1003 and 1008). "The toolbar has the check time; once is enough." now sits above the count line it no longer describes.
- **Verification note:** the round-21 note reports e2e at 189/190 with "one known parallel-load flake" but doesn't name the test. Name it in COUNCIL.md, so a flake in one of the five new tests (fake clock and `navigator.onLine` overrides) can't hide behind that label.
- **Interaction ambition (category 4, carried):** this is still the only category under 9.5. A deck-card lift (`translateY(-2px)`, 150 ms) and a lime opacity flash when "♥ Wishlisted" appears would acknowledge wishlisting on Deals the way target edits are acknowledged on Wishlist.
