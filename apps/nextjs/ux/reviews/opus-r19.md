# Opus review: round 19

SCORE: 9.4/10 (9.45 weighted, no gate fails)
Categories: 1 9.5 · 2 9.4 · 3 9.4 · 4 9.3 · 5 9.4 · 6 9.5 · 7 9.6 · 8 9.5

(Weighted: 1.425 + 1.88 + 1.41 + 0.93 + 0.94 + 0.95 + 0.96 + 0.95 = 9.445. Round 18 was 9.41.)

All three round-18 fixes landed where I measured them:
- **The desktop offline/outage Wishlist card** is now tight and honest.
- **The saved catalog** has had its design pass. It is dated, sorted, carries its discounts, and its phone masthead finally says what it is.
- **Copy:** catalog lows are dated on Wishlist, and Home no longer says "didn't respond" while paused.

The new tablet and light captures were worth adding: light holds up well.

What still stands between this build and 9.5 is three small, visible defects. None fails a gate, and each is a short fix:
1. **Phone Wishlist cards** still end in a 60–80 px empty tail. That's the 390 px half of last round's fix 1.
2. **At 768–1023 px**, the deck's three prices don't line up once one card is on your wishlist.
3. **The Home tile**, which merged my fix 3 with my nit, now says "at Steam" twice.

Fix those and I have nothing left above nitpick level.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - Every saved figure is dated. The eyebrow reads "Saved Oct 29 · stores not responding", the status block "9 games · saved Oct 29", the capsules "Biggest saved discounts · Oct 29", each row is tagged "SAVED OCT 29", and the banner says "check the store for today's price" (desktop-dark-state-deals-saved y≈140–800).
  - The saved state has no "save $X" and no Steam column at any width (phone, tablet, split, laptop, desktop saved).
  - "save $X" appears only on compared rows, in dark and light (desktop-light-state-deals-compared y≈930, 1242, 1445).
  - The Wishlist low reads "Lowest recorded $6.24 · saved Oct 29" (desktop-dark-wishlist y≈741).
- **a11y P:** 0 serious or critical axe findings across 124 captures; 25/25 focus stops visible; heading structure passes.
- **layout P:** 0 overflow, 0 clipped, 0 broken images, and no chart collisions.
- **stability P:**
  - Worst CLS is 0.091 (desktop empty Library, unchanged).
  - Saved Deals measures 0–0.026 and offline Wishlist 0.023.
  - Console and request errors appear only in the simulated outage and offline captures; replay was 33/33 with 0 live.
- **states P:** loading, outage, offline, Steam fallback, saved and no-results all exist, are dated where it matters, and give a next step or a next check time.
- **touch P:** 0 phone targets under 44 px.

## Previous blocking fixes: resolved / partial / not

**Opus, round 18**

| Fix | Status | Round-19 evidence |
|---|---|---|
| **1**: offline/outage Wishlist cards | **Resolved at 1440, partial at 390** | **Done:**<br>- "Offline · price unavailable" is one line (ink y 636–647 desktop, 827–838 phone). The e2e asserts ≤ 22 px (smoke.spec.ts:4064–4069).<br>- No source cell, comparison slot or lone-tick legend.<br>- "Your target" appears twice per card; offline is stated three times on the page (eyebrow, summary, cards).<br>- The chart caption is "Your target · Helldivers 2".<br>- Desktop cards use the 340 px rule, leaving a 36 px tail including padding (y 871–907).<br>**Not done:** on phone, the card still ends 79 px below its last content (offline y 1077→1156; outage 1080→1159). The acceptance was ≤ 32 px. `min-height: 416px` applies below 640 px, and the `:has(.watch-steam-comparison[hidden])` 340 px override exists only at ≥ 640 px (wishlist.css:166–182). See fix 1. |
| **2**: saved catalog unfinished | **Resolved** (one acceptance missed by 21 px) | - **Eyebrow:** "Saved Oct 29 · stores not responding", at 390 (y≈100), 768, 840, 1024 and 1440.<br>- **Capsules:** Hollow Knight −100%, Witcher 3 −80% and RDR2 −70%, each tagged "saved".<br>- **Sort:** by discount (steam-discovery.ts:616).<br>- **Rows:** every row shows "−80% · was $39.99".<br>- **Art:** starts at x 144.<br>- **Phone:** it now reads as a designed price list (phone-dark-state-deals-saved y 905–2160).<br>**Missed:** the blank band over the toolbar is 101 px at 1440 and at 1024 (y 284–385), against my ≤ 80 px acceptance and 79 px on the fallback. The saved status block is one line shorter, so its capsule row sits 22 px higher. See nits. |
| **3**: catalog lows and Home wording | **Resolved, with a new duplicate** | - Wishlist reads "· saved Oct 29" on desktop and phone.<br>- While paused, Home has no "didn't respond".<br>- But the tile is now "0 at Steam" over "at Steam · other stores paused" (desktop-dark-dashboard y 1098 / 1127; phone y 1653 / 1681). See fix 3. |

**Round-18 nits claimed done:**
- **Unbroken time:** "12:27 PM." stays together (phone-dark-deals y≈813).
- **Phone fallback rows:** no "Steam" before the was-price ("$14.99 ~~$59.99~~ −75%").
- **Fallback status:** "9 games on sale" with one check stamp, which now lives in the toolbar.
- **Fallback Track:** 96 px wide (it was 65 px).
- **Fixtures:** they're believable, with the Collector's Bundle, Deluxe and Remastered editions as the no-Steam-match rows.
- **Captures:** tablet and light compared captures exist.
- **Phone billboard:** the RDR2 art is now visible.
- **Not done:** the radar caption repeat, the outage game-page blank, and the phone card tail (fix 1).

**astra, round 16:** I verified all six in round 18. Round 19 doesn't touch the low attribution, the edition suffix tracks, search labelling, listing reuse or Retry history. Edition suffixes still fit at 768 and 1440 (tablet-dark-state-deals-compared y 1610–1645).

## What improved
- **The saved catalog has its own design.**
  - **Masthead:** a dated eyebrow, a two-line SAVED OFFERS readout and three "saved" capsules, built on the same structure as the Steam fallback. The two degraded Deals states now look like siblings, not one designed state and one leftover.
  - **Rows:** "SAVED OCT 29 / $7.99 / −80% · was $39.99 / Check price at GOG ↗" is honest and still useful. A gamer can see why each row is worth a click without being told it's live.
- **The offline card is now four facts with no filler:** title, "Offline · price unavailable", the saved target, and actions. That's right for a state where Gemuzu knows only what you told it.
- **Light theme holds up.** The compared Deals in light (desktop and phone) keeps the olive and lime meaning. The billboard stays dark over its art, and "Beats Steam" stays legible. The light captures look deliberate, not inverted.
- **The fixtures read like a real store front.** Edition bundles land in "No Steam comparison" for a believable reason, and Hollow Knight free at Epic against $14.99 at Steam is exactly the "why not just Steam" moment.

## BLOCKING FIXES

### 1. Phone Wishlist cards end in a 60–80 px empty tail (visual craft, responsive)
**Evidence:**
- **phone-dark-state-offline-wishlist:**
  - The Hades card's last content, the View game underline, is at y 1077. The card border is at y 1156, which leaves 79 px of nothing.
  - Helldivers is the same (1509→1588).
- **phone-dark-state-outage-wishlist:** also 79 px (1080→1159).
- **phone-dark-wishlist,** the default page every phone user lands on: 58 px (1097→1156 and 1530→1588).
- **Desktop,** for comparison: 36 px.
- This is the phone half of last round's fix 1 acceptance ("no blank run taller than 32 px inside a card at 390 and 1440"). It was also my round-18 nit for the default card.

**Cause:**
- `.game-card.watch-card[data-price-watch] { min-height: 416px }` applies at every width.
- The relief rules (390 px, and 340 px when the comparison is hidden) sit inside `@media (width >= 640px)` (wishlist.css:166–182).
- On phone the cards are a single column, so no neighbour needs the reserved height.

**Fix:**
- Below 640 px, size the reserve to the content each state actually has. Apply the `:has(.watch-steam-comparison[hidden])` rule at every width, and add a `:has(.watch-current[data-missing])` rule with `min-height: 0`.
- Reserve only the pending→resolved delta on phone. A one-column stack can absorb a resolved card growing, because the summary row already announces the change.
- Keep phone-dark-wishlist CLS ≤ 0.02. The audit already gates this.

**Acceptance:**
- At 390, default, offline and outage, the blank between the View game row and the card's bottom border is ≤ 24 px, including padding.
- Phone CLS on /wishlist is ≤ 0.02.

### 2. At 768–1023 px a wishlisted deck card knocks the three prices out of line (hierarchy, responsive)
**Evidence:**
- **split-dark-state-deals-compared (840):**
  - Witcher 3 and God of War show their prices at y 1114, but Hades shows its price at y 1070, 44 px higher.
  - The two others have a 64 px void between the store line and the price (y 1050→1114).
- **tablet-dark-state-deals-compared (768):** the same, with prices at y≈1199 vs 1155.
- **The cause on the card:** Hades is on the wishlist, so its "♥ On your wishlist" chip and "I own this" don't fit on one row. That gives three action rows instead of two, and the bottom-anchored price block rides up.
- **At 1440 and 1280** they share a row and all three prices align at y 1195 (desktop-dark-state-deals-compared). This is the hero component of the compared page, and it happens exactly when a deal matches your wishlist, which is the case Gemuzu exists for.

**Cause:**
- `TrackActions` renders the chip and "I own this" in a `flex-wrap` row (game-ui.tsx:497–518).
- The chip has intrinsic width while the buttons flex, so in ~230–255 px deck cards the pair wraps.
- The deck card bottom-aligns its price and actions, so an extra action row moves the price.

**Fix:**
- Make the chip a flex peer of the buttons (`flex: 1 1 0; min-width: 0; justify-content: center`).
- Below 1024 px, shorten the label to "♥ Wishlisted", so every deck card has the same two-row stack: Buy, then [wishlist | own].
- Separately, anchor the price block under the store line with a fixed 16 px gap and let any slack fall below the actions. Equal-height cards then never open a hole above the price.

**Acceptance:**
- At 768, 840 and 1024, with one deck game on the wishlist, the three deck prices share a top edge ±2 px.
- No blank run over 32 px between the store line and the price.
- An e2e at 840 with the Hades fixture wishlisted checks both.

### 3. The Home PRICE ALERTS tile says "at Steam" twice (value clarity, trust)
**Evidence:**
- desktop-dark-dashboard (y 1098 / 1127) and phone-dark-dashboard (y 1653 / 1681) show "0 at Steam" in 28 px mono, with "at Steam · other stores paused" directly under it.
- It's Home's first metric and the only one with a caption that repeats its value.
- Not paused, the same branch gives "0 at Steam / Steam only · other stores didn't respond", which says Steam twice too.

**Cause:** app/page.tsx:437–446 picks the caption independently of the value at :474–480. Both were written for a bare "0".

**Fix:** when the value already says "at Steam", the caption carries only the other stores' status.
- Paused: "other stores paused".
- Failed: "other stores didn't respond".
- Keep "at Steam · …" only if the value goes back to a bare number.

**Acceptance:**
- No metric tile on Home repeats a phrase between its value and its caption.
- An e2e on the paused Home asserts the caption is exactly "other stores paused".

## KEEP
- **Saved catalog:**
  - the dated eyebrow at every width;
  - SAVED OFFERS readout plus "saved" capsules;
  - the per-row "SAVED OCT 29";
  - "−80% · was $39.99";
  - "Check price at …";
  - no Steam column and no "save $X";
  - the orange "check the store for today's price" banner;
  - sorting by discount.
- **Offline/outage Wishlist:** one-line "Offline · price unavailable"; "Target saved" plus the target; no futile retry offline; the chart's dashed "$25.00 target" in an unchanged frame; the caption naming the target only.
- **Pause honesty everywhere:**
  - "Other stores are rate-limiting us … Next check about 12:27 PM";
  - no button while paused;
  - one Try again only when it can work;
  - unbroken times.
- **Steam fallback:**
  - the "Other stores unreachable" eyebrow;
  - STEAM SALES "9 games on sale" plus the next check;
  - three live capsules;
  - one check stamp, in the toolbar;
  - phone rows "$14.99 ~~$59.99~~ −75%";
  - the full-width Buy.
- **Compared Deals:**
  - the billboard (phone art now visible);
  - the "Beats Steam" deck;
  - the Offer / Steam / You save ledger;
  - the quieter "No Steam comparison · 3 offers" section;
  - the 1280 pairing;
  - full store names;
  - the light theme as captured.
- **Identity and feedback:** Barlow Condensed and Plex Mono; the olive/lime palette; the boot cart; reduced motion; 28–34 ms target-edit feedback; 44 px phone targets.

## Nitpicks (not blocking)
- **Date wrapping on phone:** "Lowest recorded $25.57 · saved Oct / 29" splits the date across lines (phone-dark-wishlist y 1372–1390). Join "Oct 29" with U+00A0 in `lowQualifier` (price-ui.tsx:662), or `white-space: nowrap` on `.watch-history-note`. It's the same class of bug as last round's "11:24 / AM".
- **Saved masthead band:** 101 px blank over the toolbar at 1024 and 1440 (y 284–385), against 79 px on the fallback. Align the capsule row's bottom with the fallback's (y≈306), for example by giving the status block the same three-line height.
- **Saved sort looks broken at the seam:**
  - "Best deals" runs −100 … −20% (Helldivers), then −60% (Hogwarts), −40% and −30%.
  - The Find rows are a second group, but unlike the compared page they have no "Not matched on Steam · 3 offers" divider, so it reads as a mis-sort.
  - Add the divider (deals.css already has the compared one), or sort them in.
- **Free capsule:** "−100% saved" on Hollow Knight. For a free offer say "Free · saved", as the row's "Free" does.
- **Saved capture coherence:** the saved capture's wishlist strip says "Nothing on your wishlist is at a price worth buying yet" under "stores not responding". That is a fully checked verdict on a page where nothing live loaded. If wishlist prices can really succeed while listings fall to the catalog, fine. Otherwise make the audit's saved scenario fail `getGamePrices` too, so the capture shows "Wishlist prices couldn't be checked right now."
- **Lone target track:** offline and outage cards fill the bar in olive up to a tick at exactly 50% (desktop-dark-state-offline-wishlist y≈748). With no price, the fill reads as progress. Draw the tick on an unfilled track, or drop the track and keep "Your target $10.00".
- **Radar caption:** "6 beat Steam / 6 of 9 compared" still repeats the eyebrow (desktop-dark-state-deals-compared y≈255–271). Keep "3 can't compare".
- **Outage game page:** "Waiting for Steam" still sits over about 330 px of blank (desktop-dark-state-outage-game y≈745–1085). The Prices card already says "news will load when it does", so the Patch notes block could collapse to that one line.
- **Saved rows at 768:** the "SAVED OCT 29" tag sits 7 px under each row's top rule (tablet-dark-state-deals-saved y 806→813). Give it 4 px more, or set it inline before the price as on phone.
- **Game detail:** "Steam price / $17.99 at Steam" says Steam twice (desktop-dark-game-owned y 538–575). The label "Steam price" makes "at Steam" redundant when Steam is the only row.
