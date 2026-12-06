# Opus review: round 17

SCORE: 9.3/10 (9.33 weighted, no gate fails)
Categories: 1 9.4 · 2 9.3 · 3 9.2 · 4 9.3 · 5 9.3 · 6 9.5 · 7 9.4 · 8 9.3

(Weighted: 1.41 + 1.86 + 1.38 + 0.93 + 0.93 + 0.95 + 0.94 + 0.93 = 9.33. Round 16 was 9.26.)

Round 17 did what it set out to do on the three pages it targeted.
- **Wishlist, Deals and Home** now state a CheapShark pause once or twice. None of them offers a retry that can't work; each says "next check about 10:42 AM" instead.
- **Offline Wishlist** no longer blames the stores.
- **The phone Steam fallback** has anchored Buy buttons.
- **The happy path is finally on camera.** For the first time since round 15 I could judge the billboard, deck, radar, compared and uncompared ledger, ≥ 1280 pairing and saved catalog from captures, not from code. They hold up well.

What stands between this build and 9.5 is narrower than last round:
1. **Game detail** was left out of the pause work, so it still offers a futile Try again.
2. **The phone ledger** sets the offer price smaller than the Steam price it beats.
3. **Outage and offline Wishlist** have a correct structure but still look hollow.
4. **The desktop Steam-fallback masthead** repeats itself around a blank band.

None of these fails a gate.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - "save $X" appears only on compared rows (desktop-dark-state-deals-compared y≈930, 1242, 1445).
  - Uncompared rows show no saving.
  - Every saved-catalog row is tagged "SAVED OCT 29", with the banner "These offers were saved Oct 29; check the store for today's price" and the action "Check price at …" (desktop-dark-state-deals-saved y≈795, 872–1240).
  - The catalog low keeps its own value (steam-discovery.ts:892–897, 1142–1155).
  - "Lowest ever" needs a CheapShark source (price-ui.tsx:154–158).
- **a11y P:**
  - 0 serious or critical axe findings in 120 captures.
  - 25/25 focus stops are visible.
  - Heading structure passes.
  - The free billboard button keeps "Get Stardew Valley free at Green Man Gaming (opens store)" as its accessible name (deal-cards.tsx:698).
- **layout P:**
  - No overflow, clipped text or chart collisions in any capture, including the new compared and saved sets at 390–1440.
  - Edition suffixes fit at six widths (smoke.spec.ts:6167).
- **stability P:**
  - Worst CLS is 0.091 (desktop empty Library, unchanged).
  - Offline Wishlist dropped from 0.088 to 0.024. The fallback Deals pages measure 0–0.03.
  - No non-simulated console or request errors.
- **states P:** loading, sparse, outage, offline, paused and saved all exist and name a next step. Game detail's next step is futile, not missing (fix 1), so I score it under trust and states, as I did last round.
- **touch P:** 0 phone targets under 44 px.

## Previous blocking fixes: resolved / partial / not

**Opus, round 16**

| Fix | Status | Round-17 evidence |
|---|---|---|
| **1**: outage stated 4–6×, futile retries | **Partial** | **Wishlist:** eyebrow "Neither target was met at Steam" (desktop-dark-wishlist y≈140), then one summary "Other stores couldn't be checked · next check about 10:42 AM" (y≈428). Cards say only "at Steam". 0 retries.<br>**Home:** footer "Other stores · next check about 10:42 AM" (desktop-dark-dashboard y≈701), 0 retries.<br>**Deals:** 0 retries.<br>**e2e:** the paused Wishlist and Deals (smoke.spec.ts:6331–6361, ~5020–5045).<br>**Not done, game detail:** it still shows "Other stores couldn't be checked right now; this is Steam's price. · Try again" while the same server reports the pause (desktop-dark-game-owned y≈677; game-hub.tsx:624–636). See fix 1.<br>**Deals:** still says "next check" twice (fix 4). |
| **2**: offline Wishlist blames stores | **Resolved** | Cards read "Offline" with no button. The chart keeps its frame with "Price history returns when you reconnect.". The summary row says "You're offline. Your targets are saved." (desktop-dark-state-offline-wishlist y≈428). CLS is 0.024, against the ≤ 0.02 I asked for; it's well under the gate. The leftover hollowness is fix 3. |
| **3**: phone fallback Buy floats | **Resolved** | "Buy at Steam ↗" is a full-width button. Its left edge is at x≈26, matching the price, and it ends 8 px before the bookmark (phone-dark-deals y≈940–982). The strip separator has spaces (deals/page.tsx:217). The coarse retry uses `margin-block:-12px` (deals.css:60–63). |
| **4**: desktop fallback half-finished | **Partial** | **Done:**<br>- a "STEAM SALES" status block fills the radar slot (desktop-dark-deals x 786–1107, y 140–205);<br>- art sits on the ledger edge (x≈144, e2e asserts ±2 px);<br>- Buy is one line;<br>- "Steam price" is aligned over the price.<br>**Strip:** keeping its height to avoid CLS is a fair trade, and I accept it.<br>**Remaining:** a full-width blank band at y≈260–380, plus the next check stated in both the status block and the banner (fix 4). |
| **5**: happy path not captured | **Resolved** | `state-deals-compared` at 390/840/1024/1280/1440 and `state-deals-saved` at 390/840/1024/1440, all gate-clean. Gaps: no 768 or light-theme compared capture (nit). |

**astra, round 16**

| Fix | Status | Evidence |
|---|---|---|
| **1**: catalog low takes a new price's date | **Resolved** | `historicalLow: cached.historicalLow` with its own `historicalLowAsOf` (steam-discovery.ts:892–897). The CheapShark path is `recordedLow ?? catalogLow` (:1142–1155). Game detail reads "Lowest recorded $17.99 · saved Oct 29" (desktop-dark-game-owned y≈602). |
| **2**: edition suffix clipped at 768 and in paired rows | **Resolved** | Titles allow three lines. The e2e asserts the whole title fits at six widths (smoke.spec.ts:6167). Paired rows at 1280/1440 wrap "Marvel's Spider-Man Remastered" cleanly (desktop-1280-dark-state-deals-compared y≈1634–1670). |
| **3**: Steam search labelled "sales" | **Resolved** | Eyebrow "Steam prices · other stores unreachable" and banner "Showing Steam search results" (desktop-dark-state-deals-no-results y≈140, 704). "Steam sales" appears only on the specials feed (deals/page.tsx:953). |
| **4**: early re-check reused the listing | **Resolved** | The listing read passes `PRICE_REUSE_MS` (steam-discovery.ts:506), as the title search does (:392). |
| **5**: history-only failure had no retry | **Resolved** | "Retry history" (price-chart.tsx:830) refetches only the history. e2e: smoke.spec.ts:6300. |
| **6**: recovery controls reflect what can run | **Partial** | Done on Wishlist, Deals and Home, and offline. Game detail still offers a futile retry (fix 1). |

My round-16 nits are mostly done:
- the fallback sorts by discount (−75 … −10%, desktop-dark-deals);
- "Tracking since today" (desktop-dark-wishlist y≈277);
- the loading label is "Lowest" (state-loading-wishlist y≈744);
- no lone Steam baseline row on game detail;
- a roomier sparse note.

Still open: the Wishlist card tail and the phone Wishlist gaps (see Nitpicks).

## What improved
- **The pause is a fact, not an error.** "Other stores are rate-limiting us. Showing Steam's current sales. Next check about 10:42 AM." is plain, specific and true, and it offers no button that can't work. It's the best outage copy this app has had.
- **The compared Deals page is the product.** It reads in five seconds:
  - the billboard: "Free · Steam $54.99 · save $54.99";
  - three "Beats Steam" deck cards with art;
  - a ledger with Offer / Steam / You save columns;
  - "No Steam comparison · 3 offers" kept separate and quieter.

  At 840 the cards drop the store from Buy (it's on the seller line), and the bookmark replaces Track without crowding. The 1280 pairing aligns prices on a 56 px track.
- **The saved catalog is unmistakable.** Every row carries "SAVED OCT 29". The verb is "Check price at …", the masthead reads "Saved offers · Live stores not responding", and there's no Steam column.
- **The phone Steam fallback is now designed.** It has a price line, then full-width Buy plus bookmark, at a steady rhythm (phone-dark-deals).

## BLOCKING FIXES

### 1. Game detail ignores the pause: a futile Try again, and on phones a gapped line (trust, states)
**Evidence:**
- **desktop-dark-game-owned** (y≈677): "Other stores couldn't be checked right now; this is Steam's price. · Try again". It renders in the same audit where Deals, Home and Wishlist say "next check about 10:42 AM". Every click returns the same Steam-only answer until the breaker reopens.
- **phone-dark-game-owned** (y≈596–633): the coarse Try again is `inline-flex min-h-11`, so the second line sits 36 px below the first. That's the defect fixed on the Deals strip last round.
- No e2e covers the paused game page.

**Cause:** game-hub.tsx:624–636 always renders the button and never calls `otherStoresPausedUntil` (price-ui.tsx:617). `getGamePrices` already returns `otherStoresRetryAt`.

**Fix:**
- **While paused:** "Other stores are rate-limiting us; this is Steam's price. Next check about 10:42 AM." Use `nextCheckSentence`, with no button. `priceRefetchOptions` already refetches at the resume time (price-ui.tsx:208–210).
- **When failed:** keep one Try again. Use the strip's coarse pattern (`display:inline-block; padding-block:12px; margin-block:-12px`, deals.css:60–63) instead of `pointer-coarse:inline-flex min-h-11`.
- **Copy:** say "this is Steam's price" once. The ledger already reads "Steam price $17.99 at Steam".

**Acceptance:**
- desktop- and phone-dark-game-owned show 0 "Try again" and the next-check time.
- The phone line pitch is ≤ 24 px.
- A new e2e beside smoke.spec.ts:6331 covers `/game/553850` with `otherStoresRetryAt`.

### 2. Phone ledger: the offer price is the smallest number in the row (hierarchy, responsive)
**Evidence:**
- **phone-dark-state-deals-compared** (Hollow Knight, y≈1667):
  - the offer "$35.39" renders at 12 px;
  - the Steam baseline "$59.99" renders at 13 px, so the number being beaten reads larger than the deal;
  - the store name beside it is set in the same bold mono as the price ("$35.39 Epic Games Store"), so the price doesn't lead.
- **Same page:** the three deck rows above show 23 px prices (y≈1093, 1289, 1485). The ledger drops from 23 px to 12 px between neighbouring rows.
- **phone-dark-deals** (Steam fallback): "$14.99" is 12 px, under a 15 px title and a 16 px Buy label (y≈923).
- **Saved rows:** the same (phone-dark-state-deals-saved y≈971).
- **Billboard button:** the phone billboard's primary button says only "Free ↗" (y≈957), right under "Free" in the price. The verb and the store are gone, although the button is 284 px wide.

**Cause:**
- `.deal-results .deal-price { font: inherit }` takes the 12 px ledger font (deals.css:821–824 and :801). `.deal-row .deal-steam-amount { font-size: 13px }` (deals.css:422–427) still applies.
- `.deal-results .deal-price-store` is inline in the same mono run (:831).
- deal-cards.tsx:701–703 shows `.deal-buy-short` ("Free") on the featured slot.

**Fix (below 640 px):**
- **Offer price:** 16 px / 600 / `--foreground`, line-height 20 px.
- **Steam amount and saving:** 12 px. The Steam amount is muted; the saving stays lime.
- **Store name:** 12 px Barlow, muted, not mono or bold.
- **Ledger min-height:** raise it from 38 px to 40 px, so rows don't grow unevenly.
- **Billboard:** the featured slot always uses the full label "Get at Green Man Gaming ↗". Elsewhere, the short free label reads "Get free ↗", not "Free".

**Acceptance (390 px, compared, fallback and saved captures):**
- The offer price's font-size is at least 15 px and larger than the Steam amount's.
- Price left edges sit at x = 26 ± 2.
- No row grows by more than 4 px.
- The billboard button text contains "Get".

### 3. Outage and offline Wishlist: an empty axis and hollow cards (states, visual craft)
**Evidence** (desktop-dark-state-offline-wishlist and desktop-dark-state-outage-wishlist):
- **Chart:**
  - The masthead chart is a bare L-shaped axis (x 1041–1287, y 196–266).
  - The legend under it shows a dashed swatch, "--- Your target $25.00 · Helldivers 2" (y≈297), but no dashed line is drawn. The legend promises a line the plot doesn't have.
- **Cards:**
  - Each card is 390 px tall but holds only "Price unavailable", "Offline", "Target saved", the target and "I own this".
  - There are about 40 px of blank under the price row (y≈665–705) and about 50 px above the button (y≈775–825).
  - On the phone it's about 150 px of blank per card (phone-dark-state-offline-wishlist y≈855–895, 975–1030, 1125–1155).
  - "Price unavailable" and "Offline" sit as two separate words 130 px apart, on baselines 3 px apart (y≈650/653).
- **Notices:** offline, the page-level toast "You're offline. Your saved games are still here…" (y≈995–1060) repeats the summary row (y≈428). That's a fifth and sixth statement after the eyebrow, the chart caption and the cards.

**Cause:**
- `ChartPlot` gets `target` but draws nothing without a y-scale in the outage frame (price-chart.tsx:1014–1024).
- The card keeps its 390 px `min-height` (wishlist.css:167–173) and its always-mounted track slot.
- "Offline" renders in the source slot (wishlist/page.tsx:199–200).
- pwa.tsx:41 shows on every page.

**Fix:**
- **Chart:** with no price data, draw the saved target as the dashed line at the frame's vertical centre, labelled "$25.00 target" at its right end. Drop the empty y-axis tick column. The frame then shows the one fact Gemuzu has.
- **Card price row:** one line, "Offline · price unavailable" (outage: "Price unavailable"), at 14 px in the price slot's 40 px height.
- **Card track slot:** fill it with a target-only track (the lime target tick and "Your target $10.00", no "Now" dot), so the reserved space carries content and nothing moves on reconnect.
- **Toast:** hide the PWA offline toast on routes whose summary already states it (`/wishlist`), or move it into the summary.

**Acceptance:**
- The offline and outage captures draw a dashed target line inside the frame.
- No blank run taller than 32 px inside a card at 390 or 1440.
- The offline state is stated at most three times on /wishlist (eyebrow, summary, cards).
- CLS ≤ 0.02.

### 4. Desktop Steam-fallback masthead: three "Steam sales", two "next check", and a blank band (hierarchy, visual craft)
**Evidence** (desktop-dark-deals, laptop-dark-deals, desktop-light-deals):
- **"Steam sales"** appears three times within 660 px: the eyebrow "Steam sales · other stores unreachable" (y≈140), the status block "STEAM SALES" (y≈149), and the banner "Showing Steam's current sales" (y≈795).
- **"next check about 10:42 AM"** appears in the status block (y≈198) and again in the banner.
- **Blank band:** below the subtitle, y≈260–380 is empty across the whole 1168 px width. The slot keeps the radar's 252 px `min-height`, but the status block fills only y 140–205.

This partly came from my own round-16 spec, which put the next check both in the banner (fix 1) and in the status block (fix 4). Pick one.

**Cause:**
- deals.css:84–91 (`min-height: 252px` for `.deals-fallback-status`).
- deals/page.tsx:917 (eyebrow), :943–960 (status block), :1290–1308 (banner).

**Fix:**
- **At ≥ 900 px:** the status block owns the next check, and the banner says only "Other stores are rate-limiting us. Showing Steam's current sales." Below 900 px, where the block is hidden, the banner keeps the sentence.
- **Eyebrow:** "Other stores unreachable" (the block already says "Steam sales").
- **Fill the band, keeping the height:** add a "Deepest Steam cuts" row of three 120 × 45 capsules with −75% / −56% / −50% under the status lines. Use the deck's art treatment, and link each one to its row. That keeps CLS at 0 and gives the fallback a visual anchor.

**Acceptance (1024 and 1440):**
- No blank region taller than 60 px across the masthead.
- "next check" appears once per page at ≥ 900 px.
- "Steam sales" appears at most twice.
- CLS ≤ 0.03.

## KEEP
- **Pause honesty:** "next check about [time]" with no retry while CheapShark is paused, and one Try again only when a retry can work. Positive Steam-only verdicts stand; misses say partial. The breaker-aware `refetchInterval`.
- **Compared Deals:** the billboard, the three "Beats Steam" deck cards with art, the Offer / Steam / You save ledger, the quieter "No Steam comparison" section, the 1280 pairing on a 56 px price track, and full store names. At 840 the store moves to the seller line and the button says "Buy".
- **Saved catalog:** a per-row "SAVED OCT 29" tag, "Check price at …", no Steam column, and a dated masthead.
- **Fallback:** sorted by discount; one-line "price · was · −%" rows; the phone's full-width Buy; "Stores: Steam only" in the picker's slot; the "Steam search results" wording for searches.
- **Chart:** one frame across loading, sparse, drawn and outage; "Retry history"; "Tracking since today"; "No data" under its band.
- **Everything else:** the Barlow Condensed and Plex Mono pairing; the olive/lime palette; the boot cart; reduced motion; 31–33 ms target-edit feedback; the 44 px FEZ hit box.

## Nitpicks (not blocking)
- **Saved catalog:**
  - "Best deals" keeps curated order: Hades first, the free Stardew third (desktop-dark-state-deals-saved). `dealFallbackSort(options?.sort)` is called without `"discount"` (steam-discovery.ts:616).
  - Rows show no −% or was-price, though the snapshot has `savingsPercent`/`normalPrice`. Show "−65% · saved Oct 29".
- **Uncompared and saved rows:** a 56 px gutter before the art at 840–1440 (laptop-dark-state-deals-compared x 32–88; desktop-dark-state-deals-saved x 136–200). The art shrinks to 64 px inside a 120 px column (deals.css:1126–1129). Use the steam-sale 64 px column (:1330–1331).
- **Radar caption:** "6 beat Steam / 6 of 9 compared" repeats the eyebrow 40 px to its left (desktop-dark-state-deals-compared y≈140 vs 255–271). Keep only "3 can't compare" there.
- **Wishlist low:** "Lowest recorded $6.24 · saved" is undated and reads like "you saved $6.24" (desktop-dark-wishlist y≈741). Use `lowQualifier` → "saved Oct 29" (wishlist/page.tsx:313–321), as game detail does.
- **Wishlist card tail:** still about 45 px of blank on desktop (y≈882–927) and about 55 px on the phone (phone-dark-wishlist y≈1100–1155, 1530–1587). The phone also keeps the gaps of about 70 px and 65 px around the summary (y≈465–533, 597–665).
- **Fallback Track button:** at ≥ 1024 it's 65 px wide with 7 px side padding (desktop-dark-deals x 1231–1296), against 112 px on compared rows. Give it one width across row types.
- **Home:** PRICE ALERTS shows a bare "0" over "Steam only · other stores didn't respond" (desktop-dark-dashboard y≈1098). "0 at Steam" says the same without a lone zero.
- **Fixtures:**
  - The fixture data is implausible to a gamer: Stardew Valley "Steam $54.99", and RDR2, Helldivers 2 and Spider-Man "Not sold on Steam" (ux/deal-fixtures.ts:43–70). Use real prices and genuinely off-Steam titles, so the captures can be judged as a user would see them.
  - Add a 768 compared capture and one light-theme compared capture.
- **Phone billboard:** the art barely shows behind the gradient (phone-dark-state-deals-compared y≈780–995). Only foliage is visible in the bottom-right corner.
