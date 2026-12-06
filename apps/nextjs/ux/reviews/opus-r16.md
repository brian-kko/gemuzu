# Opus review: round 16

SCORE: 9.3/10 (9.26 weighted, no gate fails)
Categories: 1 9.3 · 2 9.2 · 3 9.1 · 4 9.3 · 5 9.2 · 6 9.5 · 7 9.4 · 8 9.2

(Weighted: 1.395 + 1.84 + 1.365 + 0.93 + 0.92 + 0.95 + 0.94 + 0.92 = 9.26. Round 15 was 9.18, capped by layout and states.)

Every round-15 blocking fix from both reviewers is in, and I checked each one in a capture, in code or in e2e. For the first time since round 13, every gate passes for me.

The Steam fallback is honest throughout:
- positive verdicts stand;
- misses say coverage was partial;
- nothing is compared that wasn't.

What keeps this build from 9.5 is no longer honesty. It's how the outage reads:
- **Repetition:** the outage is announced four to six times per page, with up to four "Try again" buttons. None of them can work while the new breaker has CheapShark paused for 15–60 minutes.
- **Offline:** Wishlist cards blame the stores when the user is offline.
- **Phone Deals fallback:** the rows look unanchored.
- **Desktop Deals fallback:** the page looks half-empty.

The note calls these the most-seen states during an outage, so they now carry the weight the happy path used to.

**Evidence caveat (not scored against the build).** The capture set is the replayed `cheapshark-429` run, so these surfaces appear in no capture for the second round running:
- the billboard;
- the radar;
- compared and uncompared rows;
- ≥ 1280 pairing;
- the saved catalog (`both-down` wasn't run).

I scored them from code and e2e at their round-14/15 levels. See fix 5.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - Deals labels the fallback "Steam sales · other stores unreachable" and "Showing Steam's current sales", with a "Steam price" column and no "You save" or radar (desktop-dark-deals y≈140, 704, 759).
  - Wishlist and Home say "Above target on Steam", with `data-alert-state="UNKNOWN"` for Steam-only misses (price-ui.tsx:487–495).
  - "Lowest ever" needs a CheapShark source (price-ui.tsx:152–159).
  - Deals rejects each read on its own (deal-comparison.ts:106–112).
  - The catalog low reads "Lowest recorded $17.99 · saved Oct 29" (desktop-dark-game-owned y≈602).
- **a11y P:**
  - 0 serious/critical axe findings in 111 captures, and 25/25 focus stops are visible.
  - Card retries are named for their game (wishlist/page.tsx:178).
  - The fallback store note has sr-only "until other stores respond".
- **layout P:**
  - No overflow, clipped text or chart collisions.
  - Real store names are e2e-tested at 768–1440 for live and saved rows, with no "…" and one line (smoke.spec.ts:1489–1590).
  - The audit flags any `.deal-buy-full` overflow (audit.spec.ts:268).
- **stability P:**
  - Worst CLS is 0.091 (desktop empty Library), then 0.088 (desktop offline Wishlist; see fix 2).
  - phone-dark-wishlist is 0, so the loading → sparse jump is gone.
  - No non-simulated errors.
- **states P:** loading, sparse, outage and offline all exist and name a next step. The defects in fixes 1–2 are about wrong or futile next steps, not missing ones, so I score them under trust and states rather than failing the gate.
- **touch P:**
  - 0 phone targets under 44 px.
  - The FEZ edge-tap test passes at both edges (smoke.spec.ts:1251–1281).

## Previous blocking fixes: resolved / partial / not

**Opus, round 15**

| Fix | Status | Round-16 evidence |
|---|---|---|
| **1**: Deals ledger ellipsizes store names | **Resolved (e2e; not in captures)** | The ellipsis is gone, and paired ≥ 1280 rows drop the verb, not the store ("Green Man Gaming ↗"; the accessible name keeps the verb). The e2e runs {GMG, Epic, GameBillet, Fanatical} × {live, saved} × {768, 840, 1024, 1280, 1440} and asserts `labelFits`, one line, no "…" and an 8 px gap (smoke.spec.ts:1489–1590). The audit gates `.deal-buy-full` overflow. |
| **2**: Steam-only "no hit" verdicts | **Resolved** | **Home** (desktop-dark-dashboard):<br>- eyebrow "Steam prices only right now" (y≈140);<br>- "Above target on Steam" ×2 (y≈566, 648);<br>- Try again (y≈702);<br>- PRICE ALERTS caption "Steam only · other stores didn't respond" (y≈1127).<br>**Wishlist:** "Only Steam answered for 2 of 2 games; none is at your target there. · Try again" (y≈428).<br>**Deals strip** (y≈504).<br>**Code and tests:**<br>- `checked` counts only full coverage (price-ui.tsx:404);<br>- "No live Steam comparison" is hidden for steam-only (wishlist/page.tsx:200–203);<br>- e2e at smoke.spec.ts:6254–6300. |
| **3**: Wishlist masthead outage/sparse | **Resolved** | **Outage** (desktop-dark-state-outage-wishlist):<br>- no skeleton pill;<br>- no unlabelled dashed line;<br>- caption "--- Your target $25.00 · Helldivers 2" and "Price history returns when store prices load. · Try again" (y≈297–317).<br>**Loading** reads "Loading price history…" (state-loading-wishlist y≈297).<br>**No jump:** "Showing sample games" sits at y=392 in loading, sparse and outage, and phone-dark-wishlist CLS is 0 (the new audit gate). |
| **4**: saved-catalog ledger keeps live columns | **Resolved in code, not captured** | **Code:**<br>- The "Offer · Steam · You save" header shows only above compared rows (fbfc0f2).<br>- The masthead slot reads "Saved offers · Oct 29" (deals/page.tsx:913–916).<br>- Dates are "Oct 29", with a dated tag.<br>**Not seen:** no `both-down` capture. |
| **5**: "No data" labels the target; today's mark reads as an icon | **Resolved** | **Gap label:** "No data" is centred under the band, below the axis (desktop-dark-wishlist-gap-target x≈1157–1206, y≈274; band y≈258–266). Same at 390 (phone-dark-wishlist-gap-target).<br>**Today's mark:** a solid `--signal` triangle (price-chart.tsx:760).<br>**Nit:** it renders at about 7 × 6 px, against the 10 × 9 asked. |

**astra, round 15**

| Fix | Status | Evidence |
|---|---|---|
| **1**: one timestamp on game detail | **Resolved** | `usePriceDeadline` fires at once when a claim is already past expiry and the clock lags (price-ui.tsx:248–263). `priceState`/`steamDelta` now take `now` (:120–122, 556–562). e2e: "no saving from a response whose Steam read had already expired" (smoke.spec.ts:6432). |
| **2**: Deals checks both reads | **Resolved** | `untrusted()` is applied to the store read and the Steam read separately (deal-comparison.ts:106–112). There are e2e tests for each read alone at +10 min (smoke.spec.ts:6324–6360). |
| **3**: one coverage count | **Resolved** | **Zero fresh checks:** the masthead shows no numeric verdict (`!checked.some(hasTarget)` → null, wishlist/page.tsx:667–668).<br>**Steam-only misses:** "Neither target was met at Steam. Other stores couldn't be checked." (desktop-dark-wishlist y≈140).<br>**Steam-only hits:** "Target met at Steam" stands (:659–662). |
| **4**: free seller and edition suffix | **Resolved (e2e)** | **Free** stays in the price column, and the action reads "Get at Epic Games Store" (smoke.spec.ts:1538–1545). Titles wrap pretty to two lines. |
| **5**: short phone titles | **Resolved** | An inline-flex link with a real 44 × 44 px box; taps 2 px from either edge open the game (smoke.spec.ts:1251–1281). |
| **6**: chart loading vs outage | **Resolved** | Loading and outage now differ in copy and control:<br>- **Loading:** "Loading price history…" with the period skeleton.<br>- **Outage:** no outline, caption with Try again.<br>Both keep the same frame height. |

Round-14 nits (item 8) are visibly fixed:
- the Home excerpt "…" (desktop-dark-dashboard y≈911);
- Updates corner badges at 840 (split-dark-updates y≈385);
- phone tab-bar badges clear their icons;
- game-detail buttons share one width at 840;
- "Lowest recorded $17.99 · saved Oct 29";
- outage cards name their state.

## What improved
- **The fallback is a real product state, not an error page.**
  - Deals shows Steam's live specials with their own row layout: price · was · discount on one line, and "Stores: Steam only" in the picker's slot.
  - Home keeps its whole layout and changes only its claims.
  - The game page says "this is Steam's price" with Try again.
- **Verdict logic is finally asymmetric, as it should be:**
  - a Steam-only hit is a buyable fact;
  - a Steam-only miss is labelled partial.

  The eyebrow, summary, Deals strip and Home metric all draw on one `partial/checked` split.
- **The chart's states share one frame.** Loading, sparse, drawn and outage keep one height with distinct copy. The sparse note picks among three layouts and three bands before it falls back to the caption.
- **Rate-limit hygiene:**
  - the breaker with a single probe;
  - batched `games?ids=`;
  - cached identities;
  - a pre-expiry re-check on Deals;
  - replayed audits.

  Gemuzu is now a better citizen of its free upstream.

## BLOCKING FIXES

### 1. The outage is announced 4–6 times per page, with retries that can't succeed while CheapShark is paused (hierarchy, trust, states)
**Evidence:**
- **desktop-dark-wishlist:**
  - the eyebrow "Neither target was met at Steam. Other stores couldn't be checked." (y≈140);
  - the summary "Only Steam answered for 2 of 2 games; none is at your target there. · Try again" (y≈428);
  - each card "at Steam · Other stores couldn't be checked · Try again" (y≈640–663);
  - each card's "Above target on Steam" (y≈693).

  That's the same fact six times and three Try again buttons.
- **desktop-dark-state-outage-wishlist:**
  - "Prices unavailable" (y≈140);
  - the chart caption with Try again (y≈317);
  - the summary with Try again (y≈428);
  - each card "Stores didn't respond · Try again" (y≈651), plus "The price track returns when stores respond." (y≈799).

  That's four Try again buttons. On phone they fill the first two screens (phone-dark-state-outage-wishlist y≈472, 635, 879, 1329).
- **desktop-dark-deals:**
  - the eyebrow;
  - "Stores: Steam only";
  - the strip with Try again (y≈504);
  - the banner with Try again (y≈704).

  Two retries for one failure.
- **Futile retries:** one 429 opens the breaker for 15, then 30, then 60 min plus jitter (upstream-breaker.ts:17, 43–47). Meanwhile the API silently falls back to Steam, and no route exposes the breaker state (no `openUntil` outside upstream-breaker.ts). So every Try again in that window returns the identical Steam-only answer after a "Checking…" flash. Gemuzu offers a next step it knows can't work.

**Cause:**
- Card-level coverage copy renders whatever the page state (wishlist/page.tsx:171–196, 314–318).
- The Deals strip (deals/page.tsx:189–208) and banner (:1242–1257) each own a retry.

**Fix:**
- **API:** add `otherStores: { status: "ok" | "paused" | "failed"; retryAt?: string }` to `searchDeals` and `getGamePrices`. Use "paused" with `retryAt` from the breaker's `openUntil`; "failed" covers non-429 errors.
- **Say it once per page, with one control:**
  - **Wishlist:** the summary line.
  - **Deals:** the banner. The strip says nothing extra (see fix 4).
  - **Home:** the Price watch footer.
  - **Cards:** when a card's coverage equals the page's, it shows only "at Steam" and the badge. Per-card Try again only when that card differs (one game failed, others didn't).
- **While paused:** "Other stores are rate-limiting us. Next check about 1:05 PM." with no Try again, and `refetchInterval` set to `retryAt`. While failed: one "Try again".
- **Eyebrow and summary must not restate each other:**
  - eyebrow "Neither target was met at Steam";
  - summary "Other stores couldn't be checked · next check about 1:05 PM".

**Acceptance:**
- In the `cheapshark-429` captures, ≤ 1 retry control per page and none while paused.
- The outage stated at most twice (eyebrow + one notice) on Wishlist, Deals and Home.
- An e2e test with the breaker open asserts the retry time and no "Try again".

### 2. Offline Wishlist cards blame the stores and offer a retry that can't run
**Evidence:** desktop-dark-state-offline-wishlist.
- Both cards say "Stores didn't respond · Try again" (y≈511) and "The price track returns when stores respond." (y≈660).
- The eyebrow says "Prices refresh when you reconnect" and the bottom notice says "You're offline" (y≈898).
- The masthead chart vanishes when offline (`!offline &&`, wishlist/page.tsx:686–687). This page has the second-worst CLS in the run, 0.088, 0.012 under the gate.

**Cause:**
- The card's `!offer && state === "unavailable"` branch ignores the connection (wishlist/page.tsx:171–184, 314–318).
- `failed` includes `!connection.online` (price-ui.tsx:340–345).

**Fix:**
- **Cards when offline:** pass `offline` to `WatchCard`. They read "Offline · prices refresh when you reconnect" with no button, and the track note reads "The price track returns when you're back online."
- **Chart:** keep the outage frame offline, with the caption "Price history returns when you reconnect.".
- **Notice:** move the offline notice into the summary-row slot (it currently sits below the cards; on phone that's y≈1450+).

**Acceptance:**
- No "Stores didn't respond" and no Try again in the offline captures.
- desktop-dark-state-offline-wishlist CLS ≤ 0.02.

### 3. Phone Steam-fallback Deals: the Buy link floats, and the strip's copy is glued and gapped
**Evidence:**
- **Buy link** (phone-dark-deals, every row, both themes): "Buy at Steam ↗" is a text link centred in its `1fr` cell (x≈115–223, e.g. y≈987).
  - It sits 89 px right of the price's left edge (x≈26) and 97 px left of the Track button (x≈320), aligned with nothing.
  - Its underline breaks before "↗".
- **Strip** (y≈515–549):
  - It reads "…didn't / respond.·Try again", with the separator glued to both words.
  - The second line sits 34 px below the first because the coarse Try again is a 44 px `inline-flex` box (deals.css:44–51).

**Cause:**
- `.deal-results :is(.deal-row,.deal-card) .deal-actions { grid-template-columns: minmax(0,1fr) 44px }` (deals.css:806–812), with the text link centred by default.
- `<span aria-hidden>·</span>` has no surrounding spaces (deals/page.tsx:196).

**Fix:**
- **Buy link:** on phones, make the steam-sale Buy a full-width secondary button filling the `1fr` cell (44 px tall, 1 px `--control-border`, label "Buy at Steam ↗"), matching the Wishlist card's button. The row then reads price line → [Buy at Steam ↗][bookmark].
- **Strip separator:** render " · " with spaces.
- **Strip retry:** give the coarse Try again `display:inline-block; padding-block:12px; margin-block:-12px`, so the target stays 44 px without growing the line.

**Acceptance (390 px):**
- The Buy box's left edge is within 2 px of the price's left edge, and its right edge is 8 px from Track.
- The strip's line pitch is ≤ 24 px.
- The text contains "respond. · Try again".

### 4. Desktop Deals in the Steam fallback looks half-finished
**Evidence** (desktop-dark-deals, laptop-dark-deals, desktop-light-deals):
- **Masthead:** the right half (x≈700–1304, y≈110–260) is empty.
  - The cached state got "Saved offers · Oct 29" in the radar slot.
  - The fallback gets `undefined` (deals/page.tsx:897–919).
- **Dead gutter:** every row has a 64 px gutter before the thumbnail (x 136–200 at 1440, x 24–88 at 1024). The 120 px first column is the compared ledger's, with the art pushed to its end.
- **Strip:** a 133 px box (y≈420–552) for one 13 px sentence.
- **Ledger gap:** about 290 px of blank between title and price at 1440.

**Fix:**
- **Masthead:** fill the radar slot in the fallback with a compact status block, top-aligned with the heading:
  - "Steam sales" (Barlow Condensed label);
  - "9 games · checked just now";
  - "Other stores · next check about 1:05 PM" (14 px muted, Plex Mono figures).

  Or use a three-card "Steam podium" of the deepest discounts, in the deck's style.
- **Rows:** `.deal-row[data-steam-sale]` uses a 64 px first column, so art sits on the ledger's left edge and the title column takes the slack.
- **Strip:** with no items in the fallback, collapse it to its 56 px `--strip-row`, or fold its message into the banner (with fix 1).

**Acceptance (fallback captures at 1024 and 1440):**
- no masthead blank wider than 400 px;
- art left edge = ledger left edge ± 2 px;
- strip height ≤ 80 px;
- CLS stays ≤ 0.03.

### 5. The happy path still isn't in any capture (evidence, not a defect)
The billboard, radar, compared and uncompared rows, ≥ 1280 pairing and the saved catalog last appeared in a capture in astra's 06:41 audit. I'm not docking points for it, but I can't call surfaces I haven't seen "polished without reservations" two rounds running.

**Fix:**
- **Compared Deals:** add `state-deals-compared` captures at 390, 840, 1024, 1280 and 1440, from the e2e `mockDealResults` fixture (12 compared + 12 uncompared, with GMG, Epic and a free offer).
- **Saved catalog:** add a `both-down` capture.

**Acceptance:** those captures are in report.md and pass every gate.

## KEEP
- **Honesty:** positive Steam-only verdicts stand and misses say partial; "Lowest ever" only from CheapShark history; "Lowest recorded … · saved Oct 29"; each read checked on its own with 2 min skew; `usePriceDeadline` catch-up; the 30 s pre-expiry re-check with `PRICE_REUSE_MS`; the 60 s back-off.
- **Fallback layout:** "Stores: Steam only" in the picker's slot (CLS 0–0.035); Steam-sale rows with price · was · discount on one line; the subtitle kept for stability; offline Deals with "Open wishlist / Open library".
- **Chart:** one frame for every state; distinct loading copy; the verdict on its own line; "No data" under its band; the caption fallback for collisions; the most-history default with a picker.
- **Deals ledger** (from e2e): full store names, with the verb dropped before the store; Free in the price column; compared offers first; package-ID grouping; "Still checking Steam · Retry".
- **Everything else:** Home's stacked What changed; Updates corner badges; the game page's price-first grid; the Barlow Condensed and Plex Mono pairing; the olive/lime palette; reduced motion; the boot cart.

## Nitpicks (not blocking)
- **Sparse chart** (desktop-dark-wishlist x≈984–1290, y≈180–280):
  - the note's two lines sit on a 10-unit pitch, which reads cramped;
  - the axis says "Since Dec 6 … Dec 6": say "Tracking since today" when the range is one day;
  - the today triangle is about 7 × 6 px.
  - A single observation could show something useful: a vertical bracket from today's mark down to the target line, labelled "$14.99 to go".
- **Wishlist card tail:** cards keep about 50 px of blank below View game (desktop-dark-wishlist y≈900–954). The 390 px `min-height` (wishlist.css:176–178) assumes the comparison line that steam-only hides.
- **Game detail Steam-only:** "Steam price $17.99 at Steam", then a "Steam baseline $17.99" ledger row (desktop-dark-game-owned y≈538–728). That's three Steams and nothing to compare; hide the baseline row in steam-only.
- **Fallback sort:** "Best deals" in the fallback is Steam's featured order (Dirt Town −20% above RDR2 −75%), because `dealFallbackSort` returns 0 (steam-discovery.ts:455–466). Default to discount, or label the order "Steam's picks". "24 at a time" does nothing with about 10 specials.
- **Fallback search:** the banner still says "Showing Steam's current sales" for a search (desktop-dark-state-deals-no-results y≈704); use "Searching Steam only".
- **Loading label:** loading Wishlist cards label the skeleton "Lowest ever", which then settles to "Lowest recorded" (state-loading-wishlist y≈744). Use "Lowest" while pending.
- **Phone Wishlist gaps:** about 70 px reserved blank between the chart caption and "Showing sample games" (phone-dark-wishlist y≈465–535), and about 65 px before the search box.
