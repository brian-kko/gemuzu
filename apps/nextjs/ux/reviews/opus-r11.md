# Opus review: round 11

SCORE: 9.0/10 (9.2 weighted, capped at 9.0 by the layout gate)
Categories: 1 9.5 · 2 9.1 · 3 9.1 · 4 9.2 · 5 8.8 · 6 9.1 · 7 9.2 · 8 9.1

(Weighted: 1.425 + 1.82 + 1.365 + 0.92 + 0.88 + 0.91 + 0.92 + 0.91 = 9.15, which rounds to 9.2; the cap brings it to 9.0. Round 10 was 9.1 weighted, also capped at 9.0, by the honesty gate.)

Gates: honesty P · a11y P · layout **F** · stability P · states P · touch P
- **honesty P** (round 10's failure is fixed):
  - The match is cached 24 h, but the price has its own 5-minute cache (`isPriceFresh` uses `PRICE_CACHE_TTL_MS`, edition-match.ts:139–155). `checkedAt` is the server's read time (:104).
  - The client uses `isSteamMatchFresh` (15 min) and shows a stale quote as "checked … ago" with no saving (deal-comparison.ts:77–88, deal-cards.tsx:194–199).
  - The server leaves out expired prices that a client could still count as savings (edition-match.ts:281–283). Tests cover the recheck (packages/api/tests/edition-match.test.mts:76, :123).
  - Steam's own offers never win (`steam-offer`, deal-comparison.ts:61). A cheaper matched Steam package gets the Buy link with the retailer's price kept as a link (deal-cards.tsx:383–400).
  - Offline and outage cards show "—" and no saving.
- **a11y P:**
  - axe: 0 serious or critical issues across 98 captures; 25/25 focus stops are visible.
  - The radar is one tab stop with arrow keys (price-radar.tsx:179).
  - Problems beyond the gate are in fix 4: 21 buttons all named "Track", and 11 named "Find on Steam".
- **layout F** (the automated check passes; these are manual findings):
  - **Overlapping text at every width.** The wishlist chart's arrowhead covers the end of "Your target $25.00":
    - split-dark-wishlist x≈790, y≈247 reads "Your target $25.0" plus the arrow;
    - laptop-dark-wishlist x≈1003, y≈247 and phone-dark-wishlist y≈352 have the arrow on the last digit;
    - desktop-dark-wishlist x≈1283, y≈243 has the arrow touching the "0".

    The round note lists this as known, but known overlapping text is still overlapping text.
  - **Clipped hero title on phone.** The billboard reads "SYNDUALIT / Y: Echo o…": the word breaks in the middle and the title is cut after two lines in a column about 100 px wide, inside a 358 px card (phone-dark-deals and phone-light-deals, y≈800–845).
  - **Clipped reason at 768.** The wishlist strip's reason is cut to "$3.76 / under" (tablet-dark-deals x≈129–175, y≈490–515), while about 450 px of the strip stays empty.
- **stability P:**
  - 0 non-simulated console errors or failed requests.
  - Worst CLS is 0.075 (desktop-dark-state-empty-wishlist). Round 10's 0.092 is gone.
  - desktop-dark-deals LCP is **1,792 ms**, down from 3,416 ms.
- **states P:**
  - The game-page outage now sits in the price card, above the fold, with Try again (desktop-dark-state-outage-game y≈495–600).
  - Empty, offline and no-results states all guide the next step.
  - Leftovers are in fix 6: Wishlist hides its cards for up to 3 s while loading, and the chart says "More history needed" while it is loading.
- **touch P:** 0 phone targets under 44 px.

## Previous blocking fixes: resolved / partial / not

| Fix | Status | Round-11 evidence |
|---|---|---|
| **1**: Steam edition prices cached 24 h but shown as "checked just now" | **Resolved** | See the honesty gate above. Mapping and price are separate; there's a 15-minute freshness rule, "checked … ago" with no saving, and tests. |
| **2**: billboard collides with its art; light-theme contrast | **Resolved** (a new phone defect is in fix 1) | **Glyph:** gone (`background-image: none`, deals.css:385–391).<br>**Art:** at ≥ 1024 the art has its own 200 px column (deals.css:497–520). Below that it sits behind the text at 30% opacity, and the buttons no longer sit on it at 768, 840, 1024 or 1440.<br>**Contrast:** dark tokens are scoped to the billboard (deals.css:354–370). In desktop-light-deals, "+ Wishlist" and "I own this" are light on ink and legible. |
| **3**: Deals is a long, repetitive card wall | **Resolved** (ranking defect in fix 2) | **Length:** 3,006 px at 1440 (was 5,640), 2,910 at 840 (was 7,404) and 5,264 at 390 (was 10,515).<br>**Ledger:** billboard, 3 cards, then rows of 68–76 px. Phone rows are about 168 px.<br>**Repeats removed:** the ribbon only on the 3 cards; the struck price dropped when it equals Steam; "Best · Store" gone.<br>**Steam sales:** in a trailing "On sale at Steam" group.<br>**Grace and LCP:** the grace is 1.5 s (deals/page.tsx:410), and LCP is 1.8 s. |
| **4**: the radar is decorative | **Mostly resolved** | **Done:**<br>- store sectors and 50/75/90 rings;<br>- HTML labels and a legend;<br>- one tab stop;<br>- the caption matches the eyebrow;<br>- hidden with no comparisons (no-results shows no radar);<br>- hidden below 900 px (split and tablet show none).<br>**Still open (fix 5):**<br>- small savings collapse onto the hub;<br>- a rim dot collides with a sector label;<br>- the caption says "0 Steam sales";<br>- the 11 px sector labels are the audit's 5 "tiny text" hits on desktop and laptop Deals. |
| **5**: the arrow chart draws an empty frame | **Partial** | **Done:**<br>- `drawChart` needs ≥ 2 observed days in the period;<br>- the sparse "Tracking since…" state exists;<br>- periods are `aria-disabled`;<br>- 280 ms draw;<br>- the outage is one line.<br>**Still open:**<br>- With 2 non-adjacent days the line has **zero length**: the path is two `M` moves (price-chart.tsx:230–240). desktop-dark-wishlist shows a grey "No data" slab, a 6 px tick at $32.99 and a lone arrowhead (fix 3).<br>- The target label overlaps the arrowhead (fix 1). |
| **6**: game outage below the fold; "I own this" class bug | **Resolved** | The outage notice is inside the price card. "Waiting for Steam" appears under Patch notes. The bottom aside is gone.<br>The class bug was fixed in 6faeb1d. Outage and offline cards show "I own this" as secondary (desktop-dark-state-outage-wishlist y≈742–790). |
| Round-10 nits | **Mostly resolved** | **Resolved:**<br>- "Steam · not confirmed";<br>- Play next starts at 01 Elden Ring;<br>- badges hidden at 0;<br>- neutral fixes chips;<br>- dated "Lowest ever … · Jun 2026 (CheapShark)" on the game page;<br>- the chart heading is balanced;<br>- "No Steam match" replaces "Retry";<br>- matched editions get Track instead of "Find it on Steam".<br>**Not resolved:** the phone "Track ▾" is still a stacked 44 px button with 11 px text (fix 4). |

## What improved
- **Deals is finally a ledger, not a wall.**
  - The page is half as long at every width.
  - The right-aligned Plex price, Steam and save columns scan top to bottom at 1440 and 1024.
  - The billboard reads like a product moment: "Biggest saving vs Steam · $8.68 · Steam edition $99.99 · save $91.31 (−91%)".
- **Honesty now has a mechanism, not just copy.**
  - Freshness is carried per quote (`checkedAt`), checked in one place (`dealComparison`) and expires while the tab stays open.
  - That single comparison drives the eyebrow, radar, rows, ranking and Buy destination, so the counts agree: "12 of 12 store deals beat Steam" and "12 beat Steam … 12 can't compare".
- **The radar now encodes something.** Angle is the store and radius is the saving, it costs one tab stop, and it disappears when it would be empty.
- **The game-page outage is one designed message in the right place.**
- **Home and leftovers:**
  - Play next doesn't repeat the hero;
  - the empty Price alerts tile has an action;
  - "Lowest ever" on the game page carries its date and source.

## BLOCKING FIXES

### 1. Overlapping and clipped text (layout gate)
**a) Chart target label under the arrowhead** (every Wishlist capture; see the gate):
- **Cause:** the label is anchored at `x={plot.right}` with `textAnchor="end"` (price-chart.tsx:331–333), the same x as today's arrow `x(today)`.
- **Fix:**
  - Anchor the label at the left: `x={plot.left + 4}`, `textAnchor="start"`.
  - If `|y(current) − y(target)| < 14`, draw it 12 px *below* the dashed line instead of 5 px above.
  - Add an audit assertion that the `.price-chart-target text` box doesn't intersect `.price-chart-arrow` at 390, 840 and 1440.

**b) Phone billboard title "SYNDUALIT / Y: Echo o…"** (phone-dark-deals y≈800–845):
- **Cause:** the heading lands in a track about 96 px wide (the phone row-art column width), and `overflow-wrap: anywhere` (deals.css:72–77) breaks inside the word.
- **Fix:** at < 768, set `.deal-results .deal-featured .deal-heading { grid-column: 1 / -1; }`, `.deal-featured .deal-title { overflow-wrap: normal; -webkit-line-clamp: 3; }`.
  - Show the "Biggest saving vs Steam" eyebrow on phone as well; it's hidden at deals.css:583, and it's the card's reason to exist.
  - Add an audit check that the featured title's `clientWidth ≥ 300` at 390.

**c) Wishlist strip at 768–1023** (tablet-dark-deals: "$3.76 / under", clipped; split: "$3.76 under / your target,…"; laptop: "…Steam…"):
- **Cause:** `grid-auto-columns: minmax(260px, 1fr)` (deals.css:782–786) gives a single item a 260 px cell. The art and price leave the reason about 50–80 px.
- **Fix:**
  - Use `grid-auto-columns: minmax(380px, 1fr)` and `li { grid-template-columns: 72px minmax(180px, 1fr) auto; }`.
  - Shorten the strip copy to one line, "$3.76 under target", and drop "Steam matches the best price": the price cell already says "at Steam".

**d) Dangling separator at 840:** in the three cards, "· save $82.87" wraps onto its own line with the "·" leading (split-dark-deals y≈1210).
- **Fix:** hide `.deal-comparison-dot` whenever `.deal-steam-result` wraps. In practice that means rendering the result as its own line at 768–1023 with no dot: `.deal-grid .deal-steam-result { display: block } .deal-grid .deal-comparison-dot { display: none }`.

### 2. Late Steam quotes freeze the ranking, so a $18.60 saving sits below "No Steam match" rows
**Evidence:** desktop-dark-deals and desktop-dark-state-deals-under-15 hold the **same 24 games** (every default offer is under $15) in different orders.
- **Default capture** (y≈1440–2080), in order:
  - Suicide Squad "save $0.55";
  - Bread and Fred "save $14.99";
  - Middle-earth "No Steam match";
  - LEGO "No Steam match";
  - Sid Meier's Civilization IV **"save $18.60"**.
- **Under $15:** Civilization IV, then Bread and Fred, then Suicide Squad, which is correct.
- **Cause:**
  - Base-game Steam prices come from a second client query (`getSteamPrices`, deals/page.tsx:361–372) that often lands after the 1.5 s grace.
  - After the reveal, `placeDeals` keeps the first order "when Steam settles" (:442–444). Base-game comparisons, the most common honest case, therefore never reach a card or their rank on a cold load.
- **Fix (preferred):**
  - Have `searchDeals` attach base-game Steam quotes on the server, inside the same ≤ 1.5 s budget and through the same `priceCache` / `fetchSteamPrices` that edition matches already use (edition-match.ts:143–155). The first reveal then ranks everything.
  - Keep `getSteamPrices` only for offers the budget missed.
- **Fix (fallback):**
  - Allow ledger rows (not the billboard or cards) to re-rank once when late quotes arrive, if the user hasn't scrolled or interacted.
  - Animate the move with a 200 ms FLIP translate (transform only; instant under reduced motion).
- **Test:** an e2e test with a delayed `getSteamPrices` that asserts rows with `save` come before every "No Steam match" row.

### 3. The arrow chart's "line" has zero length with sparse history, so the masthead is a grey slab
**Evidence:**
- desktop-dark-wishlist and laptop-dark-wishlist: the 90-day plot (Sep 3 → Dec 1) is about 95% "No data" shading. The only marks are a 6 px lime tick at $32.99 and a lone right-pointing arrowhead at $26.76; split and phone look the same.
- **Cause:** `drawChart = points.length >= 2` (price-chart.tsx:457), but the path starts a new `M` after any 1-day gap (:230–240). Two non-adjacent observations draw **no segment at all**.
- **Misleading shading:** the days before tracking began are shaded as "No data" (:241–246), which implies missing observations rather than "not tracked yet".

**Fix:**
- **Gate on a drawable segment.** `drawChart` requires at least one pair of observations on **consecutive** days. Otherwise render the sparse state as a dated list: "Nov 28 $32.99 → Dec 1 $26.76 · GameBillet · Tracking since Nov 28". The arrow keeps its meaning only when there's a line to end.
- **Start the x-axis at tracking start:** `max(start, firstObservedDay − 1)`, with the left label "Since Nov 28".
  - Shade only *interior* gaps as "No data".
  - Default to the smallest period that covers the observations (30d). Enable 90d and 365d only once the data spans more than 30 or 90 days.
- **Copy:** don't show "More history needed" while history is loading or prices are down (desktop-dark-state-loading-wishlist and outage-wishlist both show it under the period buttons). Show nothing while loading; in an outage hide `.price-chart-periods`.

### 4. Ledger rows: identical control names, mismatched type, wrapped cells and truncated editions
**Evidence:**
- **Names:**
  - 21 buttons are named only "Track" (`aria-label="Track"`, deal-cards.tsx:496);
  - 11 are named "Find on Steam" (:526);
  - 7 links are "Buy at partner store (opens store)".

  A screen-reader button list can't tell any of them apart.
- **Type mismatch:** the row "Track ▾" is 12 px (deals.css:318–323) beside a 15 px "Buy ↗" (desktop-dark-deals y≈1440–2070). On phone it is an 11 px stacked "Track / ▾" in 44 px (deals.css:661–669).
- **Wrapped cells:**
  - "Steam edition / $79.99" wraps onto two lines in the 116 px Steam column (deals.css:209), mixing a mono label with sans "No Steam match" in the same column;
  - "Get it free ↗" wraps in the 104 px Buy cell, making the Bread and Fred row 76 px (over the 72 px target).
- **Truncated editions at 840:**
  - "Suicide Squad: Kill the Justice League -…" appears twice ($4.38 and $5.00) and can't be told apart;
  - "LEGO Star Wars: The Skywalker Saga…" loses "Galactic Edition" (split-dark-deals y≈628–866).

  The edition is exactly what the comparison depends on.
- **Mislabelled rows:** Middle-earth and LEGO have a Steam app (they get Track) but read "No Steam match". Steam simply has no price for them.

**Fix:**
- **Names:**
  - `aria-label={`Track ${deal.title}`}`;
  - `Find ${deal.title} on Steam`;
  - the Buy link `${action} ${deal.title} at ${store} (opens store)`.
- **Type:** Track uses the same 15 px / 600 as Buy. On phone, use a 44 × 44 icon button (bookmark glyph plus `aria-label`) instead of stacked 11 px text.
- **Steam column:** widen it to 150 px at ≥ 1024 (take it from the title's `1fr`). Show "$79.99" on one line with a quiet "ed." tag (sans, 12 px). Add a one-time column header row: "Offer · Steam · You save".
- **Free action:** render it as "Free ↗" in the 104 px cell, keeping the full name in `aria-label`.
- **Titles at 768–1023:** art 96 × 45 and `-webkit-line-clamp: 3`. The row stays ≤ 72 px and the edition suffix survives.
- **Copy:** "Not sold on Steam" when `steamAppId` exists but `getSteamPrices` returns no price. Keep "No Steam match" only when there's no app.

### 5. Radar execution: tiny savings sit on the hub, a rim dot hits a label, and zero terms in the caption
**Evidence:**
- **Hub.** `radiusFor = 100 · f²` (price-radar.tsx:19) puts Suicide Squad's 16% saving at r = 2.5. It reads as the origin, or as the legend's "same as Steam" (desktop-dark-deals x≈1122, y≈238).
- **Rim collision.** Bread and Fred is free, so f = 1 puts it on the rim at r = 100. It touches the right edge of the "Epic Games Store" label (desktop x≈1014–1020, y≈239; laptop x≈710–716).
- **Caption.** It reads "12 beat Steam · 0 Steam sales · 12 can't compare" (:253–254). A zero term is noise.
- **Legend.** It lists ○ "matched by title" and • "same as Steam", but neither appears in this data.
- **Tiny text.** Sector labels are 11 px (radar-chart.css:119–128), the audit's 5 tiny-text hits on desktop-dark-deals and laptop-dark-deals. That was my own round-10 number; 12 px is the floor the audit enforces.
- **Word space.** "Price Radar" renders as "PriceRadar" at 12 px / 600 (the Barlow word space collapses).

**Fix:**
- `radius = 14 + 80 · f²`: reserve a 14 px hub for ties only, and cap the rim at 94.
- Move the sector labels to 112 px from centre (the `±106px` offsets become `±118px`) at 12 px.
- Leave out zero terms in the caption.
- Render legend items only for states present in `dots`.
- Set the heading at 13 px or add `word-spacing: 0.08em`.

### 6. State and trust leftovers: Wishlist hides its cards while loading; Deals lost its freshness line; "partner store"
- **Wishlist loading** (desktop-dark-state-loading-wishlist):
  - Below the search box, y≈500–1042 is empty for up to 3 s (`settling`, wishlist/page.tsx:476–482), even though the cards' skeleton styles exist (:111–232).
  - **Fix:** render one skeleton card per wishlist item in the reserved grid, in title order with no prices, then swap in place. That gives the same no-reorder guarantee with no blank panel.
- **Deals freshness:**
  - The section now says only "Prices in USD" (deals/page.tsx:742–749). Round 10's "Prices checked just now · USD" is gone, so on a happy-path visit no number on Deals says how fresh it is.
  - **Fix:** "Prices checked {relative(min(page.dataUpdatedAt))} · USD", using the same 30 s clock. It reads "checked 4 min ago" just before the 5-minute expiry.
- **Unknown sellers:**
  - 7 of 24 rows are "partner store" (game-ui.tsx:34), so the user can't tell where Buy goes until they click.
  - **Fix:** load CheapShark's `/stores` list once a day (server, cached) for names of stores outside the 14-store map. If a name is still unknown, show the domain of `deal.url`.

## KEEP
- **Honesty:**
  - per-quote `checkedAt` and the 15-minute rule;
  - stale quotes reading "checked … ago" with no saving;
  - one `dealComparison` driving every surface;
  - Steam offers never "beating" Steam;
  - the Buy link going to the cheaper Steam package while the retailer price stays a link;
  - "—" with "Add what you paid";
  - outage and offline cards with no saving.
- **Deals:**
  - the billboard, then 3 cards, then the ledger;
  - right-aligned Plex columns;
  - "save $X" in lime only on real wins;
  - the trailing "On sale at Steam" group;
  - the 1.5 s grace with reserved cells;
  - the dark-scoped billboard (light theme now legible);
  - art in its own column at ≥ 1024;
  - URL filter state and Reset filters.
- **Radar:** store sectors, one tab stop with arrow keys, the caption agreeing with the eyebrow, hidden below 900 px and when empty.
- **Wishlist:**
  - gaps never interpolated;
  - the 280 ms draw;
  - "Free right now";
  - the one-line outage;
  - targets kept in every state;
  - secondary "I own this".
- **Game page:** the outage inside the price card; the dated CheapShark low; the price-first grid.
- **Home:**
  - Play next starts after the hero;
  - "Set a target on a wishlist game";
  - badges hidden at 0.
- **Everything else:**
  - the Updates chips (neutral fixes);
  - the deck on Home, Library and Updates;
  - Barlow Condensed with Plex Mono;
  - the olive/lime palette;
  - instant colour changes;
  - the reduced-motion behaviour.

## Nitpicks (not blocking)
- **Wishlist terms:** the card says "Lowest ever $25.57" and the chart says "Lowest recorded $25.57 · Dec 2024 (CheapShark)". Use one term, and give the card the date.
- **Hades "1 store compared":** paired with "Steam matches the best price", it reads as a trivial win. With one store, say "Only Steam has a price right now".
- **Phone cards frame:** the three phone cards sit inside a bright 1 px frame (phone-dark-deals y≈993–1590) that the ledger rows don't have, so it looks like a focus box. Use the row border only.
- **Billboard art column:** a 40 px empty ink band sits to the right of a portrait cover at 1440 (x≈1264–1304). Centre the image in its column, or size the column to the art (`--inset-w`).
- **Billboard Buy wrap:** "Buy at / Gamesplanet" wraps onto two lines at 768–1024. Give the actions column `minmax(200px, 26%)`, or use "Buy ↗" with the store as a sub-label.
- **Empty Home:** the Price alerts tile has a link where the other two tiles show "—", so the three baselines don't align. Show "—" with the link underneath. With an empty wishlist, say "Wishlist a game to get alerts".
- **Outage Wishlist masthead:** about 170 px of empty band between "Price history returns when store prices load." (y≈205) and the sample banner (y≈378). Collapse the masthead to its content in that state.
- **Phone nav:** the Library badge "3" still touches the icon (phone-dark-deals bottom bar).
