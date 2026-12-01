# Opus review: round 14

SCORE: 9.0/10 (9.34 weighted, capped by the layout gate)
Categories: 1 9.5 · 2 9.2 · 3 9.5 · 4 9.2 · 5 9.1 · 6 9.4 · 7 9.5 · 8 9.3

(Weighted: 1.425 + 1.84 + 1.425 + 0.92 + 0.91 + 0.94 + 0.95 + 0.93 = 9.34. Round 13 was 9.26 with no cap. Round 14 fixes the substance of both round-13 reviews:
- an aged price is no longer an outage;
- the Wishlist masthead draws history;
- Deals' eyebrow and radar agree;
- compared offers lead the ledger.

Two new overlaps cap it at 9.0. Both are geometry bugs from this round's worker output, and both are in default happy-path captures:
- the chart's "Your target $25.00" label is drawn across the hatched "no data" band at every width and in both themes;
- the new uncompared "Buy at WinGameStore ↗" link runs into the Find button at 768, 840 and 1024.

The audit gates miss both. The chart gate compares text boxes only with other text boxes, and the clipped-text gate checks clipping, not overflow into a neighbour.)

Gates: honesty P · a11y P · layout **F** · stability P · states P · touch P
- **honesty P:**
  - "Only Steam listed a price" now needs a live check. `steamDelta` returns it only when `state === "live"` and the comparison is fresh (price-ui.tsx:445–455), and Wishlist's `onlySteam` needs `state === "live"` (wishlist/page.tsx:73–76). Home and Wishlist now give Hades the same sentence (desktop-dark-dashboard y≈588, desktop-dark-wishlist y≈634).
  - A stale Steam baseline on game detail gets its own "checked N min ago" (game-hub.tsx:177–185).
  - "History unavailable" is gone. Where snapshots exist, the card shows "Lowest seen $20.00 · since Nov 18" (desktop-dark-wishlist-gap-target y≈670–692). It never says "lowest ever" there. The CheapShark low is dated: "Lowest ever $6.24 · Sep 2025".
  - No saving is shown from a stale input in any capture.
- **a11y P:**
  - axe finds 0 serious or critical issues in 106 captures, and all 25 focus stops show focus.
  - Ledger Retry is named "Retry the Steam check for {title}" (deal-cards.tsx:239–243). The chart picker is labelled "Game to chart". The "Edition" tag is `aria-hidden`, and "Steam edition" stays in the accessible text.
- **layout F** (two overlaps; details in fixes 1 and 2):
  - **Chart:** "Your target $25.00" is drawn over the hatched gap band in desktop-dark-wishlist (label x≈1045–1171, band x≈1085–1280, both at y≈255–265), desktop-light-wishlist, laptop-dark-wishlist, split-dark-wishlist (label x≈617–743 lies entirely on the band) and phone-light-wishlist / phone-dark-wishlist (y≈374–386).
    - At 840 and on phones, the hatch runs through "$25.00" like a strikethrough. In this app a struck price means a "was" price (GOG ~~$59.99~~ on the game page).
  - **Deals:** the uncompared Buy link's "↗" and its underline enter the Find button:
    - laptop-dark-deals: arrow x≈898–908, Find border x≈906, y≈2568;
    - split-dark-deals: arrow x≈757–766, Find x≈764, y≈2483;
    - tablet-dark-deals: arrow x≈683–694, Find x≈692, y≈2637.
    - At 1440 the gap is 2 px (desktop-dark-deals x≈1182 vs 1184).
- **stability P:** 0 non-simulated console errors or failed requests. Worst page CLS is 0.043 (tablet Wishlist), then 0.034 (laptop Deadlock). The 1 s price clock is gone (price-ui.tsx:50–55, back to 30 s). Leftover: an expiry re-check briefly removes alerts on idle pages (fix 3).
- **states P:**
  - Aged reads no longer count as unchecked. `failed` means `isError`, catalog data or offline (price-ui.tsx:256–262), and e2e asserts "Last checked 5 min ago" with no outage copy (smoke.spec.ts:5300–5326).
  - The outage masthead keeps the drawn history with the target in the caption (desktop-dark-state-outage-wishlist).
  - Over-cap and queue-full edition lookups stay `pending` (edition-match.ts:163–167, 279–281).
  - The partial-coverage sentence ends with a full stop.
  - Leftover: the loading masthead is still text over a blank block (fix 4).
- **touch P:** 0 phone targets under 44 px. Phone Find, bookmark and Retry are 44 × 44, and the chart picker and period buttons are 44 px on coarse pointers.

## Previous blocking fixes: resolved / partial / not

**Opus A, round 13**

| Fix | Status | Round-14 evidence |
|---|---|---|
| **1**: Wishlist masthead shows no chart; gap band at the low price | **Mostly resolved; new overlap** | **Done:**<br>- The default chart is the watched game with the most history, with a picker. desktop-dark-wishlist draws Helldivers 2's Nov 18–19 $32.99 segment, a gap, and today's mark.<br>- The outage capture keeps the drawn history.<br>- The caption is now "$26.76 today · GameBillet", so the target gap appears once, in the header.<br>- The band sits on the axis strip (`bandY = axisY - 8`, price-chart.tsx:352–354).<br>**New:** the target label now lands on that band (fix 1).<br>**Still open:** the loading masthead is text plus a blank block (fix 4). |
| **2**: 1 s price clock; expiry never refetches | **Resolved, with a side effect** | **Done:**<br>- The clock is back to 30 s.<br>- `priceExpiryOptions` sets `staleTime` and `refetchInterval` from the oldest upstream read, with a 60 s back-off when the server answers with a read that's already expired (price-ui.tsx:163–200). Game detail uses it too (game-hub.tsx:343–347).<br>**Side effect:** the re-check fires 1 s *after* expiry, and the server still reuses reads for the full TTL, so each cycle has a window where alerts vanish and return (fix 3).<br>**Nit:** `DealsPage` still runs its own 30 s interval (deals/page.tsx:270). |
| **3**: Deals' lower half undifferentiated; eyebrow vs radar | **Mostly resolved** | **Done:**<br>- The eyebrow reads "**12** beat Steam · 12 of 24 compared" at every width, and the radar repeats that line (deals/page.tsx:732, 760–764; price-radar.tsx:270).<br>- A "No Steam comparison · 12 offers" divider is followed by 64 × 30 art and 14 px muted titles.<br>- Phone uncompared rows drop the ledger `min-height` (deals.css:1079).<br>- Phone Deals is 4,724 px (was 5,275).<br>**Still open:** at 1440, the uncompared tier is about 57% of the ledger's height (y≈1985–2710 of 1421–2710), because every Buy link wraps onto two lines (fix 2). |
| **4**: Mid-width controls cramped | **Resolved; new collision** | **Done:**<br>- 768–1023 uses the 44 × 44 bookmark (deals.css:866–875).<br>- "EDITION" is a 10 px tag above the amount (laptop-dark-deals, split-dark-deals).<br>- The 768 cards show three title lines ("One Punch Man: A / Hero Nobody Knows / Deluxe Edition").<br>- The 1024 title column is about 292 px.<br>**New:** the uncompared Buy link overflows its 104 px cell (fix 2). |
| **5**: Over-cap lookups marked failed; missing full stop | **Resolved** | Over-cap offers keep `pending` (edition-match.ts:279–281), and a full queue publishes `pending` (:163–167), with an API test. Both sentences end with a full stop. Not done: naming the single unchecked game (nit). |

**Opus B, round 13 (astra's lens)**

| Fix | Status | Evidence |
|---|---|---|
| **1**: aged price shown as an outage; no refresh; skew; 1 s clock | **Resolved for the gate** | **Done:**<br>- Aged rows are no longer `failed`, and the outage copy needs a real failure.<br>- Reads up to 2 min in the future count as fresh (`CLOCK_SKEW_TOLERANCE_MS`, price-freshness.ts:4–5, 23), and `readExpiresIn` clamps future reads to now.<br>- The re-check is tested at /wishlist and /game (smoke.spec.ts:5265–5298).<br>**Still open:** "cap server reuse at about 60 s" wasn't done, which causes the claim gap in fix 3. A device clock more than 5 min ahead still never shows a live price (acceptable). |
| **2a**: "Only Steam listed a price" from the Steam-only fallback | **Resolved** | `state === "live"` is required on both paths (see the honesty gate). |
| **2b**: stale Steam baseline under a fresh stamp | **Resolved** | The baseline row shows "checked 9 min ago" when `!comparisonFresh`. **Nit:** no e2e asserts the new `.baseline-age` text; the 9-minute "steam" case only checks that no saving appears. |
| **2c**: Home and Wishlist disagree about Hades | **Resolved** | Both say "Only Steam listed a price". The Deals strip hides it as meta (deals/page.tsx:196–200). |
| **3**: "History unavailable" next to a drawn chart | **Resolved** | "Lowest seen · since …" from observations, "Not known yet" otherwise, and a dated CheapShark low. |
| **4**: unnamed Retry; over-cap / queue `failed` | **Resolved** | See the a11y and states gates. |
| Nits: Home legacy badge, `priceCheck.refetch()`, newest-read summary, "ed.", 840 gap, migrated slot | **Mostly open** | "ed." is fixed. Game detail's price "Try again" still calls `game.refetch()` (game-hub.tsx:490, 553, 604). Wishlist's "Prices checked" still uses the newest read (price-ui.tsx:283–291). |

## What improved
- **The expiry model is finally state-correct.** An aged read is "Last checked N min ago", never "Couldn't reach the stores". The page re-checks on its own, and skew no longer turns a fresh read into an outage. One helper sets the expiry for Wishlist, Home, the Deals strip and game detail.
- **Wishlist's masthead is a chart again.** The default game is the one with history to show, a picker reaches the rest, an outage keeps the drawn line, and "Lowest seen $20.00 · since Nov 18" is an honest observed figure.
- **Deals answers its question first.**
  - One denominator runs from the eyebrow through the radar.
  - The compared rows come first, and the uncompared tier is visibly secondary: quieter titles, small art, text-link Buy.
  - Phone Deals lost about 550 px.
- **Mid widths read as designed:**
  - the bookmark Track at 768–1023;
  - the "EDITION" tag instead of "ed.";
  - three-line card titles at 768;
  - a title column 120 px wider at 1024.
- **Copy agrees across surfaces.** The shared `ONLY_STEAM` constant, the dated lows and the full stops all match.

## BLOCKING FIXES

### 1. The chart's target label is drawn on the hatched gap band (layout gate)
**Evidence:**
- **Captures:** desktop-dark-wishlist and desktop-light-wishlist (label x≈1045–1171 and band x≈1085–1280, both at y≈255–265), laptop-dark-wishlist, split-dark-wishlist (the band runs under the whole "Your target $25" text) and phone-light-wishlist / phone-dark-wishlist (y≈374–386).
- **It's the default capture:** the fixture is the default sample data, so every guest sees it on first visit.
- **Cause, step 1:** `targetOffset` flips the label *below* the line whenever today's mark is within 14 px of the target's **y** (price-chart.tsx:383–388). It ignores x: the label sits at `plot.left + 4`, and today's mark is at `plot.right`, about 240 px away.
- **Cause, step 2:** `targetY` here equals `plot.bottom` (`height - 35`), so the label's box (`height - 35` to `height - 20`) overlaps the band (`height - 27` to `height - 19`).
- **Why the guard misses it:** `captionTarget` (:472–480) checks the right edge, today's mark and the gap labels, but not the gap rects.
- **Also redundant:** the y-axis minimum label "$25.00" (:560–562) is the target value, so "$25.00" appears twice, 12 px apart.

**Fix:**
- **Flip only on a real collision:** flip below only when the above-line `textBox` actually intersects a mark box (use `intersects`, not a y-distance).
- **Guard the band:** add the gap rects (`{left, right, top: bandY, bottom: axisY}`) to the `captionTarget` test. If the below-line box would meet any gap rect, or `targetY + 12 + 3 > bandY`, put the target in the caption (the existing dashed-swatch line).
- **Axis label:** when the axis minimum equals the target, drop the axis label and let the target label carry the value.
- **Audit:** extend the chart gate so that no `text` box inside `.price-chart-plot` intersects a `.price-chart-gap` rect (inset 1 px), at 390, 840, 1024 and 1440, in both themes.
- **Acceptance:** in desktop-dark-wishlist and split-dark-wishlist, the target label sits above the dashed line (or in the caption) with ≥ 3 px clear of the band.

### 2. The uncompared Buy link overflows into Find at 768–1279 and wraps at every width (layout gate)
**Evidence:**
- **Overlap:** the "↗" and its underline cross the Find border at 768, 840 and 1024 (coordinates in the layout gate). At 1440 they're 2 px apart.
- **Wrapping:** every uncompared row at every width ≥ 768 sets "Buy at / AllYouPlay ↗" on two lines, with the arrow hanging off the second line. It reads as a broken label, not a quiet link (desktop-dark-deals y≈2020–2700).
- **Cause:** the link keeps the compared row's 104 px Buy track (deals.css:365–368, 866). "Buy at WinGameStore ↗" needs about 165 px. Meanwhile the row's "You save" cell (90–120 px) is empty for these offers.
- **Art:** the 64 × 30 thumbnail is left-aligned in the 120 px art track, which leaves a 72 px hole before the title (desktop x≈208–280; laptop x≈96–164).
- **Height:** the two-line links make each row 55–73 px, so the "quieter" tier is still about 57% of the ledger's height at 1440.

**Fix (≥ 768):**
- **Actions take the empty save cell:**
  - `.deal-row[data-uncompared] .deal-saving-cell { display: none }`, or whatever renders column 5;
  - `.deal-row[data-uncompared] .deal-actions { grid-column: 5 / -1; grid-template-columns: max-content 44px; justify-content: end; gap: 8px; }` (at ≥ 1024, `max-content minmax(96px, auto)` keeps "Track▾" and "Find" at their current widths);
  - `.deal-row[data-uncompared] .deal-buy { white-space: nowrap; }`.
- **Room:** that gives the link 242 px at 768 (82 + 6 + 154), 304 px at 1024 and 358 px at 1440, so "Buy at WinGameStore ↗" fits on one line everywhere.
- **Art:** `.deal-row[data-uncompared] .deal-row-art { justify-self: end; }`, so the small art meets the title with the row's normal gap and titles keep one left edge across both tiers.
- **Height:** row height 44 px at ≥ 1024 with fine pointers (one-line title) or 48 px otherwise.
- **Audit:** add a gate that no `.deal-actions` child's bounding box intersects a sibling's (inset 1 px) at 768, 840, 1024 and 1440.
- **Acceptance:**
  - every uncompared Buy link is one line, ≥ 8 px from Find or Track, at all four widths;
  - the uncompared tier is ≤ 45% of the ledger height at 1440 (now about 57%).

### 3. The expiry re-check opens a gap in which alerts disappear and come back
**Evidence (code path):**
- **Timing:** `refetchInterval` fires at `left + 1_000`, one second **after** the oldest read expires (price-ui.tsx:191–198).
- **Server:** it reuses each read for the full `PRICE_CACHE_TTL_MS` (steam-discovery.ts:44–50, 514–520), so a re-check before expiry would get the same read back. That's presumably why it waits.
- **The window:** from expiry until the new response lands (a fresh CheapShark plus Steam round trip, about 0.3–2 s), `priceState` returns `cached` for the expired data (price-ui.tsx:120–131; `pending` applies only when there's no price at all), and `alertFor` returns `null` (:144). On an idle page, every cycle (at most 5 min) the following drop out and then return:
  - Wishlist's "1 game worth buying now" and its "1 of 2 at your price" eyebrow;
  - the nav Wishlist badge;
  - Home's "Target met";
  - the Deals strip's Hades row, which collapses the strip and shifts the page.
- **Honest but restless:** the expired claim isn't shown as live, but the page twitches on its own, which is the behaviour the owner's "rests when idle" rule targets.
- **Tests:** the new e2e test (smoke.spec.ts:5265–5298) asserts the saving comes back. It doesn't check that it never left.

**Fix:**
- **Server:** cap reuse for `getGamePrices` and `getGameDetails` price reads at 60 s: pass `ttlMs = 60_000` to `readJson` for CheapShark price URLs, and apply the same cap at :514–520 for Steam base quotes. A re-check then gets a new upstream read.
- **Client:** re-check **before** expiry: `if (left > 30_000) return left - 30_000; if (left > 0) return 1_000;`. The new read lands about 29 s before the old one expires. If that re-check fails, the old claim still expires on time, which stays honest.
- **Optional:** while a re-check is in flight for an expired row, show "Re-checking…" in the card's source line rather than "Last checked 5 min ago".
- **Acceptance:** e2e with `page.clock.install`:
  - fast-forward to 4:31 after the read; a request fires;
  - fast-forward to 5:01; the region still contains "$95.00 less than Steam", and the nav badge still reads 1;
  - a `MutationObserver` records no intermediate "Last checked" text on the card.

### 4. The Wishlist masthead's loading state and today's mark still undersell the signature chart
**Evidence:**
- **Loading:** desktop-dark-state-loading-wishlist shows "Price history / Loading price history…" and then about 140 px of nothing (y≈165–305).
  - `.price-chart-loading` reserves only `plot + 2lh` (wishlist.css:3–5), but the drawn chart is now the default and needs the header row, the plot, a two-line caption and the low note.
  - So content below jumps when history lands: "Showing sample games" moves from y 332 to 375 on desktop (43 px) and from 401 to 494 on phone (93 px). The style comment admits the shift ("Limit the shift to either…").
  - This is likely where the non-zero Wishlist CLS comes from (0.028–0.043 at 768–1024; every other page is near 0).
- **Today's mark:** in every default capture, today's $26.76 is a 5 px dot at the plot's right edge, identical to the history marks (`r={2.5}`, price-chart.tsx:629). The owner's spec ends the line "in an arrowhead at today's checked price". The arrow draws only when the previous observation is *yesterday* (:358–366), so it never appears in the shipped fixture. The masthead's focal point, today's price against your target, has no visual weight.

**Fix:**
- **Loading:** render the drawn chart's skeleton with the same structure and sizes:
  - a 28 px select-shaped bar (44 px on coarse pointers) and the period group in the header;
  - the plot box with its axis path and a dashed target line, if the target is known (it's saved);
  - a 2lh caption;
  - a 1lh low-note slot.

  Then `min-height` is unnecessary. **Acceptance:** loading and settled masthead heights within 4 px at 390, 840, 1024 and 1440 (an audit measurement), and Wishlist CLS ≤ 0.01.
- **Today's mark:**
  - always draw it as the 11 px ring plus a 3 px dot, in `--signal`;
  - when an earlier observation exists, draw the arrowhead pointing from the last observed price (up, down or right), with `aria-description` "since Nov 19" instead of "since yesterday";
  - add a 12 px mono "Today $26.76" label left of the mark when it clears the other labels (the same collision helper as fix 1), else keep it in the caption.

## KEEP
- **Expiry and honesty:**
  - `priceExpiryOptions` from the oldest upstream read;
  - "Couldn't be checked" only for `isError`, catalog data or offline;
  - the 2 min skew tolerance;
  - the 30 s label clock;
  - `ONLY_STEAM` only from a live check;
  - the "checked N min ago" Steam baseline;
  - "Lowest seen · since …" from observations, and dated CheapShark lows;
  - legacy edition watches wait for "Keep target for base game".
- **Deals:**
  - one denominator for the eyebrow and radar;
  - compared offers lead, with uncompared offers after a labelled divider;
  - the 44 px bookmark Track at 768–1023;
  - the "EDITION" tag with full text for screen readers;
  - three-line card titles at 768;
  - the 1024 column template;
  - over-cap and queue-full lookups stay `pending`;
  - Retry names its game;
  - "Not sold on Steam" with no Retry;
  - package-ID grouping;
  - the billboard → 3 cards → ledger order.
- **Wishlist:**
  - the most-history default with a picker;
  - drawn history kept through an outage;
  - the gap band on the axis strip;
  - the caption fallback with its dashed swatch;
  - periods only when they add coverage;
  - Title A–Z;
  - skeleton cards.
- **Everything else:**
  - the Home layout;
  - the Updates chips and patch counts;
  - the game page's price-first grid;
  - Barlow Condensed with Plex Mono;
  - the olive/lime palette;
  - reduced motion;
  - the guest-cookie module split.

## Nitpicks (not blocking)
- **Balanced wraps at 1024:** `text-wrap: balance` breaks ledger titles at about 150 px inside a 292 px column ("SYNDUALITY: Echo of / Ada Deluxe Edition", "ONE PIECE BURNING / BLOOD GOLD EDITION", laptop-dark-deals). Use `text-wrap: pretty` for ledger titles.
- **Radar caption:** "12 beat Steam · 12 of 24 / compared" leaves "compared" alone on line 2 at 1024 and 1440. The next line, "12 can't compare", repeats what "12 of 24 compared" already says. Drop it, or keep it and use `white-space: nowrap` on the coverage line.
- **Phone compared rows:** about 20 px still sits blank between "save $73.00" and Buy (phone-dark-deals y≈497–531), from the compared ledger's 54 px `min-height`. Reserve exactly two lines.
- **Home excerpt:** "What changed" stops mid-sentence with no ellipsis: "…We wanted to explore a" (desktop-dark-dashboard y≈1029). `shortExcerpt` (news-digest.ts:66–71) cuts at a word boundary. Add "…" when it truncates; the exact-source rule still holds.
- **Outage cards:** "Price unavailable" leaves about 50 px of blank twice per card (desktop-dark-state-outage-wishlist y≈645–690 and 760–805). Use one muted line in the track slot: "Price returns when stores respond".
- **Partial coverage:** name the game when only one is unchecked: "Helldivers 2 couldn't be checked · Try again".
- **Edition follow-ups:** a title still `pending` after three follow-ups becomes "Steam check unavailable", even when Steam was only queued. Say "Still checking Steam · Retry" for that case.
- **Carried over:**
  - the phone nav Library badge overlaps its icon;
  - the billboard "Buy at / Gamesplanet" wraps at 768–1024;
  - the 840 Updates chips reserve badge space, and "Baldur's Gate 3" wraps alone;
  - the 840 game-page buttons stack at different widths;
  - the "+ Wishlist base game" accessible name starts with "+";
  - game detail's price "Try again" refetches news too.
