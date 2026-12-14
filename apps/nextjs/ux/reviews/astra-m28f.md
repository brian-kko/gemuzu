# Gemuzu UI council — M2.8 fifth re-check · astra

**SCORE: 9.6/10** · `feat/m28-fixes` at `831758f` · **9.585 weighted, uncapped**

Categories: 1 9.6 · 2 9.7 · 3 9.5 · 4 9.6 · 5 9.6 · 6 9.6 · 7 9.5 · 8 9.5

**Gates: honesty P · a11y P · layout P · stability P · states P · touch P**

**Milestone verdict — PASS. Above the 9.5 floor. No blocking fixes.**

The Wishlist correction resolves my previous blocker. Both editing surfaces now retire superseded confirmations and failures, including when a target returns to an earlier amount. The per-game completion counter is the right implementation.

Updates also improves substantially. I found one narrow regression involving newly followed games and failed collection requests, plus a few remaining feedback edge cases. The existing recovery action and readable content survive. These are follow-up improvements.

I would ship this revision.

## Categories

| # | Category | Weight | M2.8e | M2.8f | Weighted |
|---|---|---:|---:|---:|---:|
| 1 | Value clarity & audience fit | 15% | 9.6 | **9.6** | 1.440 |
| 2 | Visual craft & identity | 20% | 9.7 | **9.7** | 1.940 |
| 3 | Information hierarchy & scannability | 15% | 9.5 | **9.5** | 1.425 |
| 4 | Interaction & motion | 10% | 9.5 | **9.6** | 0.960 |
| 5 | Responsive & mobile | 10% | 9.6 | **9.6** | 0.960 |
| 6 | Accessibility | 10% | 9.6 | **9.6** | 0.960 |
| 7 | Trust & data honesty | 10% | 9.4 | **9.5** | 0.950 |
| 8 | States & resilience | 10% | 9.4 | **9.5** | 0.950 |
| | **Total** | **100%** | **9.555** | | **9.585** |

The improvement in interaction reflects consistent feedback across the two Wishlist editors. Trust improves through clearer saved-target outcomes and dated retained news. States improves through the shared completion counter and the more informative Updates retry behavior.

The visual categories hold their previous scores. The revision preserves the strongest aspects of the M2.8 redesign.

## Hard gates

| Gate | Verdict | Evidence |
|---|---|---|
| Pricing honesty | **PASS** | No pricing calculations, purchase recording or freshness rules changed. The $39.99 GOG offer against $59.99 Steam correctly reports $20.00 saved and a $14.99 gap above a $25 target. Saved offers remain explicitly dated. Free offers retain their correct wording. [Wishlist](../report/shots/desktop-dark-wishlist-price-watch.png) · [Saved Deals](../report/shots/split-dark-state-deals-saved.png) |
| Accessibility | **PASS** | Zero axe findings across 124 captures. All 25 audited keyboard stops have visible indicators. Guarded, focusable retry buttons remain in place, and the same-minute retry test now verifies changing status text. There is a narrow count-description regression below. [Audit](../report/report.md#L120) |
| Layout integrity | **PASS** | Zero recorded overflow, clipped text, broken images or price-watch label collisions. The 768, 840 and 1024 px compositions remain usable. [Tablet Deals](../report/shots/tablet-dark-state-deals-compared.png) · [Split Wishlist](../report/shots/split-dark-wishlist-price-watch.png) · [Laptop Updates](../report/shots/laptop-dark-updates.png) |
| Stability | **PASS** | Peak CLS **0.095** on laptop game detail. Both terminal Updates outage captures record **0.000**. The replay served 29 responses with zero misses and zero live requests. Recorded console and network failures remain confined to simulated outages and offline states. [Audit](../report/report.md#L3) |
| States | **PASS** | The contradictory Wishlist confirmations and resurrected mutation errors are resolved. Loading, empty, offline and terminal provider failures retain their recovery paths. Readable Updates survive partial failures and navigation. The remaining qualifications below preserve usable content and a retry. [Wishlist outage](../report/shots/phone-dark-state-outage-wishlist.png) · [Updates outage](../report/shots/desktop-dark-state-outage-updates.png) |
| Touch | **PASS** | Zero undersized targets across all 40 phone captures. The price-watch editing surface, Save, Cancel and Clear controls retain their 44 px geometry. The timeline pager remains a practical alternative to targeting individual day markers. [Phone Wishlist](../report/shots/phone-dark-wishlist-price-watch.png) · [Phone Updates](../report/shots/phone-dark-updates.png) |

The production audit passes **all 15 automated gates** and **96 interaction checks**.

### Independent verification

| Verification | Result |
|---|---:|
| All M2.8 Playwright regression specifications, GPU disabled | **55/55 passed** |
| Production audit, supplied report | **15/15 gates passed** |
| Complete parallel e2e suite, supplied result | **273/273 passed** |

I also compared isolated Wishlist component behavior against `2022e13` and exercised the Updates collection logic with the installed TanStack Query observer and isolated React renders.

One correction to the review brief is important. The new Wishlist browser test exits at 390 px before sequences C and D. Those two sequences currently receive desktop browser coverage. I independently checked their underlying phone interaction logic using the component handlers and simulated persistence.

## Status of previous blocking fixes

### astra M2.8e — Retire superseded Wishlist feedback in both directions

**RESOLVED.**

[Shared completion counter](../../src/components/target-edits.ts) · [Price-watch feedback](../../src/components/target-cells.tsx#L257) · [Card feedback](../../src/app/wishlist/page.tsx#L142) · [Regression tests](../../e2e/m28c-cells.spec.ts#L271)

The implementation gives each completed target mutation a sequence number scoped to its Steam app ID.

Both editors subscribe to that sequence. The card confirmation, price-watch confirmation and failed numeric draft all check whether their result belongs to the latest completed edit.

The important details are correct.

- Successful and failed saves advance the sequence.
- Returning to a previous amount cannot revive an earlier error.
- Updating another game leaves the current game's result alone.
- Price refreshes leave the mutation sequence untouched.
- Independent unsaved drafts remain editable.

#### The six requested outcomes

| Sequence | Status | Evidence |
|---|---|---|
| Card clears → price watch saves | **Resolved** | The watch confirms the save and the card's previous “Target cleared.” message disappears. Browser test passes at both widths. |
| Card saves → price watch clears | **Resolved** | The watch confirms the clear and the card's previous “Target saved.” message disappears. Browser test passes at both widths. |
| Failed clear at $25 → card saves $15 → card saves $25 | **Resolved** | No obsolete clear failure returns. Desktop browser test and isolated component comparison pass. |
| Failed watch save → card saves the same amount | **Resolved** | The obsolete failure disappears along with Save and Cancel. Desktop browser test and isolated pointer-handler check pass. |
| Failed save with an independently different draft | **Resolved** | A $15 watch draft remains available for Save or Cancel after the card saves $18. The superseded failure disappears. |
| Ordinary price re-check | **Resolved** | The mutation counter stays unchanged. Existing outage feedback and live-price recovery assertions pass at both widths. |

#### Comparison against the previous revision

I repeated the two failed-save sequences with the actual `TargetCells` implementation from each revision, using simulated shared persistence.

| Action | `2022e13` | `831758f` |
|---|---|---|
| Reject clear at $25 | Correct rollback error | Correct rollback error |
| Card saves $15 | Ordinary $15 verdict | Ordinary $15 verdict |
| Card saves $25 again | **Old clear error returns** | Ordinary $25 verdict |
| Reject a $15 watch draft | Correct error with recovery controls | Correct error with recovery controls |
| Card successfully saves $15 | **Old save error remains** | Clean $15 verdict, Save and Cancel gone |

The new implementation closes the issue at its source. Matching the saved dollar amount was insufficient because the same value could describe multiple different operations.

The card's blank-field confirmation should remain **“Target cleared.”**

### Opus M2.8e

**No previous blocking fixes at `9078c77`. Remains clear.**

The five priority nits received substantive implementation changes.

| # | Finding | Status |
|---|---|---|
| 1 | Newly followed game reported unavailable during its first load | **Resolved for the loading notice.** An unanswered request no longer produces the premature failure line. The new distinction needs one additional error branch, described below. |
| 2 | Same-minute retries can produce identical announcements | **Resolved for consecutive observed fetches.** The new test verifies “(2 tries)” and “(3 tries)” against a fixed clock. A remount edge case remains. |
| 3 | Checking buttons still look pressable | **Resolved.** The new disabled-state treatment applies 60% opacity and suppresses pointer interaction while retaining the guarded keyboard behavior. |
| 4 | Unnamed stale games and claims about nonexistent posts | **Mostly resolved.** Two affected games can be named and an empty retained collection result no longer automatically claims to show posts. Individual feeds and filtered results still have an edge case. |
| 5 | Time-only retained-news timestamps across days | **Resolved for previous-day reads.** The formatter includes the month and day when the local calendar date differs. |

### Earlier milestone blockers

| Earlier finding | Status |
|---|---|
| Phone Wishlist editing, seller visibility and Free wording | **Resolved** |
| Updates timeline keyboard focus, hover boundary and touch navigation | **Resolved** |
| Shared rolling cutoff, timeline counts and feed date grouping | **Resolved** |
| Unread indicator and sequel filtering | **Resolved** |
| Readable Updates surviving provider failures | **Resolved** |
| Terminal Updates outage and offline recovery | **Resolved** |
| Wishlist direct outage feedback and optimistic rollback | **Resolved** |
| Wishlist opacity-only transitions and 40-cell bound | **Resolved** |
| Radar dollar-saving leader, late-contact zoom and offscreen pause | **Resolved** |
| Home completion bar and intermediate-width Deals fallback | **Resolved** |

The newly identified Updates qualification issue is narrower than the original terminal outage defect. The user's existing articles remain readable and the refresh action remains available.

## BLOCKING FIXES

**None.**

The previous states-gate failure is closed. I found no new issue that warrants a hard-gate cap or withholding the milestone.

## KEEP

### 1. Shared Wishlist mutation feedback

[Target edits](../../src/components/target-edits.ts) · [Price watch](../../src/components/target-cells.tsx#L396) · [Wishlist card](../../src/app/wishlist/page.tsx#L427)

Keep the per-game completion sequence and the `useSyncExternalStore` subscription.

The separation between a target edit and a store-price refresh is particularly valuable. A player can retry a price check without losing the outcome of a recently attempted target change.

The rollback wording remains excellent.

> Couldn’t clear target. Your $25.00 target is still saved.

It identifies the failed operation, confirms what survived and leaves the appropriate action available.

Keep the **404 px phone masthead budget**, polite status region and recovery `MutationObserver` test.

### 2. Per-game Updates retention

[Collection retention](../../src/app/updates/page.tsx#L58) · [Partial-response test](../../e2e/m28c-updates.spec.ts#L182) · [Navigation test](../../e2e/m28c-updates.spec.ts#L445)

The collection and individual-game feeds retain separate readable results, which suits their different filtering rules.

The following paths passed independently.

| Scenario | Result |
|---|---|
| Previously readable collection → all followed games unavailable | **Pass** |
| Previously readable Cyberpunk → fresh Hades and unavailable Cyberpunk | **Pass** |
| Retained article and timeline entry remain accessible | **Pass** |
| Both games recover and the refresh notice disappears | **Pass** |
| Individual game loses coverage with community posts selected | **Pass** |
| Leave Updates and return during an outage | **Pass** |
| First-load outage recovers to genuinely empty news | **Pass** |
| Retained and partial feeds go offline | **Pass** |
| Repeated failed retries within the same minute | **Pass** |

Keep the named stale games, original successful read time, attempt time and one retry per page.

### 3. Stable terminal outage composition

[Desktop](../report/shots/desktop-dark-state-outage-updates.png) · [Phone](../report/shots/phone-dark-state-outage-updates.png)

The quiet **NO SIGNAL / Waiting for Steam** masthead works well alongside the actionable amber panel.

| Updates outage | M2.8b CLS | M2.8e CLS | M2.8f CLS |
|---|---:|---:|---:|
| Desktop | 0.049 | 0.000 | **0.000** |
| Phone | 0.030 | 0.000 | **0.000** |

Keep the reserved timeline geometry, in-place Checking state and retained recovery panel.

### 4. A distinct purpose for each masthead

| Page | What earns its space |
|---|---|
| [Home](../report/shots/desktop-dark-dashboard.png) | The player's progress, spending and next game |
| [Deals](../report/shots/desktop-dark-state-deals-compared.png) | Which offers beat Steam and by how much |
| [Library](../report/shots/split-dark-library.png) | The player's collection and current play state |
| [Wishlist](../report/shots/desktop-dark-wishlist-price-watch.png) | The distance between the current offer and the player's target |
| [Updates](../report/shots/desktop-dark-updates.png) | Recent activity across the games the player follows |

The radar, segmented target cells, timeline, health bar and cover deck give Gemuzu a recognizable visual vocabulary. Each one communicates something specific to its page.

Keep Barlow Condensed, IBM Plex Mono, the olive ink and paper palette, restrained lime, subtle background texture and inexpensive motion.

The product has enough visual identity. I would avoid introducing another decorative feature during this stabilization pass.

### 5. Intermediate-width layouts

[Tablet Deals](../report/shots/tablet-dark-state-deals-compared.png) · [Split Wishlist](../report/shots/split-dark-wishlist-price-watch.png) · [Split Library](../report/shots/split-dark-library.png) · [Laptop light Wishlist](../report/shots/laptop-light-wishlist-price-watch.png) · [Laptop Updates](../report/shots/laptop-dark-updates.png)

The centered visualizations at narrower widths remain a good decision.

The 840 px Library has a particularly convincing balance of artwork, filters and usable card width. The 1024 px Updates layout gives the game picker its own row and preserves readable article summaries.

Keep the radar off phones and retain the compact, touch-oriented timeline pager.

## Nits

### 1. A newly followed game can disappear from the failure notice after a rejected request

**New regression. Highest-priority follow-up.**

[Collection merge](../../src/app/updates/page.tsx#L103) · [Stale games](../../src/app/updates/page.tsx#L237) · [Game counts](../../src/app/updates/page.tsx#L464) · [Missing-game notice](../../src/app/_components/backlog-feed.tsx#L533)

The change successfully removes the false failure notice during loading. It also removes the missing-game qualification when the new collection request rejects without returning any data.

I reproduced this with a real TanStack Query observer and isolated React renders of both revisions.

1. Load a readable Cyberpunk collection.
2. Add Hades, giving the collection query a new key.
3. Keep the existing Cyberpunk article available.
4. Reject the new collection request with a simulated service failure.

| State | `2022e13` | `831758f` |
|---|---|---|
| Hades request pending | Premature Hades failure notice | Correctly suppresses the failure notice |
| Pending Hades count description | Loading patch notes count | **0 patch notes in the last 30 days** |
| Request rejected | Hades failure notice plus retained Cyberpunk notice | **Only the Cyberpunk notice** |
| Failed Hades count description | Patch notes count unavailable | **0 patch notes in the last 30 days** |
| Cyberpunk article and retry | Available | Available |

The visible desktop count pill hides both zero and unavailable counts. The incorrect zero is present in its accessible description.

The cause is that `unavailable` becomes an empty array whenever `data` is undefined. That covers both pending and rejected requests.

**Suggested correction**

Distinguish these three conditions.

| Query state | Treatment for a game with no retained result |
|---|---|
| Pending | No failure notice. Count remains loading. |
| Rejected | Include the game in the missing-game notice. Count remains unavailable. |
| Successful response | Follow the provider's explicit availability result. |

Add an e2e test that holds and then rejects the first request for the expanded collection.

I am treating this as a nit because it requires a changed collection, existing retained content and a transport-level failure. The recovery action and previously readable articles both survive. Ordinary provider-unavailable responses remain correctly classified.

### 2. Retire an obsolete numeric draft after another editor commits that exact value

**Pre-existing edge case. The previous blocking error itself is fixed.**

[Draft selection](../../src/components/target-cells.tsx#L125) · [Dirty calculation](../../src/components/target-cells.tsx#L144) · [Draft removal](../../src/components/target-cells.tsx#L367)

The new sequence correctly retires a draft's error. The underlying numeric draft remains in memory.

I observed the following in isolated component checks.

| Action | Saved target | Watch display | Save / Cancel |
|---|---:|---:|---|
| Failed watch save of $15 | $25 | $15 with error | Present |
| Card saves $15 | $15 | $15 without error | Gone |
| Card subsequently saves $25 | $25 | **$15 unsaved draft** | Present again |

The same revival occurs if the card clears the target after successfully saving $15.

The value is explicitly marked **Unsaved**, so there is no false confirmation or persistence failure. It is still surprising to see a previously satisfied draft return.

When a completed successful card mutation satisfies the watch's pending amount, forget that draft. Preserve independently different drafts and avoid retiring drafts merely because an optimistic cache value temporarily matches.

### 3. Finish the retained-news wording adjustment for individual feeds and filtered posts

[Refresh construction](../../src/app/updates/page.tsx#L259) · [News tabs](../../src/app/_components/backlog-feed.tsx#L300)

The collection's empty-array case is improved.

The remaining condition is:

```tsx
current !== undefined ||
staleGames.some(
  (id) => (keptCollection.get(id)?.data.length ?? 0) > 0,
)
```

A selected individual game always satisfies the first branch. I evaluated a successful individual response with zero patch notes and zero events followed by an unavailable response. The refresh object still returned `showing: true`.

The collection branch also checks the raw retained array before sequel filtering, community filtering or tab selection.

That can leave the notice claiming to show posts above an empty feed.

Use the displayable retained items to decide whether to include “showing posts from.” When there are none, keep the failure qualification and previous successful check time if useful.

For example:

> Couldn't refresh Hades at 12:01 PM · last checked yesterday at 3:05 PM

This is a wording improvement. The failure itself is communicated and the player can retry.

### 4. Preserve retry-count behavior after remounting a cached outage

[Attempt counter](../../src/app/updates/page.tsx#L250) · [Fixed-clock regression test](../../e2e/m28c-updates.spec.ts#L478)

The new browser test correctly verifies consecutive failures observed by a mounted page.

There is a smaller remaining case when the player returns to an already cached unavailable response.

The component initializes its local counter to zero. A cached failed result displays one attempt through `Math.max(triesNow, 1)`. The first newly completed failed retry advances the underlying count from zero to one, which can leave the displayed count unchanged.

I evaluated the counter across those states.

| State | Displayed attempt number |
|---|---:|
| Remount with retained content and an existing failed result | 1 |
| First failed retry | 1 |
| Second failed retry | 2 |

Within a fixed minute, the first retry can therefore leave the notice text unchanged.

Initialize the counter from the existing failed state or track completed attempts against the active query identity. Extend the navigation test with a failed retry immediately after returning.

The ordinary retry path is materially improved and passes its new regression test.

### 5. Complete the promised phone test coverage

[Wishlist regression test](../../e2e/m28c-cells.spec.ts#L332)

The current test contains:

```ts
if (width === 390) return;
```

That skips both the failed-clear return-to-$25 sequence and the failed-watch-save followed by an equal card save.

The test also explicitly asserts the disappearance of Save, while Cancel shares the same rendering condition.

Remove the early return. For the failed phone draft, read the resulting slider amount after tapping and save that exact amount through the card. Alternatively, derive the tap position from the slider's maximum and the actual cell row's bounding box.

Assert both Save and Cancel are absent after the matching card save.

I found no corresponding failure in the isolated pointer-handler checks. This is a test-coverage correction.

### 6. Expand production audit coverage of the changed states

The production audit remains at 124 captures. The new behavior is largely exercised through functional tests.

Add captures for:

- Retained and fresh articles together at 390 and 1440 px.
- Two named stale games alongside a missing game.
- A focused retry during Checking.
- A failed Wishlist clear and subsequent successful card save.
- Phone offline Updates and split-width outage Updates.

These would make the next visual review more informative, particularly for naturally wrapping game titles and longer dated notices.

### 7. Existing visual and performance polish

- **Laptop Library.** [1024 px](../report/shots/laptop-dark-library.png) still wraps the paid amount and isolates Remove on another row. Try reducing Launch's horizontal padding by 8–12 px at 1024–1199 px. The [840 px layout](../report/shots/split-dark-library.png) has cleaner action alignment.
- **Saved Deals.** [840 px](../report/shots/split-dark-state-deals-saved.png) repeats the saved date several times before the ledger. The dated fallback is honest. One fewer redundant date would improve scanning.
- **Layout-shift headroom.** Laptop game detail remains at 0.095 and empty desktop Library at 0.091. Both pass. Retain **≤0.05** as a future optimization target.

## Comparison

| Build | Weighted score | Gate failures | Final score |
|---|---:|---:|---:|
| M2.7 | 9.510 | 0 | 9.5 |
| M2.8 original | 9.280 | 4 | 9.0 |
| M2.8 first re-check | 9.440 | 0 | 9.4 |
| M2.8 second re-check | 9.475 | 1 | 9.0 |
| M2.8 third re-check | 9.535 | 1 | 9.0 |
| M2.8 fourth re-check | 9.555 | 1 | 9.0 |
| **M2.8 fifth re-check** | **9.585** | **0** | **9.6** |

## Bottom line

**M2.8 passes my review at 9.6/10.**

The Wishlist editors now agree about completed target changes. The previous states-gate failure is resolved, the visual identity remains distinctive, and the application retains its useful recovery behavior across provider outages.

I would close the milestone at `831758f` and carry the remaining nits into ordinary follow-up work. The newly followed game's missing failure qualification is the first one I would address.

*Review scope — I verified HEAD and branch, reviewed the specified diff, previous council reviews, production audit and additional captures across the owner-priority widths. I independently ran all 55 M2.8 Playwright tests. The additional ad hoc Chromium execution request failed approval, so the supplementary phone sequences and Updates edge cases were evaluated through isolated component handlers, React renders and query-observer checks. I relied on the supplied 273-test result for the complete suite. I did not independently verify screen-reader speech or animation frame times.*