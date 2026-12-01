# Opus review: round 13

SCORE: 9.3/10 (9.26 weighted, no gate cap)
Categories: 1 9.4 · 2 9.1 · 3 9.3 · 4 9.1 · 5 9.2 · 6 9.4 · 7 9.4 · 8 9.2

(Weighted: 1.41 + 1.82 + 1.395 + 0.91 + 0.92 + 0.94 + 0.94 + 0.92 = 9.255, which rounds to 9.3. Round 12 was 9.2 weighted, capped at 9.0. This is the first round since round 9 with no gate failure, and every round-12 blocker from both reviewers is resolved or nearly so. It still isn't 9.5:
- the Wishlist masthead, the owner's chosen signature for that page, now shows no chart in any happy-path capture, only text and a 75–110 px hole;
- the new 1-second price clock re-renders whole pages forever while they're open;
- the bottom half of Deals still gives 12 offers that can't answer the product's question the same weight as the 12 that can.)

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - `getGamePrices` now returns `offersCheckedAt` and `steamCheckedAt` from the upstream reads, and cache hits keep them (steam-discovery.ts:834–843). The Steam fallback is live only when `steamGame.checkedAt` exists (:739–758).
  - `priceFreshness` (validators/price-freshness.ts) drives the price state, `alertFor`, `steamDelta` and the game page's `comparisonFresh` (price-ui.tsx:123–129, 141–143, 394; game-hub.tsx:612–615).
  - "Prices checked … · USD" and the Wishlist summary use the upstream time (`priceCheckedAt`, price-ui.tsx:350–358).
  - Legacy edition watches return `WAIT` until "Keep target for base game" is confirmed (price-ui.tsx:143, 415).
  - No saving is shown from a stale input anywhere in the captures.
- **a11y P:**
  - axe finds 0 serious or critical issues in 102 captures, and all 25 focus stops show focus.
  - The active Wishlist badge is now dark on lime in every theme (desktop-dark-wishlist, desktop-light-wishlist).
  - The split-width "No match" / "Not sold" / "ed." keep the full text for screen readers (deals.css:946–966).
  - The chart's gaps are now in its `aria-description` (price-chart.tsx:359).
- **layout P:** no overflow, clipped text or broken images; the new pairwise label gate passes at 840 and 1024 in both themes. "Realms of Ruin Ultimate Edition" is whole at 1024 (laptop-dark-deals y≈1758–1806), and every 840 cell fits on one line. The target line lying on the hatched band (fix 1) is lines, not text, so it doesn't fail this gate.
- **stability P:** 0 non-simulated console errors or failed requests. Worst CLS is 0.091 (desktop empty Library) and then 0.088 (offline Wishlist), both close to the 0.1 limit. Desktop Deals LCP is 1,456 ms.
- **states P:**
  - Edition lookups now say "Checking Steam…" with follow-ups at 1.5 s and 4 s, "Steam check unavailable · Retry" on failure, and "No Steam match" only after a miss the server completed.
  - Delisted apps say "Not sold on Steam" with no Retry loop.
  - Partial coverage reads "No target hits among 1 of 2 games checked" with Try again.
  - Leftovers are in fixes 1, 2 and 5.
- **touch P:** 0 phone targets under 44 px; the phone Find, bookmark and Retry controls are 44 × 44.

## Previous blocking fixes: resolved / partial / not

**Opus round 12**

| Fix | Status | Round-13 evidence |
|---|---|---|
| **1a**: active Wishlist badge contrast | **Resolved** | Dark "1" on lime in desktop-dark-wishlist and desktop-light-wishlist (x≈567–587, y≈27–48) and on the phone bar. |
| **1b**: wishlist strip at 768–1023 | **Resolved** | The rule is scoped to `.deals-page` (deals.css:922–933). "$3.76 under target" sits on one line at 768 (tablet-dark-deals y≈505) and at 840. |
| **2**: inverted Steam copy (delisted = Retry; timed out = "No Steam match") | **Resolved** | "Middle-earth: The Shadow Bundle" and "LEGO Star Wars … Galactic Edition" read "Not sold on Steam" with no Retry at every width. `steamLookupStatus` is pending / failed / none / matched, with a client follow-up through `getSteamEditionMatch` (deals/page.tsx:390–441). **Leftover:** offers over the 40-lookup cap are labelled `failed` without ever being attempted (fix 5). |
| **3**: duplicate edition rows | **Resolved** | "Back 4 Blood Deluxe · +2 stores", "Back 4 Blood Ultimate · +2 stores" and "Hogwarts Legacy: Digital Deluxe Edition · +1 store": one row each. Confirmed packages group by package ID, and an alias joins only when exactly one identity fits (deal-cards.tsx:69–128). **Still true:** 12 of the 24 default rows can't compare (fix 3). |
| **4**: 768–1023 ledger squeezed | **Mostly resolved** | **Done:** at 840 the saving reads "$73.00" in one line, Steam reads "ed. $79.99", unmatched rows read "No match" / "Not sold", rows are about 68 px, and titles get three lines through 1279.<br>**Still open:** "Track▾" still fills its 60 px button edge to edge (split-dark-deals x≈748–808), and "ed." is cryptic (fix 4). |
| **5**: Wishlist masthead as a grey slab | **Partial, and the happy path regressed** | **Done:** gaps are an 8 px hatched band with a centred "No data" label, and there's no separate key.<br>**Still open:** the band is drawn at the lowest price, not on the axis, so a target near the low lies on it (gap-target captures). And every default Wishlist capture now shows the sparse state: no plot, and a 75–110 px empty block (fix 1). |
| **6**: offline / outage copy | **Resolved** | **Offline Deals:** the strip reads "Wishlist prices refresh when you're back online." and the page shows one offline notice (desktop-dark-state-offline-deals).<br>**Wishlist outage:** "Couldn't reach the stores just now. Your targets are saved." with Try again; the cards read "Price unavailable" (desktop-dark-state-outage-wishlist). |

**astra round 12**

| Fix | Status | Evidence |
|---|---|---|
| 1. Upstream read times through Wishlist, Home and game detail | **Resolved** | See the honesty gate. The snapshot is stored under each provider's own read time (steam-discovery.ts:845–859). **Side effect:** the 1 s clock (fix 2). |
| 2. Recoverable edition lookups | **Resolved** | "Checking Steam…" then two follow-ups, then "Steam check unavailable · Retry". Retailer Buy stays available. |
| 3. Package identity and legacy watches | **Resolved** | Grouping keeps `pkg-1001` and `pkg-1002` apart. `watchTitle` shows the base title, and `LegacyWatchNotice` reads "Target set for … · tracking base game" with "Keep target for base game". |
| 4. Gap label vs target label | **Resolved for text** | The target moves to the caption ("- - Your target $25.00") whenever the text boxes would meet, and the gate checks both labels. **New:** the dashed target line now lies on the hatched band itself (fix 1). |
| 5. Edition visible at 1024; short statuses at split widths | **Resolved** | laptop-dark-deals: "Warhammer Age of Sigmar: Realms of Ruin Ultimate Edition", "Suicide Squad: Kill the Justice League - Digital Deluxe Edition". split-dark-deals: "No match", "Not sold". |
| 6. Partial coverage | **Resolved** | The copy and Retry are on Deals (deals/page.tsx:147–173) and on Wishlist (wishlist/page.tsx:584–604). The wide eyebrow reads "0 of N compared" at zero. **Nit:** the new sentence has no full stop, unlike its siblings. |
| Opus 3 leftover: periods only when they add coverage | **Resolved** | `addsCoverage` per window, a saved period can't trap the user, and disabled periods say why ("No older prices yet" / "More history needed") (price-chart.tsx:564–594). |

## What improved
- **Honesty is now structural.** Every comparison takes its age from the upstream read, never from when the response arrived. One helper, `priceFreshness`, decides it everywhere, with 97 validator tests.
- **Deals reads one game per row.**
  - Duplicate editions are gone.
  - Delisted apps say so plainly.
  - The 840 ledger scans down its columns: "$6.99 · ed. $79.99 · $73.00" on one line per row.
- **The 1024 ledger shows the whole edition name,** which is the thing the Steam price is matched against.
- **State copy finally tells the truth about what happened:**
  - "Checking Steam…" means a check is running;
  - "Steam check unavailable · Retry" means it failed;
  - "No Steam match" means it finished and missed;
  - "Not sold on Steam" means Steam doesn't sell it.
- **Small copy wins:** "Only Steam listed a price" replaces the trivial "1 store compared · Steam matches"; the wasted observations line is gone at 840; the guest-cookie fix removes the sample-note flash and 36 px jump for saved guests.

## BLOCKING FIXES

### 1. The Wishlist masthead shows no chart in the default state, and the gap band can hide the target line
**Evidence:**
- **The hole.** In desktop-dark-wishlist, the masthead reads:
  - "Helldivers 2 · $1.76 above your target";
  - "$26.76 today · GameBillet · $1.76 above your $25.00 target";
  - "Tracking since Dec 1 · 1 price observed";
  - then **about 110 px of nothing** (y≈228–330);
  - then "Lowest recorded $25.57 · Dec 2024 (CheapShark)" alone at y≈335.
- **Same at every width:** laptop (y≈228–330), split (y≈250–330), phone (y≈375–447, about 70 px), and light theme.
- **Cause:** `.price-chart-empty` reserves the full plot height while it settles (radar-chart.css:369–373, `min-height: calc(var(--price-chart-plot-height) + 2lh + 4px)`). That's right for CLS, but the settled sparse state never fills the space.
- **The outage masthead is worse:** "Price history" over "Price history returns when store prices load." with about 180 px of empty column (desktop-dark-state-outage-wishlist).
- **The headline is said twice:** "$1.76 above your target" appears in the heading and again in the caption line below it.
- **Gap band on the price.** In the gap fixture (laptop-dark-wishlist-gap-target, split-light-wishlist-gap-target), the hatched band is drawn at `plot.bottom - 8` (price-chart.tsx:388). `plot.bottom` is the lowest price's y (:213, :233–236), while the axis is 16 px lower at `height - 19` (:411).
  - So the band sits on the $20 level, as if the price stayed there through the gap.
  - The dashed $25 target line (about 7 px above) runs along the band's top edge. From x≈745 to 985 the two read as one dashed, hatched strip, and in light theme you can't separate them.
  - The code comment says "a thin hatched band on the axis", but it isn't on the axis.

**Fix:**
- **Gap band:** draw it in the free 16 px strip on the axis: `y={height - 27}`, `height={8}` (the axis line is at `height - 19`). Put the "No data" label at `height - 31`, or inside the band area. Price marks, the target line and the gap marker then never share a y.
- **Audit:** extend the chart gate so no gap rect's vertical span comes within 3 px of the target path's y.
- **Sparse state (one observation, or no consecutive pair):** still render `ChartPlot` in the reserved box. Draw:
  - the axis from the tracking start to today;
  - today's mark at its price (the existing 11 px ring);
  - the dashed target line with its label;
  - a hatched axis band before the first observation, labelled "Tracking started Dec 1".

  It's honest, because it shows only observed prices, and it uses the space the box already reserves (no CLS).
- **Outage state:** draw the target line alone with a centred 12 px "Prices unavailable · Try again" in the plot. Don't leave the column blank.
- **Caption:** drop `targetDetail` from `.price-chart-current` when the heading already states the gap (price-chart.tsx:614–619, 703–708). The caption becomes "$26.76 today · GameBillet".
- **Acceptance:** in desktop-dark-wishlist, nothing in the masthead's right column is blank for more than 24 px vertically, at all four widths and in the outage capture.

### 2. The price clock now ticks every second, and expired prices don't refetch
**Evidence:**
- Round 13 changed the shared clock from 30 s to **1 s** (price-ui.tsx:53, `}, 1000);`). The round note says "the shared 30 s clock".
- Every `usePriceConnection` subscriber re-renders each second for as long as the page is open:
  - the whole `DealsPage` (deals/page.tsx:262): 24 cards, the radar and the ledger;
  - `useWishlistPrices` (price-ui.tsx:197) on Wishlist, Home and the Deals strip;
  - `GameHub` (game-hub.tsx:330).
- `DealsPage` already had its own 30 s timer for the same job (deals/page.tsx:263–271).
- The owner's constraint is that the page "rests when idle", and this machine renders without a GPU.
- **Expiry doesn't recover.** `staleTime` runs `PRICE_CACHE_TTL_MS` from `dataUpdatedAt` (price-ui.tsx:169), and there's no `refetchInterval` anywhere in `src/`.
  - The server's response cache can hand out a read that is already 4:30 old.
  - Thirty seconds later the card drops to the saved-price state and stays there, online, for up to 4.5 more minutes, until focus or remount.
  - Honest, but the page degrades by itself when fresh data is one request away.

**Fix:**
- Put the clock back to 30 s for relative-time text.
- For expiry, schedule **one** `setTimeout` at the earliest `checkedAt + PRICE_CACHE_TTL_MS` among the visible queries, and re-arm it after each change.
- In `useGamePriceOptions`, set `staleTime` from the upstream read, not the fetch: `staleTime: (q) => Math.max(0, Date.parse(q.state.data?.prices?.offersCheckedAt ?? 0) + PRICE_CACHE_TTL_MS - Date.now())`. Add `refetchInterval` with the same function while online, so expiry starts a quiet background refetch and the claim comes back instead of being demoted.
- Drop `DealsPage`'s private timer once the shared one does the job.
- **Acceptance:** with the React profiler idle on Deals for 60 s, there are ≤ 2 commits. The e2e test uses `page.clock.fastForward(5 * 60_000 + 1000)` and asserts that the saving disappears **and** a new `getGamePrices` request fires.

### 3. Deals' lower half: 12 offers that can't answer "does it beat Steam?" look exactly like the 12 that can
**Evidence:**
- In desktop-dark-deals y≈2140–2820 (and on laptop, split and phone), 12 of the 24 ledger rows read "No Steam match" or "Not sold on Steam". Each has the same 120 × 56 art, the same 15 px semibold title and the same outlined Buy as a $73.00 saving.
- The wide eyebrow then says **"12 of 12 store deals beat Steam"** (deals/page.tsx:746–747). A gamer reads that as "every deal beats Steam", while the radar beside it says "12 can't compare". This was a round-12 nit, and it's the first sentence on the page.
- **Phone dead space:** the phone ledger block keeps `min-height: 54px` (deals.css:684), three 18 px lines. Unmatched rows use one line, which leaves **about 36 px of blank** between "· No Steam match" and Buy in each of the 12 rows (phone-dark-deals y≈2990–3030, 3160–3200 …), about 430 px in all.

**Fix:**
- **Eyebrow:** use the coverage form at every width: "**12** beat Steam · 12 of 24 compared". It's already rendered as `.deals-stat-coverage`; delete the `deals-stat-wide` variant.
- **Unmatched rows as a quieter tier:** after the last comparable row, a 12 px uppercase divider: "No Steam comparison · 12 offers". Below it, the unmatched rows are compact:
  - 64 × 30 art (or none);
  - 14 px regular title in `--muted-foreground`;
  - no Steam cell;
  - Buy as a text link "Buy at IndieGala ↗" plus Find.
  - Target row height 48 px at ≥ 768.
- **Phone:** drop the ledger `min-height` for rows with no comparison (`.deal-row:not(:has(.deal-saving)) .deal-ledger { min-height: 0 }`), or reserve exactly one line.
- **Acceptance:**
  - phone Deals is under 4,700 px (now 5,275);
  - at 1440, the unmatched block takes ≤ 40% of the ledger's height (now about 52%);
  - the eyebrow and the radar caption state the same two numbers.

### 4. Mid-width controls still cramped (owner priority: 840 and 1024)
**Evidence:**
- **Track button:** at 768–1023 the actions column is 170 px (deals.css:841), so "Track▾" gets a 60 px button with its text touching both borders (split-dark-deals x≈748–808; tablet-dark-deals x≈676–736).
- **"ed.":** "ed. $79.99" under the "Steam" header (deals.css:965) is a non-word; a casual gamer won't read it as "Steam edition".
- **768 card title:** the three grid cards clamp to two lines, so "One Punch Man: A Hero Nobody Knows Deluxe…" loses the edition the $79.99 Steam price is matched against (tablet-dark-deals y≈1079–1101).
- **1024 title column:** it's about 172 px (laptop-dark-deals x≈168–340), so short titles break needlessly ("CODE VEIN / Deluxe Edition"). Meanwhile about 60 px sits empty between the title and Offer, and the actions column is 222 px.

**Fix:**
- **Track at 768–1023:** use the phone's 44 × 44 bookmark button, hiding `.deal-track-label` and `.deal-track-chevron` as phone does at deals.css:755–760. Actions become `104px 44px`, and the 22 px saved goes to the title column.
- **"ed.":** replace it with a 10 px uppercase "EDITION" tag above the amount, two lines inside the 72 px row, or with a small "Ed." pill that has `title="Steam edition"`. Either way the cell keeps its one-line amount.
- **Cards:** three title lines at 768–1023 (`-webkit-line-clamp: 3`).
- **1024 columns:** `120px minmax(0,1fr) 80px 140px 104px 196px` with a 12 px gap.
- **Acceptance:** no control's label is within 8 px of its border at 768 or 840; no edition word is truncated at 768.

### 5. Small states truths
- **Over-cap lookups say "failed":** offers past the 40-lookup cap get `steamLookupStatus: "failed"` without a lookup ever being tried (edition-match.ts:275). So "60 at a time" and later batches show **"Steam check unavailable · Retry"** while Steam is fine.
  - **Fix:** mark them `pending`. The client follow-up (deals/page.tsx:420–441) already recovers pending titles.
  - Do the same when the background queue is full (`queueSteamMatch` returns `undefined` at :140, which `enrichSteamTitle` maps to `failed`).
- **Partial copy:** "No target hits among 1 of 2 games checked" has no full stop, unlike "Nothing has hit your targets yet." Add it, and name the unchecked game when there's only one: "No target hits among 1 of 2 games checked. Helldivers 2 couldn't be checked · Try again".
- **Acceptance:** an API test with 41 unmatched offers returns 40 `pending` or resolved, and 1 `pending`, with no `failed`.

## KEEP
- **Honesty:**
  - `priceFreshness` from upstream `offersCheckedAt` / `steamCheckedAt`;
  - snapshots under each provider's own read time;
  - one `dealComparison` driving the eyebrow, radar, ledger and Buy;
  - "Prices checked … · USD" from the oldest input;
  - legacy edition watches wait for "Keep target for base game";
  - "+ Wishlist base game".
- **Deals states:**
  - "Checking Steam…" → follow-ups → "Steam check unavailable · Retry";
  - "No Steam match" only after a completed miss;
  - "Not sold on Steam" with no Retry;
  - grouping by package ID with the single-identity alias rule;
  - the once-only ledger move, which keeps a placement's slot through an identity change (`offerId` migration).
- **Deals layout:**
  - the billboard → 3 cards → ledger hierarchy;
  - the 840 one-line cells with full text for screen readers;
  - three title lines through 1279;
  - the scoped wishlist strip;
  - the phone billboard with its bookmark;
  - the radar's geometry, legend and single tab stop.
- **Wishlist:**
  - skeleton cards in title order;
  - Title A–Z as the default;
  - "Only Steam listed a price";
  - partial-coverage copy with Try again;
  - the outage sentence;
  - the caption fallback for the target label and its pairwise gate;
  - periods only when they add coverage, with a reason when disabled.
- **Everything else:**
  - the Home layout;
  - the Updates chips and patch counts;
  - the game page's price-first grid with the dated CheapShark low;
  - Barlow Condensed with Plex Mono;
  - the olive/lime palette;
  - reduced-motion behaviour;
  - the guest-cookie module split (no value imports from `"use client"` into server components).

## Nitpicks (not blocking)
- **Caption dashes:** the "dashed sample" is the text "- - " in Plex Mono next to a Barlow price line. Draw a real 16 × 2 px dashed SVG swatch (`stroke-dasharray: 4 3`, the plot's stroke), and set both caption lines in one family.
- **"Lowest" terms:** "Lowest ever $25.57" (card), "Lowest recorded $25.57 · Dec 2024 (CheapShark)" (chart) and "Lowest ever $17.99 · Jun 2026 (CheapShark)" (game page). Pick one term, and date the Wishlist card.
- **Track on unsold rows:** "Not sold on Steam" rows still offer "Track▾" of a Steam app that sells nothing; Find (to the Add game dialog) fits better.
- **Phone cards frame:** the bright 1 px box around the three phone cards is still there (phone-dark-deals y≈1005–1605).
- **Billboard Buy:** "Buy at / Gamesplanet" still wraps at 768–1024. At 768, "+ Wishlist base game" (558–730) is wider than its siblings (558–719).
- **Updates chips:** they still reserve count-badge space. At 840, "Cyberpunk 2077" has about 45 px of trailing blank, and "Baldur's Gate 3" wraps alone to a second row (split-dark-updates y≈430–472).
- **Phone nav:** the Library "3" badge still overlaps its icon (phone-dark-deals bottom bar).
- **Accessible name:** the "+ Wishlist base game" `aria-label` still starts with "+", which screen readers say as "plus".
- **Game page at 840:** "Launch in Steam" and "Steam store page" still stack at different widths.
- **CLS headroom:** the empty Library (0.091) and offline Wishlist (0.088) sit just under the 0.1 gate. One more late line on either would fail it.
