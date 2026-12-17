# Gemuzu UI council — M2.8 re-check · astra

**SCORE: 9.4/10** · `feat/m28-fixes` at `998aefe` · **9.44 weighted, no hard-gate cap**

**Milestone verdict — below the 9.5 floor.**

The fixes substantially improve the redesign. Four of my six previous blockers are resolved, and the other two are partly resolved. All six rubric gates now pass.

The remaining concerns are concentrated in Updates, where the query consolidation introduced two regressions, and in Wishlist's motion implementation. I would keep the visual direction intact and make one more focused correction pass.

## Categories

| # | Category | Weight | M2.8 | M2.8b | Weighted |
|---|---|---:|---:|---:|---:|
| 1 | Value clarity & audience fit | 15% | 9.6 | **9.6** | 1.440 |
| 2 | Visual craft & identity | 20% | 9.7 | **9.7** | 1.940 |
| 3 | Information hierarchy & scannability | 15% | 9.2 | **9.4** | 1.410 |
| 4 | Interaction & motion | 10% | 8.7 | **9.1** | 0.910 |
| 5 | Responsive & mobile | 10% | 9.0 | **9.5** | 0.950 |
| 6 | Accessibility | 10% | 9.0 | **9.6** | 0.960 |
| 7 | Trust & data honesty | 10% | 9.4 | **9.4** | 0.940 |
| 8 | States & resilience | 10% | 9.1 | **8.9** | 0.890 |
| | **Total** | **100%** | **9.280** | | **9.440** |

## Hard gates

**Gates: honesty P · a11y P · layout P · stability P · states P · touch P**

| Gate | Verdict | Evidence |
|---|---|---|
| Pricing honesty | **PASS** | Verified comparisons still use cents, expired offers lose their savings claims, and the Wishlist history source retains its independent freshness check. Saved offers carry dates and check-price actions. [Saved Deals](../report/shots/split-dark-state-deals-saved.png) · [History freshness](../../src/components/price-chart.tsx#L173) |
| Accessibility | **PASS** | Zero axe violations across 124 captures. All 25 audited dashboard keyboard stops have visible indicators. The timeline now preserves its focused post's 2 px outline and 2 px offset after Escape. [Audit](../report/report.md#L120) · [Focused post](../../src/app/styles/updates-timeline.css#L140) |
| Layout integrity | **PASS** | Zero recorded horizontal overflow, clipping, broken images or price-watch label collisions. The additional dark and light 390 px tests measure the actual long-seller and feedback text. [Phone Wishlist](../report/shots/phone-dark-wishlist-price-watch.png) · [Editor tests](../../e2e/m28-cells.spec.ts#L203) |
| Stability | **PASS** | 124 captures, 96 successful interaction checks, 32 replayed upstream responses, zero missing or live requests. Peak CLS remains **0.095** on laptop game detail. No unexpected console or request failures. [Report](../report/report.md#L3) |
| States | **PASS** | Loading, empty, offline and terminal error states offer meaningful next actions. The phone Updates outage has a compact retry and no empty timeline reserve. A failed refresh can still discard readable content, which costs resilience points below. [Phone outage](../report/shots/phone-dark-state-outage-updates.png) · [Offline Wishlist](../report/shots/phone-dark-state-offline-wishlist.png) |
| Touch | **PASS** | Zero undersized targets in the phone audit. The price-watch surface, handle, Save, Cancel and Clear controls now meet 44 px. Updates provides 44 × 44 px navigation and a stable selected-post action. [Cells tests](../../e2e/m28-cells.spec.ts#L270) · [Timeline tests](../../e2e/m28-updates.spec.ts#L208) |

The production audit passes all 15 automated gates. The reported 238-test result is encouraging, with the 13 parallel-only failures remaining a test reliability concern.

## Previous blocking fixes

| # | Previous finding | Status | Re-check |
|---|---|---|---|
| 1 | Finish the phone Wishlist editor | **Resolved** | Correct touch geometry, phone-specific instructions, clear confirmation, retained failed drafts and Free target formatting. |
| 2 | Make the Updates timeline usable with a keyboard and pointer | **Resolved** | Independent keyboard focus styling, figure-wide interaction boundary, touch navigation and reachable readout actions. |
| 3 | Give the Updates header and feed one definition of a recent post | **Partly resolved** | The rolling trace, individual game query, announcement counts and terminal outage are fixed. Feed date grouping still uses a separate clock. The query consolidation also introduced regressions. |
| 4 | Actually pause all perpetual header animation | **Partly resolved** | The perpetual animation defects are resolved. The outstanding issue is the explicit transform/opacity-only constraint for interaction motion. |
| 5 | Preserve the radar's dollar-saving leader | **Resolved** | A 31-offer fixture retains the $40 winner, exactly 30 plotted contacts, correct brackets and an accurate coverage legend. Mouse Escape works without prior focus. |
| 6 | Protect the seller and verdict at phone width | **Resolved** | Separate price and status lines provide 44–48 px of readable space. Green Man Gaming, Epic Games Store, unsaved and failed-save states receive explicit coverage. |

## BLOCKING FIXES

### 1. Preserve readable Updates when a refresh fails

**Regression introduced by the fixes.**

[Desktop outage](../report/shots/desktop-dark-state-outage-updates.png) · [New query selection](../../src/app/updates/page.tsx#L105) · [Previous collection feed behavior](../../src/app/_components/backlog-feed.tsx#L529)

The new implementation requires `!collection.isError` and `!gameFeed.isError` before it will display available data.

That loses an important distinction between an initial failure and a failed refresh. TanStack Query retains the previous successful response when a refresh fails. The new page discards that response.

I reproduced this using an isolated render of both revisions and a real TanStack Query observer. The fixture contains two games, one readable patch and one unavailable feed. Retrying the partial failure returns an error.

| State | Original `7b2a415` | Fixed `998aefe` |
|---|---|---|
| Initial partial response | 1 article and timeline | 1 article and timeline |
| Cached articles after failed retry | 1 | 1 |
| Visible articles after failed retry | **1** | **0** |
| Timeline after failed retry | Present | Removed |
| Retry available | Yes | Yes |

The current desktop outage capture illustrates the consequence. The entire feed column disappears, leaving the error message in the upper-right corner and a game filter beside a large empty reading area.

A player trying to recover one missing game's news should keep access to everything that already loaded.

- Keep previously available posts visible when `isRefetchError` is true.
- Retain the timeline, selected game, tab and community filter.
- Show **“Couldn’t refresh updates. Showing previously loaded posts.”** with **Try again** above the feed.
- Reserve the compact terminal outage for cases with no usable response.
- Apply the same distinction to individual game feeds.

Add a test with two games, one unavailable ID, one existing article and a failed retry. Verify that the article and timeline survive, then verify successful recovery.

### 2. Finish sharing the Updates cutoff with feed date groups

[Desktop Updates](../report/shots/desktop-dark-updates.png) · [Page cutoff](../../src/app/updates/page.tsx#L51) · [Feed grouping](../../src/app/_components/backlog-feed.tsx#L200) · [Tab remount](../../src/app/_components/backlog-feed.tsx#L355)

The rolling 24-hour columns fix my original boundary case. A patch 719 hours old now appears in the trace and contributes to the correct count.

One clock remains independent. `GroupedNews` captures its own `Date.now()` when it mounts. Switching tabs remounts that component, while the page retains its original `countSince`.

I reproduced the mismatch with a patch published exactly **one second inside** the page's 30-day cutoff.

| Feed mounted | Timeline | Patch tab | Feed heading |
|---|---|---|---|
| At page initialization | 1 patch | 1 | Last 30 days |
| Two seconds later | 1 patch | 1 | **Last 6 months** |

The new fixed-clock e2e test passes because its clock never advances between these operations.

Pass the same reference time through `NewsTabs` into `GroupedNews`. For Updates, derive it from `countSince + 30 × 86,400,000 ms`, or supply one shared `asOf` timestamp to all consumers.

Test the boundary at **719 hours, 59 minutes, 59 seconds**, advance time by two seconds and switch tabs twice. The date heading, timeline and badge should still agree. A coordinated refresh can advance all three together.

### 3. Keep unread notifications consistent with the filtered Updates feed

**Regression introduced by the fixes.**

[Navigation unread calculation](../../src/components/navbar.tsx#L108) · [Updates unread calculation](../../src/app/updates/page.tsx#L184) · [Sequel filtering](../../src/app/_components/backlog-feed.tsx#L490)

The navbar determines whether to show its unread dot from the raw collection response. Updates now determines whether to offer **Mark all as read** from the filtered posts.

Gemuzu intentionally excludes sequel cross-posts from the collection feed. Those two calculations can therefore disagree indefinitely.

I checked the existing Hades sequel example with a previous-visit timestamp and one newer post, “Hades II v1.0 Is Now Available!”

| Result | Original | Fixed |
|---|---|---|
| Navbar considers the post unread | Yes | Yes |
| Collection feed displays the sequel post | No | No |
| Mark all as read available on Updates | Yes | **No** |

The player can follow a notification into Updates, find no corresponding article, leave the page and see the dot return.

Use the same `ownPosts` filtering and followed-game titles for the navbar's collection unread calculation. Keep the individual feed's additional community-post behavior separate.

Add two fixtures.

- A newer sequel cross-post alone produces **zero unread indicators**.
- A newer genuine Hades post produces **one unread indicator**, which clears after Mark all as read and stays cleared after navigation.

### 4. Keep the Wishlist's responsiveness within the owner's motion constraint

[Desktop price watch](../report/shots/desktop-dark-wishlist-price-watch.png) · [Cell transitions](../../src/app/styles/target-cells.css#L241) · [Cell sizing](../../src/components/target-cells.tsx#L142)

The offscreen and hidden-tab fixes are good. I verified that the compiled production stylesheet retains the explicit pseudo-element pause selectors for radar flares, the lock pulse and the Wishlist glint.

I also agree with the owner that the price watch benefits from movement. The retained interaction transitions still animate three paint properties.

| Property | Duration |
|---|---:|
| Cell background colour | 160 ms / 80 ms dragging |
| Cell box shadow | 160 ms / 80 ms dragging |
| Verdict colour | 200 ms |

These are a much smaller performance risk than an unpaused perpetual animation. The council's transform/opacity-only constraint still applies. I would preserve the interaction feedback using the existing visual design.

- Crossfade the cell's prepainted fill and outline with **120–160 ms opacity transitions**.
- Use **80 ms** during dragging, or change the cell state immediately while the handle follows the pointer.
- Let the verdict colour change immediately.
- Retain the current handle glide, game arrival, cell charge and savings glint.

There is also a flaw in the stated 40-cell bound. Once the largest listed cell size is exhausted, the fallback is a fixed 100,000 cents. The target editor accepts substantially higher values.

Isolated renders with a $39.99 offer and $59.99 Steam price produced these results.

| Entered target | Rendered cells | Space required by 2 px gaps alone |
|---|---:|---:|
| $25 | 32 | 62 px |
| $38,500 | 41 | 80 px |
| $200,000 | 208 | 414 px |
| $1,000,000 | 1,040 | 2,078 px |

Those are extreme targets, but typing or pasting an accidental value should remain cheap. This sizing issue predates the fixes. It matters here because the transition decision assumes a guaranteed upper bound.

Use a dynamic fallback cell size of at least `Math.ceil(top / 40)` cents, rounded upward to a useful denomination. Assert **≤40 rendered cells** through the permitted input range.

## Deliberate choices

### Cell colour transitions — change the implementation

I accept the desired animation and the short timings. I would retain the visual response through opacity and transform. The owner's software-rendering constraint is specific enough that I cannot sign off on the current implementation solely on the assumption that its paint area is small.

### Phone Wishlist masthead — accept 404 px

[Dark](../report/shots/phone-dark-wishlist-price-watch.png) · [Light](../report/shots/phone-light-wishlist-price-watch.png)

The measured **403 px** is justified.

The two-line arrangement materially improves the phone experience. Today's price leads, the seller remains attached to it, and the verdict has enough room to communicate the next action. The seller and target no longer compete for horizontal space.

The previous 390 px ceiling was an implementation budget. The new evidence supports revising it.

Keep **404 px** as the normal-state ceiling at 390 px viewport width. Continue allowing genuinely long error messages to wrap. Leave the owner's description intact.

### Phone radar — keep it off phones

[Phone compared Deals](../report/shots/phone-dark-state-deals-compared.png)

The featured offer still begins at approximately **y=849** in an 844 px viewport. The wishlist strip, filters and cross-store summary already consume the first screen.

The radar is excellent at [840 px](../report/shots/split-dark-state-deals-compared.png) and [1024 px](../report/shots/laptop-dark-state-deals-compared.png). Its absence on phones remains a sensible responsive decision.

If the owner eventually wants a phone version, retain the compact disclosure idea from my previous review. A single **“Biggest saving · $42.00”** control could reveal the instrument on demand, borrowing the expandable-chart interaction from Strava's activity views.

## KEEP

- **The HUD radar.** This remains Gemuzu's strongest distinctive visual element. The 11 px ring labels, brighter dashed rings, lime legend key and persistent default brackets improve it. The 30-contact cap now preserves the deal that matters most in dollars. [Compared Deals](../report/shots/desktop-dark-state-deals-compared.png)

- **The radar's motion lifecycle.** The 9-second scan and 60-second bezel movement are appropriate ambient exceptions for this design. Keep the explicit pseudo-element pause rules, sweep resynchronization, reduced-motion behavior, hidden-radar ripple guard and keyboard-independent Escape handling. The new animation tests are particularly valuable. [Radar tests](../../e2e/m28-radar.spec.ts#L117)

- **The corrected Home health bar.** Completed leads in lime, Playing occupies the middle, and Unplayed is neutral. The percentage belongs above the track. The uneven 7 completed / 1 playing / 2 unplayed fixture is exactly the right regression coverage. [Laptop Home](../report/shots/laptop-dark-dashboard.png) · [Test](../../e2e/m28-home-deals.spec.ts#L89)

- **The 640–899 px Steam fallback.** The warning and next-check time now form one useful statement. The 16:9 capsules use the reserved space much better, with approximately 31 px between the artwork and search at 840 px. [Split Deals](../report/shots/split-dark-deals.png) · [Tablet Deals](../report/shots/tablet-dark-deals.png)

- **The Wishlist editor.** Keep the 16 px drawn cells inside the 44 px interaction area, explicit Save and Cancel, independent game drafts, clear confirmation, Free marker and combined “Now · Steam” label. The extra 20 px of separation at intermediate widths is well judged. [Split light Wishlist](../report/shots/split-light-wishlist-price-watch.png)

- **The Updates timeline interaction.** The focus proxy now survives Escape, the readout is reachable, and the phone pager provides a reliable alternative to aiming at narrow day columns. Separating announcements from events improves the credibility of the digest. [Phone Updates](../report/shots/phone-dark-updates.png) · [Laptop Updates](../report/shots/laptop-dark-updates.png)

- **The Library deck and overall identity.** The deck feels most at home in Library. Preserve the filter-aware artwork, cartridge mark, olive paper and ink, restrained lime, Barlow display hierarchy, IBM Plex Mono prices and ambient background drift. [Split Library](../report/shots/split-dark-library.png)

## Nits

1. **Give the saved-catalog fallback the same spacing attention as the Steam fallback.** [Split saved Deals](../report/shots/split-dark-state-deals-saved.png) still leaves approximately **130 px** between the artwork and search. The new centering and capsule rules are scoped to `.deals-steam-fallback`. Apply a similar treatment to saved offers while preserving their dated labels.

2. **Finish the 768 px wishlist strip.** [Tablet compared Deals](../report/shots/tablet-dark-state-deals-compared.png) retains the important “$6.99 over target” but truncates “lowest ever” to “lowest…”. Allow that secondary phrase to wrap onto a second line.

3. **Tighten Library at 1024 px.** [Laptop Library](../report/shots/laptop-dark-library.png) still wraps the purchase amount and leaves Remove on an isolated row. The [840 px version](../report/shots/split-dark-library.png) has a better action rhythm. Reduce Launch's horizontal padding at 1024–1199 px and consider grouping the secondary actions more compactly.

4. **Reduce repeated offline reassurance.** [Phone offline Wishlist](../report/shots/phone-dark-state-offline-wishlist.png) communicates saved targets in the eyebrow, price watch, summary and individual cards. Keep the target-specific information in the watch and cards. The page summary could focus solely on reconnection.

5. **Maintain CLS headroom.** Laptop game detail remains at **0.095**, and empty desktop Library at **0.091**. Both pass. A future performance pass should target **≤0.05**.

6. **Exercise actual touch dragging in the new Wishlist test.** The fixture enables touch emulation, but the drag itself uses `page.mouse`. The subsequent confirmation controls use genuine taps. Add one touch-pointer drag and one vertical scroll originating over the cells to verify gesture arbitration.

## Comparison with the previous milestone

| Build | Weighted score | Gate failures | Final score |
|---|---:|---:|---:|
| M2.7 | 9.51 | 0 | 9.5 |
| M2.8 original | 9.28 | 4 | 9.0 |
| **M2.8 re-check** | **9.44** | **0** | **9.4** |

The fixes recover **0.16 weighted points** and remove the hard-gate cap. The mobile experience and keyboard accessibility are back at the level I expect from Gemuzu.

The redesign's visual ambition is already above the milestone floor. The remaining work concerns reliable behavior when data changes, especially when a player retries an incomplete news feed.

**I would hold M2.8 for the four corrections above, preserve the redesign, and recheck without reopening the phone masthead budget or radar direction.**

*Review scope — I verified the checked-out revision, reviewed the production replay, captures, source diff, compiled CSS and new e2e specifications. I also ran isolated component renders, clock-boundary checks and a TanStack Query refresh comparison against both revisions. I relied on the supplied browser audit and reported e2e results for browser behavior. I did not independently rerun the full suite or measure live animation frame times. The optional Impeccable detector was unavailable in the read-only environment. The council rubric governs the score.*