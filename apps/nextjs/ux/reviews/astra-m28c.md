# Gemuzu UI council — M2.8 second re-check · astra

**SCORE: 9.0/10** · `feat/m28-fixes` at `4db955e` · **9.475 weighted, capped by the states gate**

Categories: 1 9.6 · 2 9.7 · 3 9.5 · 4 9.4 · 5 9.6 · 6 9.5 · 7 9.4 · 8 8.8

**Milestone verdict — below the 9.5 floor.**

The visual redesign is ready. The radar, price watch, timeline and intermediate-width compositions are the strongest versions I've reviewed. The new tests address most of the previous findings precisely.

Four of the six blocking fixes across both reviews are resolved. The other two concern the same remaining Updates behavior. I also reproduced one new regression in Wishlist's outage editor.

I would hold the milestone for **two focused corrections**, with no further visual redesign.

## Categories

| # | Category | Weight | M2.8b | M2.8c | Weighted |
|---|---|---:|---:|---:|---:|
| 1 | Value clarity & audience fit | 15% | 9.6 | **9.6** | 1.440 |
| 2 | Visual craft & identity | 20% | 9.7 | **9.7** | 1.940 |
| 3 | Information hierarchy & scannability | 15% | 9.4 | **9.5** | 1.425 |
| 4 | Interaction & motion | 10% | 9.1 | **9.4** | 0.940 |
| 5 | Responsive & mobile | 10% | 9.5 | **9.6** | 0.960 |
| 6 | Accessibility | 10% | 9.6 | **9.5** | 0.950 |
| 7 | Trust & data honesty | 10% | 9.4 | **9.4** | 0.940 |
| 8 | States & resilience | 10% | 8.9 | **8.8** | 0.880 |
| | **Total** | **100%** | **9.440** | | **9.475** |

The weighted score reaches 9.5 when rounded. The missing user-facing error state below triggers the rubric's cap.

## Hard gates

**Gates: honesty P · a11y P · layout P · stability P · states F · touch P**

| Gate | Verdict | Evidence |
|---|---|---|
| Pricing honesty | **PASS** | The new phone savings key uses `compareToSteam` with a live offer and independently fresh Steam price. Dated lows retain their freshness checks. Saved catalog offers remain dated and use check-price actions. [Saved Deals](../report/shots/split-dark-state-deals-saved.png) · [Price freshness](../../src/components/price-chart.tsx#L113) |
| Accessibility | **PASS** | Zero axe findings across 124 captures. All 25 audited keyboard stops show indicators. Timeline keyboard focus, named SVG pager controls and the Free target slider remain intact. [Report](../report/report.md#L120) |
| Layout integrity | **PASS** | Zero recorded overflow, clipped text, broken images or price-watch label collisions. The 768 px strip now displays the entire “lowest ever” qualification. [Tablet Deals](../report/shots/tablet-dark-state-deals-compared.png) |
| Stability | **PASS** | Peak CLS remains **0.095** on laptop game detail. Both Updates outage captures now record **0.000**. All 96 interaction checks pass, with 29 replayed upstream responses, zero misses and zero live requests. [Report](../report/report.md#L3) |
| States | **FAIL** | The terminal Updates outage has recovered its designed panel. However, an enabled Wishlist action can now fail without displaying or announcing its error while prices are unavailable. The unchanged status provides no recovery guidance for that failed action. [Phone outage](../report/shots/phone-dark-state-outage-wishlist.png) · Blocking fix 1 |
| Touch | **PASS** | Zero undersized phone targets in the audit. The coarse-pointer target field now measures at least 44 px. The timeline pager retains 44 × 44 px buttons, as does the terminal outage retry. [Tablet Wishlist](../report/shots/tablet-light-wishlist-price-watch.png) · [Cells tests](../../e2e/m28b-cells.spec.ts#L325) |

The production audit passes all 15 automated gates. The reported **258/258 e2e tests in one parallel run** also resolves my previous concern about the reliability of the suite.

The states failure comes from an interaction beyond the current audit and e2e fixtures.

## Previous blocking fixes

| Reviewer | Finding | Status | Re-check |
|---|---|---|---|
| astra 1 | Preserve readable Updates when a refresh fails | **Partly resolved** | A rejected query keeps its posts, timeline, selection and retry. An actual upstream Steam failure can still replace those posts with the terminal outage. |
| astra 2 | Share the Updates cutoff with feed date groups | **Resolved** | `asOf` reaches `GroupedNews` from the same rolling cutoff as the timeline and counts. The new test advances the clock across the boundary before remounting the tab. |
| astra 3 | Keep unread notifications consistent with the collection feed | **Resolved** | The navbar uses `ownPosts` with the same prioritized 24 games. Tests cover both the sequel exclusion and a genuine unread patch through navigation and dismissal. |
| astra 4 | Honor the motion constraint and guarantee the cell bound | **Resolved** | The compiled stylesheet uses opacity-only cell transitions. The verdict changes immediately. The new size fallback stays within 40 cells through the maximum permitted target. |
| Opus 1 | Restore the outage panel and preserve posts on failed refresh | **Partly resolved** | The panel, reserved height, rail help, offline recovery and rejected-query behavior are fixed. The remaining provider-failure case is shared with astra 1. |
| Opus 2 | Finish the radar's late-contact lock animation | **Resolved** | Completion follows `hud-lock-in.finished`, with a guard against a previous intro completing a later one. The new tests exercise a leader beyond 0.93 of a turn and a 2.3-second offscreen pause. |

**Four resolved, two partly resolved, none wholly open.**

## BLOCKING FIXES

### 1. Restore feedback when clearing a Wishlist target during a price outage

**New regression in this revision. States gate failure.**

[Phone outage](../report/shots/phone-dark-state-outage-wishlist.png) · [Desktop outage](../report/shots/desktop-dark-state-outage-wishlist.png) · [Feedback selection](../../src/components/target-cells.tsx#L248) · [Save handler](../../src/components/target-cells.tsx#L367)

The new outage copy is an improvement. “Your $25.00 target is saved” is specific and reassuring.

The problem is that **Clear target remains enabled while prices are unavailable**, which is reasonable because the user's saved target is independent of the store's response. The new `!unavailable` condition on `saveStatus` suppresses the outcome of that action.

I reproduced this with isolated component renders of both revisions, invoking the actual Clear target handler with resolving and rejecting save callbacks.

| Online with prices unavailable | `b599ab9` | `4db955e` |
|---|---|---|
| Before clearing | Prices return when stores respond. | Your $25.00 target is saved |
| Clear succeeds | **Target cleared.** Prices return when stores respond. | Set a target when prices return |
| Clear fails | **Couldn’t save. Please try again.** Prices return when stores respond. | **Your $25.00 target is saved** |

On rejection, the current status is identical to the status before the action. The error remains in component state and appears later when prices return.

The signed-in save path makes this consequential. [BacklogProvider](../../src/components/backlog-provider.tsx#L378) optimistically removes the target, restores the previous record on failure and rethrows the error. The price watch is responsible for telling the player what happened.

The existing `role="status"` receives no failure message. A player cannot distinguish a rejected clear from an ignored tap.

**Fix**

- Keep Clear target available during a store outage and disabled while genuinely offline.
- Give the result of an explicit target mutation priority over the passive outage reassurance.
- On success, announce **“Target cleared.”**
- On failure, announce **“Couldn’t clear target. Try again.”** Keep the saved amount and the Clear target action available.
- Avoid replaying that feedback as a new message when prices return.
- Keep the existing 44 px interaction target and allow an error to wrap.

The failure message can occupy the existing verdict line. No additional panel or height reserve is necessary.

Extend the signed-in fixture in [m28-cells.spec.ts](../../e2e/m28-cells.spec.ts#L203) with unavailable prices, a $25 target and a rejected `upsertBacklogItem`. Assert the error immediately, then retry successfully while prices are still unavailable. Check both the visual status and the live region at 390 and 1440 px.

This is the one change in the diff that I would explicitly reverse in part.

### 2. Preserve readable Updates through actual upstream news failures

**Remaining portion of astra 1 and Opus 1.**

[Desktop Updates](../report/shots/desktop-dark-updates.png) · [Terminal outage](../report/shots/desktop-dark-state-outage-updates.png) · [Query selection](../../src/app/updates/page.tsx#L113) · [New refresh tests](../../e2e/m28b-updates.spec.ts#L297)

The new implementation correctly handles a rejected TanStack Query refresh. I reproduced that improvement independently.

There is a second failure path in Gemuzu's API that the new fixtures do not exercise.

[Steam discovery](../../../../packages/api/src/steam-discovery.ts#L42) deliberately converts provider failures into ordinary responses. A Steam 503 produces:

- An individual feed with `available: false`, empty patch notes and empty events.
- A collection feed with the affected IDs in `unavailable`.

The [public procedures](../../../../packages/api/src/router/backlog.ts#L83) return these results successfully. TanStack Query accepts the new response, replaces the previous data and reports `isRefetchError === false`.

The new tests instead throw `TRPCError` to simulate the refresh failure. That exercises the transport failure successfully, but leaves the normal provider-outage behavior uncovered.

I checked both paths using the installed TanStack Query observer, the current Steam discovery functions with a simulated upstream 503, and isolated renders of the current Updates page and feed components.

The starting collection contained Cyberpunk 2077, Hades, one readable patch and one missing feed.

| Refresh result | Query status | Visible articles | Timeline blips | Refresh notice |
|---|---|---:|---:|---|
| Initial partial collection | Success | 1 | 1 | No |
| Collection tRPC error | Error | **1** | **1** | Yes |
| Collection upstream unavailable | Success | **0** | **0** | No |
| Individual tRPC error | Error | **1** | **1** | Yes |
| Individual upstream unavailable | Success | **0** | **0** | No |
| Successful recovery | Success | 1 | 1 | No |

The terminal outage panel is now good. Its remaining problem is that it can replace a perfectly readable feed during the provider failure the player is most likely to encounter.

**Fix**

Preserve the last usable response and its successful read time for the same query identity.

| Incoming result | Desired behavior |
|---|---|
| First load, all feeds unavailable | Current No signal masthead and outage panel |
| Previously readable game, `available: false` | Retain its posts, timeline, tab and community selection |
| Previously readable collection, all followed IDs unavailable | Retain the prior collection and its timeline |
| Successful response with genuinely zero posts | Show the ordinary empty feed |
| Successful recovery | Replace retained content and remove the refresh notice |

Reuse the existing **“Couldn't refresh · showing posts from 3:05 PM · Try again”** treatment. The timestamp should come from the last usable response.

For a partial response, continue to identify the games whose coverage is missing. If previously readable entries are retained for those games, qualify their freshness.

Keep the retained response scoped to the selected game or followed-game query. Switching games must never show another game's retained articles.

Extend [m28b-updates.spec.ts](../../e2e/m28b-updates.spec.ts#L39) with the successful unavailable payloads already represented in [m28-updates.spec.ts](../../e2e/m28-updates.spec.ts#L101). Exercise readable → unavailable → recovered for both routes, including a previously unavailable ID in the collection fixture.

Also suppress the retained-feed retry while offline. The terminal panel already handles this correctly, but the partial-coverage and failed-refresh buttons currently remain available with cached posts.

## KEEP

### The restored Updates outage

[Desktop](../report/shots/desktop-dark-state-outage-updates.png) · [Phone](../report/shots/phone-dark-state-outage-updates.png)

This is substantially better.

The amber rule, foreground lead, explanation and single recovery action put the next step directly in the reading column. The empty ruler still looks like part of Gemuzu's instrument panel, and it avoids claiming that zero updates occurred.

The measured stability improvement is decisive.

| Updates outage | M2.8b CLS | M2.8c CLS |
|---|---:|---:|
| Desktop | 0.049 | **0.000** |
| Phone | 0.030 | **0.000** |

Keep the **169 px fine-pointer / 209 px coarse-pointer** reserve. The phone outage uses more vertical space than my previous compact treatment, but the evidence justifies it.

### The shared Updates clock and unread rule

[Desktop light](../report/shots/desktop-light-updates.png) · [Split](../report/shots/split-dark-updates.png) · [Tests](../../e2e/m28b-updates.spec.ts#L408)

The boundary test now starts one second inside 30 days, advances two seconds and switches tabs. That is exactly the regression coverage the previous implementation needed.

The Hades fixtures also cover the complete user journey. The sequel cross-post creates no notification, while the genuine patch produces a dot that stays cleared after navigation.

Keep the 70 ms hover intent, the resting ring, keyboard focus proxy and SVG pager. [Tablet Updates](../report/shots/tablet-dark-updates.png) is particularly convincing. The title gets the available width, and the controls sit naturally beside the action.

### The finished radar intro

[Desktop compared Deals](../report/shots/desktop-dark-state-deals-compared.png) · [Laptop](../report/shots/laptop-dark-state-deals-compared.png) · [Animation tests](../../e2e/m28b-radar.spec.ts#L96)

The radar remains the strongest distinctive element in the application.

The animation completion change addresses the actual timing problem. A leader at 0.935 of a turn begins zooming at approximately **1,803 ms** and finishes around **2,123 ms**. The previous 1,800 ms cutoff would have removed its animation before it began.

Keep the animation promise, per-intro cleanup, offscreen pause, reserved dollar leader and menu-first Escape handling.

The 840 px test covering the Track menu and radar lock together is especially useful.

### The opacity-only price watch

[Desktop](../report/shots/desktop-dark-wishlist-price-watch.png) · [Phone light](../report/shots/phone-light-wishlist-price-watch.png) · [Cell tests](../../e2e/m28b-cells.spec.ts#L211)

I verified the shipped CSS retains the **160 ms opacity transition**, **80 ms dragging transition** and the explicit idle pause for the savings glint. The verdict no longer transitions its colour.

The new size fallback also resolves the extreme-input issue. I checked the actual cell children with the previous review's $39.99 offer and $59.99 Steam baseline.

| Target | M2.8b cells | M2.8c cells |
|---|---:|---:|
| $25 | 32 | **32** |
| $38,500 | 41 | **21** |
| $200,000 | 208 | **21** |
| $1,000,000 | 1,040 | **21** |
| $99,999,999.99 | — | **21** |

The boundary immediately before the denomination change renders 40 cells. The next cent renders 21. The bound is credible across the permitted range.

Keep the Free target copy, the two-line seller/verdict arrangement and the 404 px phone masthead budget.

### The intermediate-width compositions

[840 px compared Deals](../report/shots/split-dark-state-deals-compared.png) · [840 px saved Deals](../report/shots/split-dark-state-deals-saved.png) · [840 px Wishlist](../report/shots/split-dark-wishlist-price-watch.png)

The centering is correct. The 560 px Deals instrument begins at x≈140 and the 520 px Wishlist watch at x≈160. Both now sit on the centerline of the 840 px window.

The saved catalog's capsules finish approximately **28 px above search**, down from roughly 130 px last round. The 16:9 artwork earns its place, and the dates remain visible.

The [768 px wishlist strip](../report/shots/tablet-dark-state-deals-compared.png) finally gives the complete target gap and historical qualification enough room.

### The overall identity

[Home](../report/shots/desktop-dark-dashboard.png) · [Library](../report/shots/split-dark-library.png) · [Phone Deals](../report/shots/phone-dark-state-deals-compared.png)

Preserve the completed-first backlog bar, Library's filter-aware artwork, cartridge mark, olive ink and paper, restrained lime, Barlow typography, IBM Plex Mono prices and ambient drift.

I continue to support keeping the radar off phones. The featured offer already begins at approximately y=849 in the 390 × 844 layout.

## Nits

1. **Tighten Library at 1024 px.** [Laptop Library](../report/shots/laptop-dark-library.png) still puts the amount on its own line and Remove on an isolated row. The [840 px cards](../report/shots/split-dark-library.png) have a more composed action row. Try reducing Launch's horizontal padding by 8–12 px at 1024–1199 px.

2. **Let the phone savings key describe the amount directly.** [Light Wishlist](../report/shots/phone-light-wishlist-price-watch.png) uses an olive swatch while the copy says “Lime”. The visible swatch followed by **“$20.00 less than Steam”** would work across both themes and retain the explanation.

3. **Qualify older retained news timestamps.** Once the last successful refresh is on a previous calendar day, use “Yesterday at 3:05 PM” or “Dec 12 at 3:05 PM”. A time alone can overstate freshness after an overnight outage.

4. **Exercise a real touch drag.** The Wishlist test still uses `page.mouse` for dragging on a touch-enabled viewport. Add one touch-pointer drag and one vertical scroll originating over the cells to verify gesture handling.

5. **Maintain CLS headroom.** Laptop game detail remains at **0.095**, and empty desktop Library at **0.091**. Both pass. I would retain **≤0.05** as a future performance target.

## Comparison

| Build | Weighted score | Gate failures | Final score |
|---|---:|---:|---:|
| M2.7 | 9.510 | 0 | 9.5 |
| M2.8 original | 9.280 | 4 | 9.0 |
| M2.8 re-check | 9.440 | 0 | 9.4 |
| **M2.8 second re-check** | **9.475** | **1** | **9.0** |

The underlying product has improved again. The remaining issues are narrow, reproducible and addressable within the existing components.

**My recommendation is to preserve the redesign, restore Wishlist mutation feedback, cover successful-but-unavailable Updates responses, and re-check those paths before closing M2.8.**

*Review scope — I reviewed the checked-out revision, the specified diff, production replay, supplied and additional captures, compiled CSS and new e2e specifications. I ran isolated component and query checks, including the Steam provider's failure response and a comparison of Wishlist clearing behavior against `b599ab9`. I relied on the supplied 258-test result and browser audit for full-browser verification. I did not independently rerun the full suite or measure animation frame times. I used Impeccable's visual-review guidance as a supplementary reference. Its optional detector was unavailable in the read-only environment. The council rubric governs the score.*