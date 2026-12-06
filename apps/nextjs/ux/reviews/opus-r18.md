# Opus review: round 18

SCORE: 9.4/10 (9.41 weighted, no gate fails)
Categories: 1 9.4 · 2 9.4 · 3 9.4 · 4 9.3 · 5 9.4 · 6 9.5 · 7 9.5 · 8 9.4

(Weighted: 1.41 + 1.88 + 1.41 + 0.93 + 0.94 + 0.95 + 0.95 + 0.94 = 9.41. Round 17 was 9.33.)

Round 18 fully landed three of my four round-17 fixes:
- **Game detail** tells you when the next check is, with no retry that can't work.
- **Phone Deals** rows lead with the offer price.
- **The desktop Steam fallback masthead** now says each thing once and has something to look at.

The fourth fix, the outage and offline Wishlist, is half done. The chart now draws the saved target and the duplicate toast is gone. But the card fix added a wrapping bug and left the blank space it was meant to remove.

The other thing between this build and 9.5 is the **saved catalog**, the one Deals state that hasn't had a design pass yet. Its masthead is now the hollowest on the site, and on phones it doesn't mention the saved state at all.

Neither problem fails a gate. Both show up in captures a reviewer is asked to open.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - "save $X" appears only on compared rows (desktop-dark-state-deals-compared y≈930, 1242, 1445; phone y≈913, 1118, 1688).
  - Every saved row is tagged "SAVED OCT 29" and uses "Check price at …" (desktop-dark-state-deals-saved y≈872–1240).
  - The fallback capsules show live Steam discounts from the same read the status block dates ("checked just now").
  - Game detail shows "Lowest recorded $17.99 · saved Oct 29" (desktop-dark-game-owned y≈602).
  - "Lowest ever" still requires a CheapShark source.
- **a11y P:**
  - 0 serious or critical axe findings across 120 captures.
  - 25/25 focus stops are visible.
  - Heading structure passes.
  - The new capsule links are named by their art plus the cut, e.g. "Red Dead Redemption 2 −75%" (`GameArt alt={title}`, game-ui.tsx:604; deals/page.tsx:977–983).
- **layout P:**
  - No overflow, clipped text or chart collisions in any capture.
  - The offline card's wrapped line (fix 1) isn't clipped or overlapping, so it doesn't trip the gate. It's still a defect.
- **stability P:**
  - Worst CLS is 0.091 (desktop empty Library, unchanged).
  - The fallback Deals pages measure 0.001 at 1440, 0.002 at 1024 and 0.03 at 768.
  - Offline Wishlist measures 0.023.
  - Console and request errors appear only in the simulated outage and offline captures.
- **states P:** loading, sparse, paused, outage, offline, saved and no-results all exist and give a next step. Game detail no longer offers a futile one.
- **touch P:** 0 phone targets under 44 px. The game-detail coarse retry is `inline-block` with ±12 px padding inside running text (styles.css:1069–1079).

## Previous blocking fixes: resolved / partial / not

**Opus, round 17**

| Fix | Status | Round-18 evidence |
|---|---|---|
| **1**: game detail ignores the pause | **Resolved** | desktop-dark-game-owned (y≈676) reads "Other stores are rate-limiting us. Next check about 11:24 AM." with 0 Try again. On phone the line wraps at normal text pitch (phone-dark-game-owned y≈596–620). "This is Steam's price" is gone. The failed case keeps one Try again, now `inline-retry`, which doesn't grow its line (game-hub.tsx:627–646). An e2e for the paused game page was added (94114ef). |
| **2**: phone offer price smallest in the row | **Resolved** | The price is 16 px / 600 / foreground. The Steam amount and saving are 12 px. The store is 12 px Barlow, muted (deals.css:875–893). Examples: Hollow Knight "$35.39" over "Steam $59.99" (phone-dark-state-deals-compared y≈1668), the fallback "$14.99" (phone-dark-deals y≈925) and the saved "$23.59" (phone saved y≈973). Price left edges sit at x≈26. The billboard reads "Get at Green Man Gaming ↗" (y≈957), and the short free label is "Get free" (deal-cards.tsx:703). |
| **3**: outage/offline Wishlist hollow | **Partial** | **Done:**<br>- The chart draws a dashed "$25.00 target" line inside the frame (desktop-dark-state-offline-wishlist y≈214–222; price-chart.tsx:707–723). The legend no longer promises a line that isn't there.<br>- The PWA toast is off /wishlist (pwa.tsx:37–44).<br>- The cards have a target-only track.<br>**Not done:**<br>- "Offline · price unavailable" wraps onto two lines 31 px apart (y 645–656 / 678–686; phone y 836–847 / 869–877).<br>- The blank under it is still 48 px offline and 51 px in the outage capture (y 687–734 and 658–708), and 51–55 px on phone. My acceptance was ≤ 32 px.<br>- Each card names the target three times. See fix 1. |
| **4**: fallback masthead repeats itself around a blank band | **Resolved** | - **Eyebrow:** "Other stores unreachable" (y≈140).<br>- **"next check":** once at ≥ 900 px, in the status block (y≈198). The banner is "Other stores are rate-limiting us. Showing Steam's current sales." (y≈795). At 840 and on phone the banner keeps the time.<br>- **"Steam sales":** twice.<br>- **Capsules:** RDR2 −75%, GTA V −56% and 007 First Light −50% fill y 246–306 in dark and light.<br>- **Gap:** what's left above the toolbar is 79 px (y 306–384). That's in line with Wishlist (65) and Home (69).<br>- **CLS:** 0.001 / 0.002. |

**astra, round 16:** I verified all six last round (five resolved; the sixth, recovery controls, was partial only because of game detail, now fixed). Round 18 didn't touch any of that code except the game-detail retry, which closes astra 6. The search fallback still reads "Showing Steam search results" with a single next check (desktop-dark-state-deals-no-results y≈704). The edition-fit e2e is part of the 183/183 run.

## What improved
- **One honest sentence everywhere.** Deals, Wishlist, Home and game detail now describe the CheapShark pause the same way: say what happened, say when we'll ask again, and offer no button. That's the most consistent the app has been across pages.
- **The fallback masthead earns its slot.** The three capsules ("Deepest Steam cuts") are the right borrowing from Steam's own capsule grid. They are live, they link to their rows, and they replace the blank band with the page's best reasons to scroll. The status block reads like a HUD readout, not an error.
- **The phone ledger now reads like a price list.** The 16 px offer, the quiet 12 px store and the struck or baseline Steam figure scan down a column at x≈26. The deck (23 px) to ledger (16 px) step is now a gentle drop, not a cliff.
- **The outage chart shows the one fact Gemuzu has.** The saved target drawn across an empty frame is better than an empty axis. It's the right idea for the cards too, once they're tightened (fix 1).

## BLOCKING FIXES

### 1. Offline/outage Wishlist cards: the "one line" wraps, and a ~50 px hole remains (states, visual craft)
**Evidence:**
- **desktop-dark-state-offline-wishlist:**
  - "Offline · price" / "unavailable" are two lines with a 31 px pitch, in a 350 px-wide card with about 230 px free beside them (y 645–686).
  - Then there are 48 px of nothing before "Target saved" (y 687–734).
- **desktop-dark-state-outage-wishlist:** the blank is 51 px (y 658–708).
- **Phones** (phone-dark-state-offline-wishlist, phone-dark-state-outage-wishlist): the same wrap, with 51 px and 55 px blanks (y 878–929, 851–906).
- **The target, three times:** each card names it as "Target saved" (decision line), "Your target $10.00", and "▏Your target" in the track legend directly under a lone tick.
- **The offline state, four times** on the page: the eyebrow "Prices refresh when you reconnect", the chart's "Price history returns when you reconnect.", the summary, and every card.

**Cause:**
- The missing-price text sits in the 120 px first column of `.watch-current` (wishlist.css:222–228) and inherits the 28 px price line-height (:230–238).
- The empty `.watch-source` cell keeps `min-height: 40px` (:240–249).
- `.watch-steam-comparison` isn't hidden when there's no offer, so its 20 px slot plus gap stay reserved (wishlist/page.tsx:222; wishlist.css:346–351). That also keeps the card on the 390 px `min-height` instead of the 340 px no-comparison rule (wishlist.css:171–182).
- `PriceTrack` always renders its legend (price-ui.tsx:713–720).

**Fix:**
- **Price row:** when `!offer && !pending`, make the missing-price span cover both columns (`grid-column: 1 / -1; white-space: nowrap; font-size: 14px; line-height: 20px`) and don't render the empty source cell.
- **Comparison line:** hide it in the same case: `hidden={onlySteam || state === "steam-only" || (!offer && !pending)}`. The card then takes the existing 340 px rule. The one-time growth on reconnect follows a state change the summary announces.
- **Track legend:** drop it when the track has only the target mark. "Your target $10.00" sits 30 px above it.
- **Chart caption:** offline, make it "Your target · Helldivers 2" only. The eyebrow already says prices refresh on reconnect.

**Acceptance:**
- At 390 and 1440, offline and outage, the missing-price text is one line box ≤ 22 px tall.
- No blank run taller than 32 px inside a card.
- "Your target" appears at most twice per card.
- Offline is stated at most three times on /wishlist.
- CLS ≤ 0.03.
- e2e: smoke.spec.ts:4075 also asserts the `.watch-current-price` height is ≤ 22 px.

### 2. The saved catalog is the unfinished Deals state (visual craft, hierarchy, states)
**Evidence:**
- **Desktop masthead** (desktop-dark-state-deals-saved):
  - There's no eyebrow; the slot is blank at y≈140.
  - The status block ("SAVED OFFERS / Saved Oct 29 / Live stores · not responding") ends at y≈205.
  - Below that, 131 px are blank across the full width (y 254–384). The fallback leaves 79 px, the compared page 45 px.
  - It's the same hollow band I flagged on the fallback last round, which round 18 fixed there.
- **Phone** (phone-dark-state-deals-saved):
  - The eyebrow slot is empty (y≈90–120), and the status block is hidden below 900 px.
  - So the masthead says nothing about saved data. The first sign is the banner at y≈780, about 660 px below the heading.
- **Rows:**
  - "Best deals" keeps catalog order: Hades, Helldivers 2, then the free Stardew Valley third.
  - No row shows its −% or was-price, although every offer carries `savingsPercent` and `normalPrice`.
  - At 840–1440 the art sits at x 200 behind a 56 px empty gutter (x 136–200). Uncompared rows on the compared page do the same (laptop-dark-state-deals-compared x 32–88).

**Cause:**
- deals/page.tsx:917–925 gives an eyebrow only to the Steam fallback and the compared state.
- deals/page.tsx:947–952 renders the status block with no anchor in the 252 px slot (deals.css:84–88).
- steam-discovery.ts:616 calls `dealFallbackSort(options?.sort)` without `"discount"`, unlike the Steam fallback at :453.
- Uncompared and saved rows put 64 px art (deals.css:1204–1207) in the ledger's 120 px first column (:394/560/568).

**Fix:**
- **Eyebrow at every width:** "Saved Oct 29 · live stores not responding". The status block then drops its own "Live stores · not responding" line.
- **Fill the slot** with the same capsule row as the fallback, labelled "Biggest saved discounts · Oct 29". Each capsule's badge reads "−65% saved" and links to its row. This keeps CLS at 0, because the slot keeps its height.
- **Sort:** pass `"discount"` at steam-discovery.ts:616, so "Best deals" leads with the deepest saved cut.
- **Rows:** add "−65% · was $69.99" (muted, 12 px mono) after the SAVED tag.
- **Art column:** give saved and uncompared rows the Steam-sale 64 px column (deals.css:1408–1411 pattern), so the art starts at x≈144.

**Acceptance:**
- At 1024 and 1440 the saved masthead has no blank band over 80 px.
- phone-dark-state-deals-saved shows the saved date above the heading.
- The first saved row has the highest `savingsPercent`, and every saved row shows its −%.
- Saved and uncompared art starts at x = 144 ± 2 at 1440.
- No "save $X" or Steam column appears in the saved state (the honesty gate is unchanged).

### 3. Catalog lows and the Home tile still word things differently from the rest of the app (trust)
**Evidence:**
- **Wishlist low:**
  - desktop-dark-wishlist (y≈741) and phone-dark-wishlist (y≈940, 1372) read "Lowest recorded $6.24 · saved", with no date.
  - Next to a price, "· saved" reads like "you saved $6.24".
  - Game detail, for the same kind of value, says "Lowest recorded $17.99 · saved Oct 29".
  - I listed this as a nit in rounds 16 and 17. It's on the default Wishlist every user sees.
- **Home tile:**
  - desktop-dark-dashboard (y≈1098) shows "PRICE ALERTS 0 / Steam only · other stores didn't respond".
  - On the same page, the eyebrow says "Steam prices only right now" and the Price watch footer says "Other stores · next check about 11:24 AM".
  - "Didn't respond" contradicts "rate-limiting us" everywhere else, and it's the third statement of the outage in one viewport.

**Cause:**
- wishlist/page.tsx:317–325 hard-codes " · saved" and puts the date in a `title` tooltip.
- app/page.tsx:434 uses one caption for failed and paused.

**Fix:**
- **Wishlist:** use `lowQualifier(prices)` (price-ui.tsx:653), as game-hub.tsx:595 does, so it reads "· saved Oct 29".
- **Home tile, while `otherStoresPausedUntil` is set:** caption "at Steam · other stores paused". Leave the time to the footer. Keep "didn't respond" for real failures.

**Acceptance:**
- No "· saved" without a date anywhere.
- With `otherStoresRetryAt` set, Home contains no "didn't respond".

## KEEP
- **Pause honesty:** "Other stores are rate-limiting us … Next check about [time]" with no retry while paused, on all four pages. One Try again only when a retry can work. The `inline-retry` coarse pattern.
- **Fallback masthead:**
  - the "Other stores unreachable" eyebrow;
  - the "STEAM SALES" status block that owns the next check at ≥ 900 px;
  - three live capsules linking to their rows;
  - the banner keeps the time below 900 px.
- **Phone ledger:** the 16 px offer, 12 px Steam/saving, quiet store name and x≈26 price edge; the full-label billboard; "Get free".
- **Compared Deals:**
  - the billboard;
  - the three "Beats Steam" deck cards;
  - the Offer / Steam / You save ledger;
  - the quieter "No Steam comparison" section;
  - the 1280 pairing;
  - full store names.
- **Saved catalog honesty:** the per-row "SAVED OCT 29", "Check price at …", and no Steam column.
- **Chart:** one frame across loading, sparse, drawn and outage; the saved target drawn when there's nothing else; "Retry history"; "Tracking since today".
- **Everything else:** the Barlow Condensed and Plex Mono pairing; the olive/lime palette; the boot cart; reduced motion; 31 ms target-edit feedback; 44 px phone targets.

## Nitpicks (not blocking)
- **Time wrapping:** the phone fallback banner wraps "11:24 / AM" onto its own line (phone-dark-deals y≈790–813). Join the time and meridiem with U+00A0 (or U+202F) in `nextCheckSentence` / `nextCheckLabel`.
- **Phone fallback rows:** "$14.99 Steam ~~$59.99~~ −75%" puts "Steam" right before a price, which in compared rows means the Steam baseline. Here it's the was-price. Drop the store word (the button says "Buy at Steam"), or use "was $59.99".
- **Two "checked" stamps at ≥ 900 px:** the status block's "checked just now" and "Prices checked just now · USD" 560 px below it (desktop-dark-deals y≈175, 742). In the fallback, keep only the toolbar's.
- **Radar caption:** "6 beat Steam / 6 of 9 compared" still repeats the eyebrow (desktop-dark-state-deals-compared y≈255–271). Keep "3 can't compare".
- **Wishlist card tail:** about 45 px blank under View game on desktop (y≈882–927) and about 55 px on phone. The phone also keeps the ~50/55 px gaps around the summary row (phone-dark-wishlist y≈470–520, 610–665).
- **Fallback Track button:** 65 px wide at ≥ 1024 against 112 px on compared rows (desktop-dark-deals x 1231–1296).
- **Home PRICE ALERTS:** a lone "0" (see fix 3 for the caption). "0 at Steam" or "None at Steam" reads better.
- **Outage game page:** the left column is "Waiting for Steam" over about 330 px of blank (desktop-dark-state-outage-game y≈735–1085). A one-line "Patch notes load with Steam" under the Prices card's retry would do.
- **Fixtures:**
  - They're still implausible to a gamer: Stardew Valley "Steam $54.99", and RDR2, Helldivers 2 and Spider-Man "Not sold on Steam" (ux/deal-fixtures.ts:39–74).
  - There's still no 768 or light-theme compared capture.
- **Phone billboard:** the Stardew art is still invisible behind the gradient (phone-dark-state-deals-compared y≈780–995).
