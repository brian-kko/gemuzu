# Opus review: round 15

SCORE: 9.0/10 (9.18 weighted, capped by the layout and states gates)
Categories: 1 9.3 · 2 9.1 · 3 9.2 · 4 9.3 · 5 9.1 · 6 9.4 · 7 9.1 · 8 8.9

(Weighted: 1.395 + 1.82 + 1.38 + 0.93 + 0.91 + 0.94 + 0.91 + 0.89 = 9.18. Round 14 was 9.34, capped by layout.

Round 15 does what both round-14 lists asked:
- the chart's target text now clears the gap band;
- game detail and Deals read freshness once and withdraw a saving at its expiry;
- re-checks start 30 s before expiry against a server that no longer reuses an ageing read;
- a failed re-check backs off for 60 s;
- legacy watches make no claim in the masthead;
- "Lowest seen" keeps today's stored low.

I verified each item in code and in the new e2e tests. The freshness work is the best it has been.

**Evidence caveat.** The audit ran while CheapShark was unreachable. Every default Deals capture is the saved-catalog fallback ("offers saved on 2026-10-29"), and every Wishlist, Home and game page is Steam-only. So there is no billboard, radar, compared ledger, live uncompared rows or ≥ 1280 pairing in any capture. Those surfaces are unchanged from round 14 apart from item 7, which I scored from code and e2e. 9.5 can't be awarded until a capture shows the happy path again (rerun the audit, or give the default captures a CheapShark fixture).

The outage did expose real defects in states every guest will hit whenever CheapShark rate-limits or fails:
- **Layout:** the item-7 fix keeps the uncompared Buy link on one line by **ellipsizing the store name**, at every width from 768 to 1440.
- **Verdicts:** a Steam-only check (13 of 14 stores failed) still produces page-level "Waiting for a drop" and "Nothing has hit your targets yet" verdicts.
- **Outage masthead:** it shows a placeholder control that never resolves.)

Gates: honesty P · a11y P · layout **F** · stability P · states **F** · touch P
- **honesty P:**
  - Saved catalog offers are labelled "Saved price" in every row, under a banner that dates them (desktop-dark-deals y≈705). No saving is claimed from them.
  - The catalog low reads "Lowest recorded $6.24 · saved" (desktop-dark-wishlist y≈684–706). Game detail says "Lowest recorded (saved 2026-10-29)".
  - Game detail's Steam-only state says "Other stores couldn't be checked right now; this is Steam's price" (desktop-dark-game-owned y≈675).
  - Deals rejects reads more than 2 min ahead (deal-comparison.ts:104–109).
  - The game-detail ledger now needs `state !== "cached" && reads.comparison` (game-hub.tsx:380–381, 631).
  - No "lowest ever" without live history.
  - The Steam-only verdicts in the states gate are a coverage problem, not a false price, so I score them under states and trust.
- **a11y P:** 0 serious/critical axe findings in 111 captures, and 25/25 focus stops are visible. Truncated Buy links keep the full store in `aria-label` (deal-cards.tsx:653). The today mark has `aria-description` "Change since …".
- **layout F:** store names are cut off in the Deals ledger's primary action, in the default captures at every width ≥ 768:
  - desktop-dark-deals (1440): "Check price at Epic Games St…" (y≈969) and "Check price at Green Man Gam…" (y≈1145), while the title column has about 260 px empty (x≈430–690).
  - laptop-dark-deals (1024): 4 of 9 rows ("GameBi…", "Epic Ga…", "Green …").
  - split-dark-deals (840): 5 of 9 rows ("Check price at Game…", "Epic G…", "Fanat…", "Green…").
  - tablet-dark-deals (768): 5 of 9.

  This is `text-overflow: ellipsis` on `.deal-buy-full` (deals.css:1114–1117) in a `5 / -1` span (:1097). The store name is the only thing that tells these links apart. The new e2e test asserts `labelFits` (smoke.spec.ts:1499–1500), but only with store 21 (WinGameStore), so the team's own criterion fails on real store names. See fix 1.
- **stability P:**
  - 0 non-simulated console errors or failed requests.
  - Worst CLS is 0.091 (desktop empty Library), then 0.086 (desktop offline Wishlist) and **0.066 (phone Wishlist, the worst default page)**, from the loading→sparse jump in fix 3.
  - Idle pages no longer blink alerts: the re-check comes 30 s before expiry, and the server reuse window is TTL − 90 s (price-ui.tsx:185–212; steam-discovery.ts:44–60, 294–298, 787–791).
- **states F:**
  - **(a) Partial outage gives verdicts, not a next step.** With only Steam answering:
    - Home says "No price alerts right now", "Waiting for a drop" ×2 and "PRICE ALERTS 0" (desktop-dark-dashboard y≈140, 566, 669, 1215);
    - Wishlist says "Nothing has hit your targets yet." with "Check prices now" (desktop-dark-wishlist y≈368);
    - the Deals strip says "Nothing on your wishlist is at a price worth buying yet." (desktop-dark-deals y≈504).

    None of them offers Try again for the failed stores. Only the Wishlist cards say "Other stores couldn't be checked". Cause: `verified = live || steam-only` (price-ui.tsx:294) feeds `fresh` (:317) and `checked` (:344). This is the same class of defect as astra's round-14 fix 3 (a definitive no-hit verdict without the checks to support it). See fix 2.
  - **(b) The outage masthead keeps a placeholder that never resolves.** desktop-dark-state-outage-wishlist has an empty bordered pill (x≈1206–1304, y≈129–157), and phone-dark-state-outage-wishlist has a 134 × 46 one (x≈240–374, y≈253–299). The dashed "saved target" line at y≈235 has no label, value or game. `.price-chart-unavailable` hides the skeleton *spans*, not the `.price-chart-periods` container's border (wishlist.css:35–42). See fix 3.
- **touch P:** 0 phone targets under 44 px. Phone inline price links are `inline-flex`, and short titles get 4 px of padding (styles.css:2302–2314).

## Previous blocking fixes: resolved / partial / not

**Opus, round 14**

| Fix | Status | Round-15 evidence |
|---|---|---|
| **1**: target label on the hatched gap band | **Resolved; new label ambiguity** | **Done:**<br>- `clearsGaps` tests the target text box against every gap rect and gap label with a 3 px margin (price-chart.tsx:494–523). On a hit, the target moves to the caption: "--- Your target $25.00" in every gap-target capture (desktop, laptop, split, tablet, phone, both themes).<br>- The audit measures text vs band with the same margin (audit.spec.ts:314–325).<br>**New:** the "No data" label is lifted to `targetY − 4` whenever the target is near the band (price-chart.tsx:406–409). It now sits about 7 px above the dashed target line and about 25 px above the band it describes (desktop-dark-wishlist-gap-target: text y≈235, target y≈242, band y≈258–266), so it reads as a caption for the target (fix 5). |
| **2**: uncompared Buy overflows into Find; wraps everywhere | **Partial: overflow fixed by clipping** | **Done:**<br>- No overflow, one line, and ≥ 8 px to Track/Find (smoke.spec.ts:1441–1528).<br>- Art is right-aligned in its track, and the actions take the save cell (deals.css:1097).<br>- The ≥ 1280 pairing and the ≤ 40% tier height are asserted in e2e but appear in no capture.<br>**New:** the store name is ellipsized (layout gate, fix 1). |
| **3**: expiry re-check gap; alerts vanish and return | **Resolved** | **Done:**<br>- `PRICE_RECHECK_LEAD_MS = 30_000`; `staleTime` and `refetchInterval` fire at `left − 30 s` (price-ui.tsx:185–212).<br>- `PRICE_REUSE_MS = TTL − 90 s` for appdetails and CheapShark `games?id` (steam-discovery.ts:49, 294–298, 787–791).<br>- `usePriceDeadline` re-renders at the exact expiry.<br>**Gaps:**<br>- The e2e test still checks that the saving is present at 5:05, not that it never left (smoke.spec.ts:5466–5497).<br>- Deals' Steam quote cache (`priceCache`, steam-discovery.ts:533) still reuses for the full TTL, and Deals has no pre-expiry re-check (nit). |
| **4**: loading masthead blank; today's mark a plain dot | **Partial** | **Done:**<br>- Loading draws the frame (axis, target, caption, low slot). The fixture asserts loading vs drawn height within 4 px at five widths (audit.spec.ts:842–863).<br>- Today's mark is a ring with a directional arrow (`data-direction="up"`).<br>**Still open:**<br>- When history comes back **sparse** (the common case, since snapshots are sparse), the page jumps up 43 px on desktop and 109 px on phone.<br>- The outage keeps a placeholder pill (fix 3).<br>- The arrow is about 4 px inside an 11 px paper ring and reads as an icon, not an arrowhead (fix 5). |

**astra, round 14**

| Fix | Status | Evidence |
|---|---|---|
| **1**: one freshness result per render | **Resolved** | **Done:**<br>- Game detail reads `priceFreshness(prices, connection.now)` once for the ledger and the age label, and `usePriceDeadline(nextPriceExpiry(…))` advances the shared clock 20 ms after the earliest read expires (game-hub.tsx:380–381, 631).<br>- Deals sets a timer to the next expiry (deals/page.tsx:577–595) and rejects reads > 2 min ahead.<br>- New e2e tests cover both.<br>**Nit:** the headline still reads `Date.now()` inside `priceState` and `steamDelta` (price-ui.tsx:125, 492) while the ledger reads `connection.now`. They agree except for a ≤ 20 ms window, or longer if a background tab throttles the timer. Pass one `now`. |
| **2**: legacy edition watch in the masthead | **Resolved** | `target` is `undefined` under `needsBaseGameTargetConfirmation`, so there's no heading verdict. The title comes from `watchTitle` (price-chart.tsx:130–134). |
| **3**: count fresh checks explicitly | **Resolved for aged reads; open for Steam-only** | **Done:**<br>- Wishlist says "No current prices to compare yet." / "No target hits among X of N games checked." (wishlist/page.tsx:420–428, 618–627). The Deals strip matches (deals/page.tsx:145–155).<br>- An e2e test with 9-min reads asserts there's no verdict.<br>**Open:** Steam-only rows count as fresh (states gate, fix 2). |
| **4**: back off after a failed re-check | **Resolved** | `errorUpdatedAt > dataUpdatedAt → 60_000` (price-ui.tsx:203). The e2e test sees no request for 20 s and one at 60 s; manual Try again stays immediate. |
| **5**: lowest seen loses today's stored low | **Resolved** | The minimum is taken over stored points and the live read before the live mark replaces the day (price-chart.tsx:237–248), with an e2e test. |
| **6**: gap rectangle in the target collision test | **Resolved** | See Opus 1. |

## What improved
- **Freshness is now correct at the boundary, not just eventually.**
  - Claims expire at their own deadline.
  - Re-checks land before expiry, against a server that fetches anew.
  - Failures back off.
  - A page with only aged data says so instead of giving a verdict.

  This was the longest-running honesty thread in the council, and it's closed for full checks.
- **The chart's labels no longer collide.** The target text, gap labels, today label and today mark are all collision-tested, and the caption fallback with its dashed swatch reads cleanly at 390 and 840 (split-dark-wishlist-gap-target, phone-dark-wishlist-gap-target).
- **The fallback states hold together.**
  - Deals' saved catalog is dated and labelled, never compared.
  - Game detail's Steam-only note is explicit.
  - The game outage card has a real Try again button (desktop-dark-state-outage-game).
  - Offline Deals offers "Open wishlist / Open library" (desktop-dark-state-offline-deals).
- **Touch.** Phone inline price links and short titles now meet 44 px without changing the text layout.

## BLOCKING FIXES

### 1. The Deals ledger ellipsizes the store name in its main action (layout gate)
**Evidence:**
- **Captures:** "Check price at Epic Games St…" and "Check price at Green Man Gam…" at 1440 (desktop-dark-deals y≈969 and y≈1145; desktop-dark-state-empty-deals y≈1050 and y≈1226). It's 4 of 9 rows at 1024 and 5 of 9 at 840 and 768 ("Check price at Game…" can't be told apart from GamersGate or GameStop).
- **Cause:** `.deal-row[data-uncompared] .deal-buy-full { overflow: hidden; text-overflow: ellipsis }` (deals.css:1114–1117) inside actions spanning only columns 5–6 (`grid-column: 5 / -1`, :1097).
  - At 840 that leaves about 190 px for the link (82 + 6 + 154 − 44 − 8). "Check price at Green Man Gaming ↗" needs about 255 px, and live "Buy at Green Man Gaming ↗" about 200 px.
  - The Steam cell (106 px at 840, 152 px at 1440) holds only a short chip or "No match".
  - At 840 the title column has about 110 px spare, and every row has a 40 px blank before the right-aligned art (x≈24–64).
- **Test gap:** the e2e check passes only because its fixture uses store 21 (WinGameStore, smoke.spec.ts:1449).

**Fix (≥ 768):**
- **Give the action two more columns:** move the Steam status into the title cell's second line (12 px muted: "No Steam match", "Not sold on Steam" or "Saved Oct 29"), hide the Steam cell for `[data-uncompared]` rows, and set `.deal-row[data-uncompared] .deal-actions { grid-column: 4 / -1 }`.
  - That gives the link about 302 px at 840, about 380 px at 1024 and 526 px at 1440. Every CheapShark store name fits.
- **Never clip the label:** delete the ellipsis rule. If a name still can't fit, drop the verb ("Green Man Gaming ↗"), not the store; the full `aria-label` already carries the verb.
- **Titles:** use `text-wrap: pretty` on two lines instead of the one-line ellipsis on `.deal-row-title-text` (:1085–1089). An edition suffix is the identity of an uncompared offer.
- **Test:** run the e2e test with the store set {Green Man Gaming, Epic Games Store, GameBillet, Fanatical} and with saved-catalog rows, at 768, 840, 1024, 1280 and 1440.
- **Acceptance:** no `.deal-buy-full` with `scrollWidth > clientWidth` in any capture, and add that check to the audit's clipped-text gate.

### 2. A Steam-only check produces page-level "no hit" verdicts with no next step (states gate)
**Evidence (default captures; CheapShark failed, Steam answered):**
- **Home** (desktop-dark-dashboard):
  - eyebrow "No price alerts right now" (y≈140);
  - "Waiting for a drop · $14.99 above your target" for both watches (y≈566, 669);
  - "PRICE ALERTS 0" (y≈1215);
  - hero copy promising "prices from 14 stores, not just Steam" (y≈245–271).

  Nothing on the page says 13 of the 14 stores didn't answer.
- **Wishlist** (desktop-dark-wishlist): "Nothing has hit your targets yet." with "Prices checked just now · Check prices now" (y≈368–369). The cards say "at Steam · Other stores couldn't be checked", and then "No live Steam comparison" under a live Steam price (y≈580–624; wishlist/page.tsx:171), which contradicts it.
- **Deals strip** (desktop-dark-deals y≈504): "Nothing on your wishlist is at a price worth buying yet."
- **Why it matters:** a watcher with a $25 target and a $19.99 GOG sale is told "Waiting for a drop" exactly when Gemuzu couldn't look. That defeats the product test (PLAN.md §0: cross-store, not just Steam).
- **Cause:** `verified = state === "live" || state === "steam-only"` (price-ui.tsx:294) sets `fresh` (:317), and that feeds `checked`, the Home eyebrow (page.tsx:481–485) and the Deals strip. `AlertBadge` falls through to "Waiting for a drop" for any non-hit (price-ui.tsx:409–418).

**Fix:**
- **Positive vs negative verdicts:** a Steam-only price may still raise a **positive** alert (Steam at or below target is a live fact). It can't support a **negative** one.
  - Add `coverage: "full" | "steam-only"` to each row.
  - `checked` (the verdict denominator) counts only `full` rows.
  - Steam-only rows join a new `partial` list with a Try again that refetches them.
- **Copy:**
  - **Wishlist summary:** "Only Steam answered for 2 of 2 games; none is at your target there. · Try again" (button retries the Steam-only rows).
  - **Deals strip:** "Only Steam could be checked; other stores didn't respond. · Try again".
  - **Home eyebrow:** "Steam prices only right now", not "No price alerts right now". Show the PRICE ALERTS metric with the caption "Steam only · other stores didn't respond".
  - **Home and Wishlist badges for a Steam-only non-hit:** "Above target on Steam", with `data-alert-state="UNKNOWN"`. Keep "Target met" when Steam meets it.
- **Cards:** in `steam-only`, drop "No live Steam comparison". The line above already says "at Steam · Other stores couldn't be checked"; append " · Try again" there.
- **Test:** e2e with CheapShark failing and Steam at $39.99 against a $25 target:
  - Home has no "Waiting for a drop" and no "No price alerts right now";
  - Wishlist's summary contains "Only Steam" and a "Try again" button;
  - with Steam at $9.99, the "Target met" badge still shows.

### 3. The Wishlist masthead's outage and sparse states: a placeholder that never resolves, an unlabelled line, and a 43–109 px jump
**Evidence:**
- **Outage** (desktop-dark-state-outage-wishlist, phone-dark-state-outage-wishlist): an empty bordered pill at the top right (desktop x≈1206–1304, y≈129–157; phone 134 × 46 at y≈253–299), and a dashed line across an empty frame with no game, value or label.
  - With two watches ($10 and $25), the line doesn't belong to anything. The line is drawn at a hard-coded `M 57 57` (price-chart.tsx:813), not at a price.
  - The pill is `.price-chart-periods.price-chart-skeleton-periods`. The outage rule hides its spans but not its border (wishlist.css:35–42).
- **Loading copy:** the loading capture already shows the outage caption "Price history returns when store prices load", because `unavailable={pricesUnavailable || pending}` (wishlist/page.tsx:603).
- **Sparse:** the default captures (one observation, "Tracking since Dec 6 · 1 price observed") render four lines of 12 px text and no frame.
  - Coming from the loading frame, the content below jumps **up 43 px on desktop** ("Showing sample games" y 375 → 332) and **109 px on phone** (494 → 385).
  - phone-dark-wishlist CLS is 0.066, the worst default page.
  - Snapshots are sparse until the M4 poller (docs/known-issues.md), so this is what most guests will see.

**Fix:**
- **One frame for loading, sparse, drawn and outage:**
  - **Header:** the game's name as text (or the picker once there are ≥ 2 games) and the period group only when any period is drawable. Never an empty skeleton in a settled state: add `.price-chart-unavailable .price-chart-skeleton-periods { visibility: hidden }`, or better, don't render it.
  - **Plot, sparse:** the axis, the target line at its real value against today's price, and today's mark, with "1 price observed · the line starts on the second day" inside the plot at the gap-label size.
  - **Plot, outage:** the axis only, with no dashed line unless the plot has a price scale. Put "Your target $25.00 · Helldivers 2" in the caption with the dashed swatch.
- **Caption copy:** loading "Loading price history…", outage "Price history returns when store prices load. · Try again".
- **Acceptance:**
  - masthead heights for loading, sparse, drawn and outage within 4 px at 390, 840, 1024 and 1440 (extend audit.spec.ts:842–863 to a sparse fixture and the outage);
  - phone-dark-wishlist CLS ≤ 0.02;
  - no `.price-chart-skeleton-*` visible once `aria-busy` clears.

### 4. The saved-catalog ledger keeps the live comparison's columns: "Saved price" sits under "Steam", "You save" sits over Check price
**Evidence:**
- **Headers:** desktop-dark-deals, laptop-dark-deals, split-dark-deals, tablet-dark-deals and desktop-dark-state-empty-deals all keep the header "Offer · Steam · You save" (desktop y≈760).
  - Every row puts an amber "Saved price" chip in the **Steam** column (x≈841–921). It reads as "Steam: saved price", a statement about Steam's price.
  - The "You save" header sits over "Check price at …" links. Nothing is saved, and the page rightly doesn't compare.
- **Banner:**
  - The date is ISO ("saved on 2026-10-29").
  - At 768 and 390, the 44 px "Try again" inflates its line box: 36 px leading against 23 px on the other lines (tablet-dark-deals y≈694/730; phone-dark-deals y≈826/862).
  - The masthead's right half is empty because the radar is rightly withheld.
- **Cause:** `SteamQuoteLine` renders the saved chip in the Steam cell (deal-cards.tsx:207–214), and the ledger header doesn't change when `cached` (deals/page.tsx:1104–1106).

**Fix:**
- **Header when `cached`:** "Saved offer" over the price and nothing over the Steam or You save columns. With fix 1, saved rows' actions span from column 4.
- **Chip:** move it into the price cell as a 10 px uppercase tag above the amount, "SAVED OCT 29" (like the "EDITION" tag), keeping "Saved price" in `sr-only` text.
- **Banner copy:** "Live store prices didn't load. These offers were saved Oct 29; check the store for today's price. Try again".
- **Banner Try again:** `display: inline-block; padding-block: 12px; margin-block: -12px` so the hit area stays 44 px without growing the line.
- **Masthead while `cached`:** "Saved offers · Oct 29" in the radar's slot, 14 px muted, top-aligned with the heading, so the hero doesn't read as broken.

### 5. The chart's two annotations still mislead: "No data" labels the target line, and today's arrowhead reads as an icon
**Evidence:**
- **"No data":** in desktop-dark-wishlist-gap-target (and at 840, 1024 and 390, both themes), the label sits about 7 px above the dashed target line (y≈235 vs 242) and about 25 px above the hatched band it describes (y≈258–266). Read top to bottom, "No data" labels the target.
  - Cause: `gapLabelY = min(bandY − 4, targetY − 4)` whenever the target is within 16 px of the band (price-chart.tsx:406–409).
- **Today's mark:** an 11 px paper-coloured ring with a 1.5 px dot and an arrow of about 4 px inside (price-chart.tsx:666–688). At 1× it reads as a radio or alert glyph (crop of x≈1276–1298, y≈185–207), not as the end of a price line. With the usual gap before today, no line reaches it.
- **Duplication:** "Today $60.00" in the plot duplicates the caption's "Dec 6 · $60.00 at Steam" 100 px below.

**Fix:**
- **Gap label:** keep it tied to the band. Render it below the axis, centred under the band at `axisY + 12` when it clears both axis-date boxes (there are 130+ px free between "Since Nov 23" and "Dec 6" at every width). Otherwise drop the text and add "▨ No data" to the caption legend with the hatch swatch. Never move it toward the target.
- **Today's mark:** a solid `--signal` triangle, 10 px wide and 9 px tall, pointing in the direction of change, with a 1.5 px `--background` stroke for separation and no ring at rest. The 10 px focus ring appears on focus only. For "same", draw a 9 px right-pointing triangle.
- **Caption:** when the inline "Today $60.00" label shows, shorten the caption to "at Steam · checked just now".
- **Audit:** add "gap label centre y ≥ band top" to the chart gate.

## KEEP
- **Freshness:**
  - `PRICE_RECHECK_LEAD_MS` (30 s) with `PRICE_REUSE_MS` (TTL − 90 s);
  - `usePriceDeadline` at each claim's own expiry;
  - the 60 s back-off with an immediate manual retry;
  - "No current prices to compare yet." / "No target hits among X of N games checked.";
  - the 2 min skew tolerance on Deals;
  - "Last checked N min ago", never an outage, for an aged read;
  - `ONLY_STEAM` only from a live check.
- **Honesty:**
  - the saved catalog dated and never compared;
  - "Lowest recorded · saved" vs "Lowest seen · since …" vs a dated CheapShark "Lowest ever";
  - legacy edition watches with no target claim until confirmed, in cards and in the masthead;
  - game detail's Steam-only note.
- **Chart:**
  - the text-box collision tests with caption fallback (3 px);
  - the band on the axis strip;
  - the most-history default with a picker;
  - periods only when they add coverage;
  - the loading frame at the drawn footprint;
  - `aria-description` "Change since …".
- **Deals:**
  - compared offers lead, with uncompared offers after the labelled divider;
  - one denominator for the eyebrow and radar;
  - the right-aligned 64 × 30 art;
  - actions using the empty save cell;
  - phone 44 px inline price links and titles;
  - "Not sold on Steam" with no Retry;
  - package-ID grouping;
  - Retry named for its game.
- **Everything else:**
  - the Home layout and copy;
  - Library cards;
  - Updates chips and patch counts;
  - the game page's price-first grid and its outage card with Try again;
  - offline Deals with "Open wishlist / Open library";
  - Barlow Condensed with Plex Mono;
  - the olive/lime palette;
  - reduced motion.

## Nitpicks (not blocking)
- **Deals has no pre-expiry re-check.** `searchDeals` and `getSteamPrices` don't use `priceExpiryOptions` (deals/page.tsx:322–333, 476–483), and the Steam `priceCache` reuses for the full TTL (steam-discovery.ts:523–534). An idle Deals tab withdraws every saving at 5 min, correctly now, and doesn't get them back until focus. Re-check 30 s before the oldest offer or quote read and cap `priceCache` reuse at `PRICE_REUSE_MS`.
- **Freshness clock:** pass `connection.now` into `priceState` and `steamDelta` so the headline and ledger share one clock (price-ui.tsx:125, 492).
- **E2E:** the re-check test should prove the claim never left. Record the region's text with a `MutationObserver` across 4:31–5:05 and assert no "Last checked" appears (smoke.spec.ts:5466–5497).
- **Filter count copy:** "3 hidden by your filters" shows with "All deals" selected; the filter is the default "Hide games I already own", behind More filters. Say "3 you own are hidden · Show".
- **Dates:** ISO dates in user copy: "saved on 2026-10-29" (Deals banner) and "Lowest recorded (saved 2026-10-29) $17.99" (game detail y≈602). Use "Oct 29", and put the value before the qualifier: "Lowest recorded $17.99 · saved Oct 29".
- **Wraps:**
  - phone "Lowest seen $20.00 · since Nov / 23" leaves "23" alone (phone-dark-wishlist-gap-target y≈884–904); use `white-space: nowrap` on the date;
  - 840 sparse masthead "$14.99 above your / target" (split-dark-wishlist y≈185–203).
- **Gap-target card:** a blank line of about 40 px between "$60.00 Only Steam listed a price" and "$35.00 above your target" (desktop-dark-wishlist-gap-target y≈615–650). The reserved comparison line is empty when `onlySteam`; collapse it.
- **Steam-only action:** game detail's Steam-only note has no Try again (desktop-dark-game-owned y≈675).
- **Carried over** (already in known-issues): the radar caption orphan; phone compared-row blank; the Home excerpt with no ellipsis; outage cards' double blank; naming the single unchecked game; "Still checking Steam · Retry"; the phone nav badge overlap; the billboard "Buy at Gamesplanet" wrap; 840 Updates chips; 840 game buttons; the "+ Wishlist" accessible name; game detail's Try again refetching news.
