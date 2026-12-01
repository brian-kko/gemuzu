# Opus review: round 12

SCORE: 9.0/10 (9.2 weighted, capped at 9.0 by the accessibility and layout gates, both found by hand)
Categories: 1 9.4 · 2 9.1 · 3 9.2 · 4 9.3 · 5 8.9 · 6 9.0 · 7 9.1 · 8 9.2

(Weighted: 1.41 + 1.82 + 1.38 + 0.93 + 0.89 + 0.90 + 0.91 + 0.92 = 9.16, which rounds to 9.2. Round 11 was also 9.2 weighted, capped at 9.0 by the layout gate. This round resolved most of round 11's list. The cap comes from two CSS cascade bugs, each a one-line fix, and both are in fix 1.)

Gates: honesty P · a11y **F** · layout **F** · stability P · states P · touch P
- **honesty P:**
  - Base-game and edition quotes now carry the upstream `checkedAt` (`readSteamApps` uses `read?.checkedAt`, steam-discovery.ts:541). The saving expires when either input is 5 min old (deal-comparison.ts:92–95).
  - "Prices checked just now · USD" (desktop) and "1 min ago" (laptop) take the oldest upstream time on the page (deals/page.tsx:608–616).
  - "+ Wishlist base game" saves the base title and app (game-ui.tsx:479, deal-cards.tsx:519–522), and the target prompt gets no edition price (`bestPrice` undefined).
  - Offline and outage cards show "—" with no saving.
  - The state-copy inversions in fix 2 are a trust problem, not a price claim, so this gate passes.
- **a11y F** (axe reports 0 serious issues; this is a manual finding that axe would rate serious):
  - On the Wishlist page, the nav alert badge is light text on lime: about **1.2:1** in dark (`#f2f4eb` on `#c8ed78`) and about **2.4:1** in light (`#20241c` on `#426619`).
  - Evidence: desktop-dark-wishlist, desktop-light-wishlist, split-dark-wishlist and tablet-dark-wishlist at x≈567–587, y≈27–48, plus the phone bottom bar in phone-dark-wishlist.
  - **Cause:** `.nav-link[aria-current="page"] .nav-count { text-foreground }` (styles.css:226–228, specificity 0,3,0) beats `.nav-count.nav-alert { color: var(--primary-foreground) }` (styles.css:726–729, 0,2,0).
  - The badge only exists once prices settle, which is probably why the audit's axe pass missed it.
  - Everything else holds: 25/25 focus stops; Track, Buy and Find names now include the game.
- **layout F** (the automated check passes; this is the same manual finding as round 11, and it got worse):
  - The wishlist strip's reason is still truncated at 768 and 840: "Hades / $3.76…" (tablet-dark-deals x≈129–175, y≈505) and "$3.76 under…" (split-dark-deals y≈492). About two-thirds of the strip stays empty.
  - The round-12 CSS for this never applies (fix 1b).
- **stability P:** 0 non-simulated console errors or failed requests; worst CLS 0.089 (offline Wishlist); desktop Deals LCP 1,872 ms.
- **states P:** Wishlist now shows skeleton cards in title order while loading (desktop-dark-state-loading-wishlist), and the outage chart drops its period buttons. Leftovers are in fix 6.
- **touch P:** 0 phone targets under 44 px; the phone Track is a 44 × 44 bookmark button.

## Previous blocking fixes: resolved / partial / not

**Opus round 11**

| Fix | Status | Round-12 evidence |
|---|---|---|
| **1a**: chart target label under the arrowhead | **Resolved** | The label is anchored at the left inside the plot ("Your target $25.00" at x≈1045 in desktop-dark-wishlist), and the new audit gate "chart target vs today's mark" passes at every width. |
| **1b**: phone billboard title "SYNDUALIT / Y…" | **Resolved** | The title spans the full width on two lines, "SYNDUALITY: Echo of Ada Ultimate / Edition", with the "Biggest saving vs Steam" eyebrow back (phone-dark-deals y≈790–860). The new phone-width gate passes. |
| **1c**: wishlist strip clipped at 768–1023 | **Not resolved** | It's worse at 768: "$3.76…". The `minmax(380px, 1fr)` rule loses the cascade (fix 1b). |
| **1d**: "· save" orphan at 840 | **Resolved** | At 840 the grid cards put "save $80.99" on its own line with no dot (split-dark-deals y≈1187–1210). |
| **2**: late Steam quotes freeze the ranking | **Resolved** | Quotes are attached on the server. In every capture the ledger runs savings, then "Steam price unavailable", then "No Steam match". Civilization IV's $18.60 now sits 5th among the ledger rows (desktop-dark-deals y≈1740). The once-only transform move happens before the user interacts (deals/page.tsx:530–548). |
| **3**: zero-length chart line | **Partial** | **Done:** the gate needs a pair of observations on consecutive days; the axis says "Since Nov 18"; only interior gaps are shaded; the outage hides the periods.<br>**Still open:** the masthead still reads as a grey slab (fix 5). |
| **4**: ledger names, type, wraps, editions | **Mostly resolved** | **Done:**<br>- names like `Track ${title}` and `Find ${title} on Steam`;<br>- Track at 15 px, matching Buy;<br>- a 44 × 44 bookmark button on phone;<br>- the "Offer · Steam · You save" header;<br>- "Steam edition $79.99" on one line at ≥1024;<br>- "Free ↗";<br>- titles clamped to 3 lines at 768–1023.<br>**Still open:**<br>- at 1024 the 2-line clamp cuts "Warhammer Age of Sigmar: Realms of Ruin…" and drops "Ultimate Edition";<br>- the 840 cells wrap (fix 4). |
| **5**: radar hub, rim, caption, legend, type | **Resolved** | **Radius:** r = 14 + 80·f² (price-radar.tsx:20).<br>**Labels:** 12 px, breaking only between words.<br>**Rim:** the Epic dot clears its label by about 24 px (desktop x≈992 → 1016).<br>**Caption:** reads "11 beat Steam · 13 can't compare", with no zero terms.<br>**Legend:** only the symbols that are present.<br>**Heading:** "Price Radar" now has its word space. |
| **6**: Wishlist blank while loading; Deals freshness; "partner store" | **Resolved** | **Wishlist:** skeleton cards while loading.<br>**Freshness:** "Prices checked … · USD" is back at every width.<br>**Seller names:** AllYouPlay and IndieGala now show by name, and no "partner store" is left. |

**astra round 11**

| Fix | Status | Evidence |
|---|---|---|
| 1. Edition identity through Wishlist | **Resolved** | The button is labelled "+ Wishlist base game", and it saves `baseTitle` with the base app and no edition price (game-ui.tsx:479, 503–529). |
| 2. Expire from the upstream check time | **Resolved** | `checkedAt` comes from the upstream read and is kept on cache hits (steam-discovery.ts:541, 503–527). The comparison uses whichever of the store check and the Steam check is older (deal-comparison.ts:92–95). |
| 3. Unavailable vs no match | **Partial, and inverted in two places** | The base-game statuses exist (ok / no-price / unavailable). But a delisted app now reads "unavailable · Retry" forever, and an edition lookup that misses the budget still reads "No Steam match" (fix 2). |
| 4. Target label position | **Resolved** | See 1a above. |
| 5. Per-period availability | **Resolved (code)** | Availability is decided per period (price-chart.tsx:532–545); 90d and 365d are enabled in the 30d capture. I didn't run the reload case. |
| 6. Radar accounts for every result | **Resolved** | Ties and Steam-cheaper results are counted, and the radar collapses at zero (`beatSteam + ties > 0`, deals/page.tsx:597–602). At 768–899 the eyebrow reads "12 beat Steam · 12 of 24 compared"; phone shows it too. |

## What improved
- **The ledger finally ranks honestly on a cold load.**
  - Server-attached quotes mean the first reveal is the real order.
  - The column header and right-aligned Plex columns make 1440 and 1024 read like a price sheet.
  - "Free ↗" and "Steam edition $79.99" fit on one line.
- **The radar earns its masthead.**
  - Every dot is a store's saving, the hub is reserved for ties, and the labels are legible.
  - The caption, eyebrow and ledger all agree ("11 of 11 … 11 beat Steam · 13 can't compare").
- **Wishlist loading is designed now.**
  - Skeleton cards appear in title order and keep their target values.
  - Title A–Z as the default means cards never reorder in view.
- **The phone billboard is a proper hero:** a full-width condensed title, the eyebrow, and Buy with a bookmark button.
- **Seller names and freshness are back,** so every Buy says where it goes and the page says how old its prices are.

## BLOCKING FIXES

### 1. Two cascade bugs that cap the score (a11y and layout gates)
**a) Active Wishlist badge contrast, about 1.2:1 dark and 2.4:1 light** (see the a11y gate):
- **Fix:** in styles.css, after line 729, add `.nav-link[aria-current="page"] .nav-count.nav-alert { color: var(--primary-foreground); }`. Alternatively, scope line 226 to `.nav-count:not(.nav-alert)`.
- Check that the phone bottom-bar badge picks up the same rule.
- **Audit:** run axe a second time after `networkidle` on Wishlist, Home and Deals, so content that depends on prices is checked. Alternatively, add an explicit contrast check of `.nav-count` against its background (≥ 4.5:1) at all five widths.

**b) The wishlist strip's 768–1023 layout never applies:**
- **Cause:** styles.css:889–893 (`.wishlist-strip ul { @apply grid gap-3 md:grid-cols-3 }` and `.wishlist-strip li { grid-cols-[72px_minmax(0,1fr)_auto] }`) comes later in the same `@layer components` than deals.css:864–905. The explicit `repeat(3, 1fr)` template therefore beats `grid-template-columns: none`, and `grid-auto-columns: minmax(380px, 1fr)` only ever sizes implicit columns.
- **Evidence:** one item measures exactly a third of the strip at every width: about 219 px at 768, about 304 px at 1024 (x≈45–348) and about 368 px at 1440 (x≈157–524).
- **Fix:**
  - Delete `md:grid-cols-3` and the `li` columns from styles.css:889–893, and let deals.css own the layout.
  - Or raise the specificity in deals.css to `.deals-page .wishlist-strip ul` / `li`.
- **Acceptance:** at 768 and 840, "$3.76 under target" is on one line with no ellipsis. Add an audit check that `.wishlist-strip .strip-meta` has `scrollWidth <= clientWidth`.

### 2. Steam state copy is inverted: delisted apps say "Retry" forever, and timed-out edition lookups say "No Steam match"
**Evidence:**
- **"Unavailable" for delisted apps.** "Middle-earth: The Shadow Bundle" and "LEGO Star Wars: The Skywalker Saga Galactic Edition" read **"Steam price unavailable · Retry"** in *every* happy-path capture (desktop-dark-deals y≈2390–2450, laptop, split, phone-dark-deals y≈3020–3215, light).
  - Both rows also show the fallback art icon, which is what a Steam app with no store page looks like.
  - **Cause:** steam-discovery.ts:545–547 maps a per-app `{"success": false}` (Steam's answer for a delisted or non-store app) to `unavailable`, the same as a network failure.
  - `cachePrices` skips `unavailable` (:520), so every page load and every Retry asks Steam again and gets the same answer.
  - On phone and at 840 the copy also wraps as "Steam price unavailable · / Retry", leaving a dangling separator.
- **"No Steam match" for lookups that never finished.** Editions the server didn't match in time render "No Steam match" (deal-cards.tsx:184).
  - The causes include the 1.5 s budget (edition-match.ts:203–217), a Steam search outage (`findSteamMatch` returns `undefined`, :64–89), and the 40-lookups-per-request cap (:34, :177).
  - No client query follows up on them. "No Steam match" claims a confirmed miss when the check never finished; astra's round-11 fix 3 asked for exactly that distinction.

**Fix:**
- **Server, base quotes:** in `readSteamApps`, if the response body parsed and `body.data[id]` is `{success:false}`, return `{ status: "not-listed", checkedAt }` and cache it for 24 h. Keep `unavailable` only for a failed or unparseable response.
- **Client:** show "Not on Steam's store" for `not-listed`, with no Retry and no Track for the Steam app (send Find to the Add game dialog instead).
- **Server, editions:** return a `steamMatchStatus` on every unmatched offer:
  - `"none"`: the definitive miss already cached as `null`;
  - `"pending"`: the budget or the cap ran out;
  - `"unavailable"`: the search failed.
- **Client, editions:**
  - `pending` reads "Checking Steam…". Add a follow-up query `backlog.matchSteamEditions({ titles })` for those rows, with the same once-only ledger move as base quotes.
  - `unavailable` reads "Steam check unavailable · Retry".
  - Reserve "No Steam match" for `none`.
- **Copy:** put Retry on the same line as its sentence (`white-space: nowrap` on "unavailable · Retry"), or drop the "·" and give Retry its own line.
- **Tests:**
  - an API fixture of `{"123":{"success":false}}` produces `not-listed`;
  - an e2e test with a 2 s Steam search shows "Checking Steam…" then a match, and never "No Steam match".

### 3. Duplicate rows for the same edition, and half the default page can't compare
**Evidence** (desktop-dark-deals y≈2280–2820): of the 13 "No Steam match" rows, **6 repeat another row**:
- "Back 4 Blood Deluxe" (IndieGala $7.99) and "Back 4 Blood: Deluxe Edition" (GamersGate $9.00);
- "Back 4 Blood Ultimate" ($8.88) and "Back 4 Blood: Ultimate Edition" ($10.00);
- "Hogwarts Legacy: Deluxe Edition" ($6.19) and "Hogwarts Legacy: Digital Deluxe Edition" ($7.00).

The pricier copies are noise. CLAUDE.md asks for "one card per game", and the product promise is the comparison, yet 12–13 of the 24 default rows can't compare.

**Cause:**
- `normalTitle` (deal-cards.tsx:46–53) keeps "edition" and "digital", so `groupDeals` (:56–86) can't merge these titles.
- `findSteamMatch` accepts only an exact package title (`sub.title === title`, edition-match.ts:77). "Hogwarts Legacy: Deluxe Edition" therefore misses Steam's "Hogwarts Legacy Digital Deluxe Edition", and "Back 4 Blood Deluxe" misses "Back 4 Blood: Deluxe Edition".

**Fix:**
- **Group unmatched offers on an edition key:** `normalizeEditionTitle(title)` with a trailing `edition` removed and `digital deluxe` mapped to `deluxe`. The cheapest offer leads, and the row shows "+1 store", as Suicide Squad already shows "+7 stores".
- **Use the same key in `findSteamMatch`,** but accept the alias only when exactly one package in the base app's `package_groups` maps to that key. This avoids confusing a Deluxe with a Digital Deluxe when a game sells both.
- **Acceptance:** no two default rows share an edition key, and an e2e fixture with these 6 titles produces 3 rows.

### 4. The ledger at 768–1023 is squeezed (owner priority: 840 and 1024 are first-class)
**Evidence:**
- **At 840** (split-dark-deals y≈1410–2080):
  - every saving wraps to two lines ("save / $73.00") in the 82 px column;
  - "Steam edition / $79.99" stacks;
  - "No Steam / match" wraps in all 12 unmatched rows;
  - "Steam price / unavailable · / Retry" takes three lines;
  - "Track▾" fills its 60 px button edge to edge (x≈750–806);
  - Suicide Squad alone fits "Steam $3.49 save $0.55" on one line, so the column zig-zags.
- **At 1024:** "Warhammer Age of Sigmar: Realms of Ruin…" loses "Ultimate Edition", the edition the $74.99 comparison depends on (laptop-dark-deals y≈1780–1800).

**Fix** (deals.css:816–850):
- **Track:** use the phone's 44 × 44 bookmark icon button at 768–1023 (hide `.deal-track-label` and the chevron), so the actions column becomes `96px + 44px`.
- **Columns:** `grid-template-columns: 96px minmax(0,1fr) 72px 118px 92px 146px`.
- **Saving cell:** drop the word "save" in ledger cells, since the header already says "You save". Show `$73.00` in lime, with `white-space: nowrap`.
- **Unmatched cell:** "No Steam match" becomes "No match" at this width, with the full text in the cell's `title` and `aria-label`.
- **Titles:** extend the 3-line title clamp to `width < 1280px`.
- **Acceptance:** at 840, every Steam and save cell is one line except "Steam edition" over its price, and rows stay ≤ 72 px.

### 5. The Wishlist masthead still reads as a grey slab
**Evidence:** at every width, 11 of the 14 plotted days are a full-height filled "No data" rectangle. That rectangle is the largest shape in the masthead (desktop-dark-wishlist x≈1085–1278, y≈196–248):
- the only line is a 20 px lime stub at $32.99 (Nov 18–19);
- today is a lone 4 px dot past the gap;
- the "No data" key floats on its own row about 40 px lower (y≈335), right-aligned and away from the plot;
- the caption reserves `min-height: 2lh` twice (radar-chart.css:341–344), leaving the empty rows between "$26.76 today · GameBillet", "No data" and "Lowest recorded…".

The data is honest; the drawing makes the absence the hero.

**Fix** (price-chart.tsx:255–314, 424–425; radar-chart.css:332–344):
- **Gaps:** draw interior gaps as an 8 px hatched band on the x-axis (`stroke: var(--muted-foreground)` at 35%, 45° hatch via `<pattern>`) instead of a full-height fill. When the gap is ≥ 56 px wide, put an inline 12 px label centred in it: "No data · Nov 20–30". Delete the separate key.
- **Today:** label the mark in place: "$26.76 today", 12 px mono, left of the dot, with the same collision rule as the target label.
- **Caption:** one line, "GameBillet · Lowest recorded $25.57 (Dec 2024, CheapShark)". Remove the `2lh` minimums now that nothing loads late.
- **Acceptance:** the plot's hatched area is ≤ 15% of the plot area, and the masthead is ≤ 220 px tall at 1440.

### 6. Offline and outage states say the wrong thing, or nothing
- **Offline Deals:**
  - The wishlist strip claims "Nothing on your wishlist is at a price worth buying yet" (desktop-dark-state-offline-deals y≈510), but online Hades is $3.76 under target.
  - **Cause:** `WishlistOnSale` has no offline or unavailable branch (deals/page.tsx:131–137).
  - **Fix:** offline shows "Wishlist prices refresh when you reconnect."; an outage shows "Couldn't check wishlist prices · Try again".
  - The page also stacks two offline messages (the inline "Deals need a connection" and the toast at y≈878–943); keep the inline one on Deals.
- **Wishlist outage:**
  - The status row is only a "Check prices now" link (desktop-dark-state-outage-wishlist y≈449), and the explanation is the eyebrow 300 px above it.
  - **Fix:** in place of the summary line, show "Couldn't reach the stores just now. Your targets are saved." with Try again (wishlist/page.tsx:551–572). The card's "—" becomes "Price unavailable" (13 px muted) so the card doesn't look broken.

## KEEP
- **Honesty:**
  - the upstream `checkedAt` kept on cache hits;
  - the 5-minute expiry on either input;
  - one `dealComparison` driving the eyebrow, radar, ledger and Buy;
  - "Prices checked … · USD" from the oldest upstream time;
  - "+ Wishlist base game" with no edition price carried over;
  - Steam offers never "beating" Steam.
- **Deals:**
  - the billboard, then 3 cards, then the ledger with its header row;
  - server-attached quotes;
  - the once-only, transform-only ledger move before interaction;
  - "Free ↗";
  - CheapShark seller names;
  - the phone billboard (full-width title, eyebrow, bookmark Track);
  - the coverage eyebrow below 900 px.
- **Radar:** r = 14 + 80·f², 12 px labels that break between words, a legend that lists only present symbols, the zero-dot collapse, one tab stop.
- **Wishlist:**
  - skeleton cards in title order;
  - Title A–Z as the default;
  - the left-anchored target label with its audit gate;
  - per-period availability;
  - the "Since …" axis;
  - the outage chart without periods.
- **Everything else:**
  - the Home layout (Price watch, Play next, metrics);
  - the Updates chips and patch counts;
  - the game page's price-first grid with the dated CheapShark low;
  - Barlow Condensed with Plex Mono;
  - the olive/lime palette;
  - reduced-motion behaviour.

## Nitpicks (not blocking)
- **Eyebrow at ≥ 900:** "11 of 11 store deals beat Steam" reads as "every deal", while 13 can't compare. The coverage form, "11 beat Steam · 11 of 24 compared", is clearer at every width.
- **"Find":** the visible label is just "Find" next to "Buy". Use "Track" for every row (opening the Add game dialog pre-filled when there's no app) so the actions column is uniform.
- **Radar key:** the key column is about 120 px wide (x≈786–905), so the scale, legend and caption wrap ("12 can't / compare") while about 250 px to the left sits empty. Give it 180 px.
- **Phone cards frame:** the bright 1 px box around the three phone cards is still there (phone-dark-deals y≈1005–1605).
- **Billboard art:** the 40 px empty ink band to the right of the portrait cover at 1440 is still there (x≈1264–1304).
- **Billboard Buy wrap:** "Buy at / Gamesplanet" still wraps at 768–1024. At 768, "+ Wishlist base game" (558–730) is also wider than its siblings (558–719).
- **Updates chips:** they reserve count-badge space even with no count. "Cyberpunk 2077" has about 45 px of trailing blank at 1024 (laptop-dark-updates x≈255–300) and on phone.
- **Wishlist terms:** the card says "Lowest ever $25.57" and the chart says "Lowest recorded $25.57 · Dec 2024 (CheapShark)". Pick one term and date the card. Hades' "1 store compared" with "Steam matches the best price" still reads as a trivial win.
- **Wishlist cards:** about 45 px of blank tail below View game / Remove (desktop y≈905–948).
- **Accessible name:** the "+ Wishlist base game …" `aria-label` starts with "+", which screen readers say aloud as "plus". Use "Add the base game, {title}, to your wishlist".
- **Phone nav:** the Library badge "3" still overlaps its icon (phone-dark-wishlist bottom bar).
- **Game page at 840:** "Launch in Steam" and "Steam store page" stack at different widths (24–193 and 24–206); match them.
