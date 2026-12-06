# Opus review: round 20

SCORE: 9.5/10 (9.51 weighted, no gate fails)
Categories: 1 9.6 · 2 9.5 · 3 9.5 · 4 9.3 · 5 9.5 · 6 9.5 · 7 9.6 · 8 9.5

(Weighted: 1.44 + 1.90 + 1.425 + 0.93 + 0.95 + 0.95 + 0.96 + 0.95 = 9.505. Round 19 was 9.45.)

**This build reaches 9.5 from me.** All three round-19 blocking fixes landed at the widths I measured. Last round I said that fixing them would leave nothing above nitpick level, and that holds. I looked for new problems across the phone, tablet, split, laptop and desktop captures, in dark and light. What I found is small: one state cue on the compact Track button, one capture-coherence gap in the audit, and the round-19 nits nobody has worked on yet. None of these blocks shipping.

Interaction stays at 9.3. Nothing in rounds 19–20 touched motion or shortcuts. That category alone keeps the weighted score near the line rather than comfortably over it.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - Saved figures are dated everywhere: the eyebrow "Saved Oct 29 · stores not responding", the readout "9 games · saved Oct 29", the "−80% saved" capsules, "SAVED OCT 29" on every row, and the banner "check the store for today's price" (desktop-dark-state-deals-saved y 140–800).
  - The saved state has no Steam column and no "save $X". "save $X" appears only on compared rows (desktop and phone, dark and light).
  - The Wishlist low reads "Lowest recorded $25.57 · saved Oct 29" (phone-dark-wishlist y≈1337).
  - The Home tile no longer implies a full check: "0 at Steam / other stores paused".
- **a11y P:**
  - 0 serious or critical axe findings across 124 captures, and heading structure passes.
  - 25/25 keyboard focus stops show a visible indicator.
  - Add game opens focused and closes on Escape.
  - The short deck chip's visible label "Wishlisted" is its accessible name.
- **layout P:** 0 overflow, 0 clipped text, 0 broken images and no chart collisions in the audit.
- **stability P:**
  - Worst CLS is 0.091 (desktop empty Library, unchanged). Compared and saved Deals measure 0–0.026. phone-dark-wishlist is 0, under the 0.02 gate.
  - Console and request errors appear only in the simulated outage and offline captures.
  - Replay: 34 responses, 0 missing, 0 live.
- **states P:** loading, outage, offline, Steam fallback, saved, empty and no-results states all exist. They are dated where it matters and give a next step or a next check time (phone-dark-wishlist: "Other stores couldn't be checked · next check about 12:49 PM").
- **touch P:** 0 phone targets under 44 px.

## Previous blocking fixes: resolved / partial / not

**Opus, round 19**

| Fix | Status | Round-20 evidence |
|---|---|---|
| **1**: phone Wishlist cards end in a 60–80 px tail | **Resolved** | The `min-height: 416px` reserve is gone below 640 px (wishlist.css, `3e3a1ad`). Each blank below is measured from the View game underline to the card border:<br>- **phone-dark-wishlist:** about 24 px (Helldivers ~1509→1534). It was 58 px.<br>- **phone-dark-state-offline-wishlist:** about 24 px (Helldivers ~1453→1478). It was 79 px.<br>- **The loading card** carries the same lines as a live card plus the comparison skeleton. It is 408 px against 380 px live, so the only change on resolve is the hidden comparison line.<br>- **CLS** on phone-dark-wishlist is 0. |
| **2**: a wishlisted deck card knocks prices out of line at 768–1023 | **Resolved** | The chip and "I own this" now split the row equally, and the chip reads "♥ Wishlisted" below 1024 px.<br>- **840** (split-dark-state-deals-compared): all three prices at y≈1079.<br>- **768** (tablet-dark-state-deals-compared): all three at y≈1155.<br>- **1024** (laptop-dark-state-deals-compared): the full "♥ On your wishlist" label fits, and all three prices sit at y≈1195.<br>- No hole above any price.<br>- e2e covers 768, 840 and 1024. |
| **3**: the Home tile says "at Steam" twice | **Resolved** | "0 at Steam" over "other stores paused" (desktop-dark-dashboard y≈1097/1127; phone-dark-dashboard y≈1652/1681). The e2e asserts the exact caption (smoke.spec.ts:6405). |

**astra, round 16:** I verified all six in round 18. Rounds 19–20 don't touch the low attribution, edition tracks, search labelling, listing reuse or Retry history. The edition suffixes still fit (tablet-dark-state-deals-compared, "Hogwarts Legacy Digital / Deluxe Edition" on two lines). astra hasn't scored rounds 17–20, so its own sign-off is still outstanding.

## What improved
- **Phone Wishlist is now designed, not padded.** Each card ends 24 px after its last control, so two cards and the chart fit in about 1.5 screens instead of two. The loading skeleton tells the truth about the card it becomes.
- **The deck is one object at every width.** On a wishlisted card, the filled "♥ Wishlisted" chip reads as state beside the outlined "I own this", with the same height and half the row. The deal Gemuzu exists to find, one on your wishlist that beats Steam, no longer breaks the layout of the hero component.
- **Home's first metric reads cleanly:** "0 at Steam" says what was checked, and the caption says only what wasn't.

## BLOCKING FIXES

None. Every gate passes, every round-19 blocker is resolved with e2e coverage, and what remains below is polish. I'd ship this build.

## KEEP
- **Phone Wishlist:**
  - cards sized to their content;
  - loading skeletons that match a live card;
  - offline cards: one-line "Offline · price unavailable", "Target saved" plus the target, no futile retry.
- **Deck:**
  - equal-width "♥ Wishlisted | I own this" below 1024 px and "♥ On your wishlist" from 1024 px;
  - prices on one line across all three cards;
  - "Beats Steam" tags;
  - "Steam $X save $Y" under the price.
- **Home:** the "0 at Steam / other stores paused" tile, with value and caption never repeating each other.
- **Saved catalog:**
  - the dated eyebrow and SAVED OFFERS readout;
  - "saved" capsules;
  - per-row "SAVED OCT 29" and "−80% · was $39.99";
  - "Check price at …";
  - no Steam column and no "save $X";
  - the orange banner.
- **Pause honesty:** "next check about 12:49 PM" with no button while paused, one Try again only when it can work, and unbroken times.
- **Steam fallback:** the "Other stores unreachable" eyebrow, STEAM SALES status, live capsules, one check stamp, phone rows "$14.99 ~~$59.99~~ −75%", and the full-width Buy.
- **Compared Deals:**
  - billboard;
  - Offer / Steam / You save ledger;
  - the "No Steam comparison · 3 offers" section;
  - full store names;
  - the 1280 pairing;
  - the light theme as captured (the phone light billboard stays dark over its art).
- **Identity and feedback:** Barlow Condensed and Plex Mono, the olive/lime palette, the boot cart, reduced motion, 32–34 ms target-edit acknowledgement, and 44 px phone targets.

## Nitpicks (not blocking)
- **The compact Track button hides wishlist state.** On phone, the wishlisted Hades deck row shows the same outline bookmark as Witcher and God of War (phone-light-state-deals-compared y≈1553). The desktop ledger's "Track ▾" has the same problem. You only find out after opening the menu.
  - **Fix:** fill the bookmark (`fill="currentColor"`) and colour it `--signal` when `existing`, and set the aria-label to "Hades is on your wishlist, tracking options".
  - The tablet deck already shows "♥ Wishlisted", so this is consistency, not new design.
- **The compared capture contradicts itself.** The compared fixture prices Hades at $9.99 at GameBillet, which is under its saved $10.00 target. Yet the strip above says "Nothing on your wishlist is at a price worth buying yet" (split-dark-state-deals-compared y≈480). That's because `getGamePrices` still replays the 429 scenario.
  - **Fix:** stub `getGamePrices` from the same fixtures in the compared scenario, so the audit finally captures the strip's happy path ("Hades · $9.99 at GameBillet · under your $10 target").
- **The phone date still breaks.** "saved Oct / 29" wraps across lines (phone-dark-wishlist y≈1337–1356). Join it with U+00A0 in `lowQualifier`. This was carried from round 19.
- **The lone target track reads as progress.** Offline and outage cards fill the bar in olive up to a tick at 50% (phone-dark-state-offline-wishlist y≈952, 1328). With no price, draw the tick on an unfilled track. Carried.
- **The radar caption repeats the eyebrow.** "6 beat Steam / 6 of 9 compared" sits under the "6 beat Steam · 6 of 9 compared" eyebrow (desktop-dark-state-deals-compared y≈140 vs 255–271). Keep only "3 can't compare". Carried.
- **The saved masthead band is too tall.** There is about 100 px of blank over the toolbar at 1440 (desktop-dark-state-deals-saved y≈285–385), against about 79 px on the fallback. Carried.
- **The saved sort has no seam.** The Find rows (−60%, −40%, −30%) follow −20% Helldivers with no "No Steam match" divider, so it reads as a mis-sort (desktop-dark-state-deals-saved y 1095–1250). Carried.
- **The free capsule reads "−100% saved"** on Hollow Knight. Use "Free · saved". Carried.
- **The uncompared art placeholder looks like a broken image.** The grey tile with an image glyph (split-dark-state-deals-compared y≈575–715, and on the saved rows) reads that way. A title-initial tile in `--ink-2` with Barlow Condensed would read as intentional. Also, "Find" alone is vague next to "Buy at Green Man Gaming". "Find on Steam" fits at ≥ 768.
- **The outage game page leaves a large blank.** "Waiting for Steam" sits over about 330 px of blank beside the collection editor (desktop-dark-state-outage-game y≈735–1085). The Prices card already says news will load. Carried.
- **Game detail says Steam twice.** "Steam price / $17.99 at Steam" (desktop-dark-game-owned). Carried.
- **Interaction ambition (category 4).** Nothing new since round 16. A deck-card lift on hover (`translateY(-2px)`, 150 ms) and a lime flash on the "♥ Wishlisted" chip when it appears would make wishlisting feel acknowledged on Deals the way target edits are on Wishlist. Both are transform/opacity only.
