# Gemuzu UI council — M2.8 third re-check · astra

**SCORE: 9.0/10** · `feat/m28-fixes` at `f75d2ea` · **9.535 weighted, capped by the states gate**

Categories: 1 9.6 · 2 9.7 · 3 9.5 · 4 9.5 · 5 9.6 · 6 9.5 · 7 9.4 · 8 9.3

**Milestone verdict — below the 9.5 floor.**

Both previous blocking fixes are resolved in their specified scenarios. The Updates implementation is ready to ship. Its handling of provider failures, retained content, recovery and retry feedback is materially stronger.

I found **one new regression** in Wishlist. The masthead now correctly remembers the result of a clear during an outage, but it can continue reporting that result after the player successfully changes the target through the game's card.

This is the only remaining correction I would require. The visual redesign is ready.

## Categories

| # | Category | Weight | M2.8c | M2.8d | Weighted |
|---|---|---:|---:|---:|---:|
| 1 | Value clarity & audience fit | 15% | 9.6 | **9.6** | 1.440 |
| 2 | Visual craft & identity | 20% | 9.7 | **9.7** | 1.940 |
| 3 | Information hierarchy & scannability | 15% | 9.5 | **9.5** | 1.425 |
| 4 | Interaction & motion | 10% | 9.4 | **9.5** | 0.950 |
| 5 | Responsive & mobile | 10% | 9.6 | **9.6** | 0.960 |
| 6 | Accessibility | 10% | 9.5 | **9.5** | 0.950 |
| 7 | Trust & data honesty | 10% | 9.4 | **9.4** | 0.940 |
| 8 | States & resilience | 10% | 8.8 | **9.3** | 0.930 |
| | **Total** | **100%** | **9.475** | | **9.535** |

The underlying score clears the floor. Updates accounts for most of the improvement. The remaining Wishlist error state can direct the player to retry an operation that has already succeeded and whose control has disappeared.

## Hard gates

**Gates: honesty P · a11y P · layout P · stability P · states F · touch P**

| Gate | Verdict | Evidence |
|---|---|---|
| Pricing honesty | **PASS** | No pricing calculation or freshness rules changed. The new phone key uses the existing cents-based comparison against a fresh Steam baseline. Saved catalog offers remain dated, and free games read as Free. [Light Wishlist](../report/shots/phone-light-wishlist-price-watch.png) · [Saved Deals](../report/shots/split-dark-state-deals-saved.png) |
| Accessibility | **PASS** | Zero axe findings across all 124 captures. All 25 audited keyboard stops show focus indicators. The Wishlist mutation result reaches the existing polite live region, and Updates retains named controls and appropriate terminal alert/status roles. [Report](../report/report.md#L120) |
| Layout integrity | **PASS** | Zero recorded horizontal overflow, clipped text, broken images, heading issues or price-watch label collisions. The 768, 840 and 1024 px compositions remain intact. [Tablet Deals](../report/shots/tablet-dark-state-deals-compared.png) · [Laptop Wishlist](../report/shots/laptop-dark-wishlist-price-watch.png) |
| Stability | **PASS** | Peak CLS is **0.095** on laptop game detail. Both terminal Updates outage captures record **0.000**. All 96 interaction checks pass. The replay served 29 responses, with zero misses and zero live requests. Console and request failures are confined to simulated failures. [Report](../report/report.md#L3) |
| States | **FAIL** | The original missing Wishlist feedback and lost Updates feed are fixed. However, a successful card edit during an ongoing outage can leave the masthead reporting the opposite result, including a failed-clear instruction with no remaining Clear target action. [Phone outage](../report/shots/phone-dark-state-outage-wishlist.png) · Blocking fix 1 |
| Touch | **PASS** | Zero undersized targets across all 40 phone captures. The 44 px editor controls, timeline pager and terminal recovery action survive. The coarse-pointer target field and phone outage tests pass independently. [Cells tests](../../e2e/m28b-cells.spec.ts#L325) · [Updates tests](../../e2e/m28b-updates.spec.ts#L182) |

The production audit passes all 15 automated gates.

I independently reran **49 M2.8 Playwright tests**, comprising all nine new tests and all 40 earlier milestone tests. All passed, with GPU acceleration disabled. The supplied full-suite result is **267/267** in one parallel run.

The remaining issue requires crossing between the two target editors during the same outage. Neither the audit nor the new tests exercise that sequence.

## Previous blocking fixes

| Reviewer | Finding | Status | Re-check |
|---|---|---|---|
| astra M2.8c #1 | Restore Wishlist mutation feedback during price outages | **Resolved** | A rejected clear immediately reports “Couldn’t clear target. Try again.” The $25 marker and action survive. A successful retry announces “Target cleared.” Recovery does not replay the result. Both widths pass. |
| astra M2.8c #2 | Preserve readable Updates through successful-but-unavailable upstream responses | **Resolved** | The last usable collection and individual response survive a provider outage, with their original read time, timeline, selection and refresh notice. Recovery replaces retained content. |
| Opus M2.8c | No blocking fixes | **Remains clear** | The two most important remaining observations, provider failure and retry feedback, have both been addressed. |

**Both previous blockers are closed.** The new Wishlist finding is a separate interaction between the two existing editing surfaces.

The earlier M2.8 fixes also remain intact.

| Earlier finding | Status |
|---|---|
| Updates terminal outage and offline panel | **Resolved** |
| Shared rolling cutoff for timeline, counts and date groups | **Resolved** |
| Unread indicator and sequel filtering | **Resolved** |
| Price-watch opacity-only transitions and 40-cell bound | **Resolved** |
| Radar late-contact zoom and offscreen pause | **Resolved** |
| Menu-first Escape handling in tested scenarios | **Resolved** |
| Phone editor dimensions and Free target wording | **Resolved** |
| Home completion bar and intermediate-width Deals fallback | **Resolved** |

## BLOCKING FIXES

### 1. Retire obsolete Wishlist feedback when the other editor changes the target

**New regression in this revision. States gate failure.**

[Desktop outage](../report/shots/desktop-dark-state-outage-wishlist.png) · [Phone outage](../report/shots/phone-dark-state-outage-wishlist.png) · [Masthead feedback](../../src/components/target-cells.tsx#L250) · [Card editor](../../src/app/wishlist/page.tsx#L365)

The outage captures show the two relevant controls. The featured game has **Clear target** in its masthead and **Edit target** in its card.

The new feedback priority works correctly when the player uses the masthead alone.

The problem appears when the player subsequently uses the card. The masthead stores feedback against the game's identity. Its retirement condition checks whether a live offer has returned. A successful change to the saved target through the card satisfies neither condition.

I compared isolated renders of `ba25d6e` and `f75d2ea`, invoking the actual masthead clear handler and card save callback with a shared simulated target value.

#### Reproduction A — a successful clear followed by a new target

Start online with stores unavailable and Hades watched at $25.

1. Clear the target from the masthead.
2. Leave prices unavailable.
3. Open the Hades card's target editor.
4. Enter `15` and save.

| Result | `ba25d6e` | `f75d2ea` |
|---|---|---|
| Saved target | $15.00 | $15.00 |
| Card feedback | Target saved. | Target saved. |
| Masthead marker | $15.00 target | $15.00 target |
| Clear target action | Available | Available |
| Masthead status | Your $15.00 target is saved | **Target cleared.** |

The new version simultaneously displays the $15 marker, an available Clear target action and a status saying the target was cleared.

#### Reproduction B — recovery through the alternative editor

Start with the same $25 target.

1. Reject the masthead clear.
2. Verify “Couldn’t clear target. Try again.”
3. Allow subsequent saves to succeed.
4. Clear the target through the card by leaving its editor blank.

The saved target disappears. The slider and Clear target action disappear as expected.

The masthead continues to say **“Couldn’t clear target. Try again.”**

The error is now obsolete, and the action it tells the player to repeat no longer exists.

Returning live prices retires the feedback correctly in both cases. An outage can last long enough for the contradictory state to remain throughout a visit.

#### Why I am treating this as blocking

The result is attached to the product's primary price-watch control and exposed through its polite live region. A player who just changed their notification threshold should be able to tell whether it is saved.

There is no evidence of data loss or incorrect store pricing. The failure is in communicating the current state and the available recovery action.

#### Fix

Associate masthead feedback with the saved target state to which it applies. Retire it when a later successful edit supersedes that state, regardless of which editor performed the edit.

| Situation | Desired result |
|---|---|
| Masthead clear succeeds | **Target cleared.** |
| Masthead clear fails and $25 is restored | **Couldn’t clear target. Try again.** |
| Card subsequently saves $15 | **Your $15.00 target is saved** |
| Card subsequently clears the target | **Target cleared.** or the ordinary no-target outage hint |
| Live prices return | Current price verdict, with no replay of obsolete feedback |

Preserve the current behavior through an ordinary price re-check. Also preserve the signed-in optimistic rollback behavior in [BacklogProvider](../../src/components/backlog-provider.tsx#L378).

The card currently passes `"Target saved."` for both a numeric value and a blank field. Give a successful blank-field clear the same **“Target cleared.”** wording as the masthead.

Extend [m28c-cells.spec.ts](../../e2e/m28c-cells.spec.ts#L154) with the two sequences above at **390 and 1440 px**.

Assert the effective saved amount, marker, action availability and live-region text while prices are still unavailable. Retain the existing recovery `MutationObserver` assertion.

No new panel, animation, route or height reserve is needed.

## KEEP

### The provider-aware Updates recovery

[Updates page](../../src/app/updates/page.tsx#L50) · [Provider-outage tests](../../e2e/m28c-updates.spec.ts#L182)

This is the most important improvement in the revision.

The implementation now distinguishes a usable empty response from a provider failure delivered through a successful request. That distinction matches the behavior of [Steam discovery](../../../../packages/api/src/steam-discovery.ts#L1290).

The collection is retained by followed-ID list. The individual feed is retained by game ID. This is the correct scope for the content being displayed.

I independently ran the new tests covering these paths.

| Scenario | Result |
|---|---|
| Partial collection → every followed ID unavailable | **Pass** — readable article and timeline entry survive |
| Previously unavailable game's coverage | **Pass** — existing missing-game notice remains |
| Individual game → `available: false` | **Pass** — posts, selected tab and community filter survive |
| Failure at 12:01 after a 12:00 usable response | **Pass** — notice retains 12:00 |
| Recovery with different content | **Pass** — old articles and blips are replaced |
| Switch to a different unavailable game | **Pass** — previous game's posts disappear |
| First-load outage → genuinely empty successful response | **Pass** — ordinary empty feed appears |
| Offline with partial or retained content | **Pass** — content survives and retry controls disappear |

The former failure path is closed. Keep this distinction even if the query implementation changes later.

### The retry behavior and terminal outage

[Desktop](../report/shots/desktop-dark-state-outage-updates.png) · [Phone](../report/shots/phone-dark-state-outage-updates.png) · [Retry test](../../e2e/m28c-updates.spec.ts#L355)

The masthead now reads **NO SIGNAL / Waiting for Steam**. The panel explains what failed, what is preserved and how to recover.

That division of responsibility is better than repeating the same failure headline.

The retry implementation also handles an easily overlooked interaction detail. The button becomes **Checking…**, remains disabled in place and retains its bounding box. The terminal panel no longer collapses to the initial loading message.

Keep the reserved timeline height, amber panel rule, single retry and offline variant.

| Updates outage | M2.8b CLS | M2.8c CLS | M2.8d CLS |
|---|---:|---:|---:|
| Desktop | 0.049 | 0.000 | **0.000** |
| Phone | 0.030 | 0.000 | **0.000** |

### The direct Wishlist outage feedback

[New tests](../../e2e/m28c-cells.spec.ts#L154) · [Clear handler](../../src/components/target-cells.tsx#L384)

Keep the new specific failure copy, saved-target restoration, enabled online retry, disabled offline action and successful clear confirmation.

The existing test is unusually thorough in one useful respect. It observes intermediate live-region changes across price recovery, so a brief reinstatement of an old confirmation cannot escape the final-state assertion.

Keep that coverage and extend it to the second editor.

The **404 px phone masthead budget** also survives the failed-clear state.

### The theme-neutral savings key

[Phone dark](../report/shots/phone-dark-wishlist-price-watch.png) · [Phone light](../report/shots/phone-light-wishlist-price-watch.png) · [Desktop](../report/shots/desktop-dark-wishlist-price-watch.png)

**“Saved vs Steam: $20.00”** resolves the previous colour-naming concern.

It describes the comparison in the player's terms and works equally well with dark-theme lime and light-theme olive. Sharing the label with the desktop legend is the right choice.

The hierarchy remains legible on the phone.

- $39.99 at GOG
- $14.99 above your target
- Target $25.00 and Steam $59.99
- Saved vs Steam: $20.00

The amount is understandable without learning the chart first.

### The intermediate-width compositions

[840 px Deals](../report/shots/split-dark-state-deals-compared.png) · [840 px Wishlist](../report/shots/split-dark-wishlist-price-watch.png) · [1024 px Wishlist](../report/shots/laptop-dark-wishlist-price-watch.png) · [1024 px Updates](../report/shots/laptop-dark-updates.png)

The 840 px radar and price watch remain centered within their respective 560 px and 520 px compositions.

At 1024 px, Wishlist restores the side-by-side composition without compressing its legend or forcing the description into a narrow column. Updates uses the full-width game picker before progressing to the desktop rail at wider sizes.

These feel like considered breakpoints. The split-screen user is well served.

The [768 px Deals strip](../report/shots/tablet-dark-state-deals-compared.png) also retains the complete historical-low qualification.

### The motion and identity work

[Compared Deals](../report/shots/desktop-dark-state-deals-compared.png) · [Home](../report/shots/desktop-dark-dashboard.png) · [Split Library](../report/shots/split-dark-library.png)

Keep the elements that make Gemuzu recognizable.

- Radar with the reserved dollar leader, late-contact zoom and idle pause.
- Price cells with opacity-only transitions, instant verdict colour changes and a genuine 40-cell upper bound.
- Updates timeline with hover intent, resting selection ring, keyboard focus and touch pager.
- Completed-first Home progress bar.
- Filter-aware Library artwork.
- Cartridge mark, ambient background, olive ink and paper, restrained lime, Barlow Condensed and IBM Plex Mono.

The independent regression run passed the earlier radar, motion, target-size, date-boundary and unread-indicator tests.

I still recommend keeping the radar off phones.

## Nits

1. **Qualify retained news timestamps across calendar days.**  
   [Refresh notice](../../src/app/updates/page.tsx#L462) still formats the last usable response using time alone. A page left open overnight can make yesterday's data appear much fresher than it is. Use **“Yesterday at 3:05 PM”** or **“Dec 12 at 3:05 PM”** once the date changes.

2. **Tighten the Library cards at 1024 px.**  
   [Laptop Library](../report/shots/laptop-dark-library.png) still puts the amount on its own line and Remove on an isolated row. The [840 px cards](../report/shots/split-dark-library.png) have a more economical action row. Try reducing Launch's horizontal padding by 8–12 px at 1024–1199 px.

3. **Capture the retained-feed state in the production audit.**  
   The functional tests now cover it well. Add a phone and desktop capture with a retained article, its timestamped refresh notice and an existing partial-coverage notice. Include a phone offline Updates capture. These states currently receive less visual scrutiny than the terminal panel.

4. **Exercise a genuine touch drag on the price cells.**  
   [The existing drag test](../../e2e/m28-cells.spec.ts#L277) uses `page.mouse` on a touch-enabled viewport. Add one touch-pointer drag and one vertical scroll originating over the cells to cover gesture arbitration.

5. **Maintain CLS headroom.**  
   Laptop game detail remains at **0.095**, and empty desktop Library at **0.091**. Both pass. I would retain **≤0.05** as the future performance target.

6. **Balance the saved Deals fallback at split widths.**  
   [840 px saved Deals](../report/shots/split-dark-state-deals-saved.png) keeps the improved proximity between artwork and search, but approximately 85 px of empty space remains above Saved offers. Centering the contents of the saved variant's reserved slot would distribute that space more evenly.

## Comparison

| Build | Weighted score | Gate failures | Final score |
|---|---:|---:|---:|
| M2.7 | 9.510 | 0 | 9.5 |
| M2.8 original | 9.280 | 4 | 9.0 |
| M2.8 re-check | 9.440 | 0 | 9.4 |
| M2.8 second re-check | 9.475 | 1 | 9.0 |
| **M2.8 third re-check** | **9.535** | **1** | **9.0** |

**Bottom line.** The underlying score now clears the floor. Both previous blockers are resolved, Updates is ready, and the visual work should be preserved.

I would close M2.8 after correcting the stale feedback shared between Wishlist's two editing surfaces and verifying those two interaction sequences. I would require no additional visual redesign for this milestone.

*Review scope — I reviewed the checked-out revision, the specified eight-file diff, both previous reviews, the production audit and additional captures across the owner-priority widths. I independently ran all 49 M2.8 Playwright tests in two successful runs. I reproduced the additional Wishlist regression using isolated component renders with the real clear and card-save handlers, simulated shared target state and a comparison against `ba25d6e`. A separate ad hoc Chromium probe could not obtain execution approval, so the cross-editor finding does not have independent full-browser confirmation. I relied on the supplied 267-test result for the complete suite. Impeccable's visual-review guidance was supplementary. The council rubric governs the score.*