# Gemuzu UI council — M2.8 fourth re-check · astra

**SCORE: 9.0/10** · `feat/m28-fixes` at `2022e13` · **9.555 weighted, capped by the states gate**

Categories: 1 9.6 · 2 9.7 · 3 9.5 · 4 9.5 · 5 9.6 · 6 9.6 · 7 9.4 · 8 9.4

**Gates: honesty P · a11y P · layout P · stability P · states F · touch P**

**Milestone verdict — below the 9.5 floor. One blocking fix remains.**

Both sequences from my previous blocking fix now pass at 390 and 1440 px. Updates is stronger across navigation, partial outages and retries. The visual design remains ready to ship.

I found a regression in the reverse Wishlist editing sequence. Clear a target through the card, then save a new target through the masthead. The card displays the new amount alongside **“Target cleared.”** The new confirmation wording makes an existing feedback-lifetime problem directly contradictory.

The remaining work is confined to the lifetime of Wishlist mutation feedback.

## Categories

| # | Category | Weight | M2.8d | M2.8e | Weighted |
|---|---|---:|---:|---:|---:|
| 1 | Value clarity & audience fit | 15% | 9.6 | **9.6** | 1.440 |
| 2 | Visual craft & identity | 20% | 9.7 | **9.7** | 1.940 |
| 3 | Information hierarchy & scannability | 15% | 9.5 | **9.5** | 1.425 |
| 4 | Interaction & motion | 10% | 9.5 | **9.5** | 0.950 |
| 5 | Responsive & mobile | 10% | 9.6 | **9.6** | 0.960 |
| 6 | Accessibility | 10% | 9.5 | **9.6** | 0.960 |
| 7 | Trust & data honesty | 10% | 9.4 | **9.4** | 0.940 |
| 8 | States & resilience | 10% | 9.3 | **9.4** | 0.940 |
| | **Total** | **100%** | **9.535** | | **9.555** |

The uncapped score rounds to **9.6**. The two increases reflect the improved retry implementation and the preservation of individual games’ news during partial outages.

## Hard gates

| Gate | Verdict | Evidence |
|---|---|---|
| Pricing honesty | **PASS** | No pricing calculation, freshness or purchase-recording changes in the diff. The $39.99 GOG offer against $59.99 Steam correctly reports $20.00 saved. Saved offers remain dated and free offers read “Free.” [Phone light Wishlist](../report/shots/phone-light-wishlist-price-watch.png) · [Saved Deals](../report/shots/split-dark-state-deals-saved.png) |
| Accessibility | **PASS** | Zero axe findings across 124 captures. All 25 audited keyboard stops have visible indicators. The changed retry controls retain their accessible names and use guarded `aria-disabled` states. There is a remaining announcement nit below. [Audit](../report/report.md#L120) |
| Layout integrity | **PASS** | Zero recorded horizontal overflow, clipping, broken images, heading issues or price-watch label collisions. The 768, 840 and 1024 px layouts remain sound. [Tablet Deals](../report/shots/tablet-dark-state-deals-compared.png) · [Split Wishlist](../report/shots/split-dark-wishlist-price-watch.png) · [Laptop Updates](../report/shots/laptop-dark-updates.png) |
| Stability | **PASS** | Peak CLS **0.095** on laptop game detail. Both terminal Updates outage captures record **0.000**. All 96 interaction checks pass. The replay served 29 responses with zero misses and zero live requests. Recorded errors are confined to simulated outages and offline states. [Audit](../report/report.md#L3) |
| States | **FAIL** | Loading, empty, offline and provider-outage states are generally strong. A completed target edit can still leave a contradictory confirmation or obsolete failure on the other editing surface. See blocking fix 1. [Phone Wishlist](../report/shots/phone-dark-wishlist-price-watch.png) · [Desktop Wishlist](../report/shots/desktop-dark-wishlist-price-watch.png) |
| Touch | **PASS** | Zero undersized targets across all 40 phone captures. The phone editor, price cells, timeline pager and recovery controls retain their existing dimensions. The focused milestone tests pass. [Phone Updates](../report/shots/phone-dark-updates.png) · [Phone outage](../report/shots/phone-dark-state-outage-updates.png) |

The production audit passes **all 15 automated gates**.

I independently reran **53 Playwright tests** with GPU acceleration disabled.

| Run | Result |
|---|---:|
| All M2.8 regression specifications | **52/52 passed** |
| Updated signed-in account and blank-target persistence smoke test | **1/1 passed** |
| Complete suite, supplied result | **270/270 passed** |

The outstanding interaction is outside those assertions.

## Previous blocking fixes

| Reviewer | Finding | Status | Re-check |
|---|---|---|---|
| astra M2.8d #1 | Retire obsolete masthead feedback when the card changes the target | **Resolved in both specified sequences** | Header clear → card saves $15 produces “Your $15.00 target is saved.” Failed header clear → card clears produces the ordinary no-target outage hint. Both widths pass independently. |
| Opus M2.8d | No blocking fixes | **Remains clear** | The five priority nits received substantive changes. Four are resolved in their specified scenarios. Retry announcements have a remaining edge case. |

The earlier M2.8 blockers also remain resolved in their tested scenarios.

| Earlier finding | Status |
|---|---|
| Updates provider failure replacing readable news | **Resolved** |
| Updates terminal outage and offline recovery | **Resolved** |
| Shared rolling cutoff, timeline and feed counts | **Resolved** |
| Unread indicator and sequel filtering | **Resolved** |
| Wishlist direct outage feedback and rollback | **Resolved** |
| Price-watch opacity-only transitions and 40-cell bound | **Resolved** |
| Radar late-contact zoom and offscreen pause | **Resolved** |
| Phone editor dimensions and Free target wording | **Resolved** |
| Home completion bar and intermediate-width Deals fallback | **Resolved** |

### Opus M2.8d nits 1–5

| # | Finding | Status |
|---|---|---|
| 1 | Retained news disappears across navigation | **Resolved for the tested navigation path.** The module-level stores survive the Updates → Home → Updates remount. |
| 2 | Partial responses discard readable posts | **Resolved for previously readable posts.** Fresh Hades and retained Cyberpunk articles coexist with their timeline entries. There is a small empty-result qualification issue below. |
| 3 | Retry focus and failed-attempt announcements | **Partially resolved.** The button stays focusable while checking. Repeated failures within one minute can still produce identical status text. |
| 4 | Failed clear points towards an unrelated Try again | **Resolved.** The restored amount is explicit and the incorrect instruction is gone. |
| 5 | Save feedback suppresses an aged-price prompt | **Resolved.** The standalone result is restricted to unavailable or busy states. An aged quote retains its check-again instruction. |

## BLOCKING FIXES

### 1. Retire superseded Wishlist feedback in both directions

**States gate failure. New regression in the card confirmation, with two related pre-existing edge cases.**

[Desktop price watch](../report/shots/desktop-dark-wishlist-price-watch.png) · [Phone price watch](../report/shots/phone-dark-wishlist-price-watch.png) · [Card feedback state](../../src/app/wishlist/page.tsx#L94) · [Card confirmation](../../src/app/wishlist/page.tsx#L368) · [Masthead feedback](../../src/components/target-cells.tsx#L253)

The correction to the masthead works for the two sequences I requested. The remaining problem is that the two editors still maintain independent messages about the same saved value.

The masthead checks the amount associated with its feedback. The card continues storing an unconditional string and displaying it in its own `role="status"` region.

I compared isolated renders of `fea54b8` and `2022e13`, invoking the actual card callback and masthead event handlers with a shared simulated target. The following results are from those renders.

#### A. Card clears → masthead saves $15

Start with Hades at $25 and a live offer of $39.99.

1. Open the card’s target editor.
2. Empty the field and save.
3. Observe the correct “Target cleared.” confirmation.
4. Enter $15 in the masthead and save.

| Result after the second save | `fea54b8` | `2022e13` |
|---|---|---|
| Saved target | $15.00 | $15.00 |
| Masthead status | Target saved. $24.99 above your target | Target saved. $24.99 above your target |
| Card target | $15.00 | $15.00 |
| Card confirmation | Target saved. | **Target cleared.** |

This is the regression introduced by the otherwise correct blank-field wording change.

The contradiction occurs with live prices and successful saves. It requires neither a provider outage nor a rejected mutation.

The card confirmation is also visually prominent. Its [existing CSS](../../src/app/styles.css#L484) gives a nonempty message a rounded, tinted background, border and semibold type. It remains present after the masthead edit because the card is keyed by game ID and its message has no retirement condition.

#### B. Card saves → masthead clears during an outage

The opposite direction exposes the older underlying issue.

1. During a price outage, save $15 through the card.
2. Clear the target through the masthead.

The resulting state is:

| Surface | Result |
|---|---|
| Masthead | Target cleared. |
| Card target | None |
| Card confirmation | **Target saved.** |

The previous build also exhibited this behavior. It becomes especially relevant now that the two surfaces have distinct success and clear messages.

#### C. An old error can return after the target returns to its original value

The new equality check hides obsolete feedback while the amount differs. It leaves the original feedback stored.

I observed the following sequence in the current implementation.

| Action | Masthead status |
|---|---|
| Reject a clear at $25 | Couldn’t clear target. Your $25.00 target is still saved. |
| Save $15 through the card | Your $15.00 target is saved |
| Save $25 through the card | **Couldn’t clear target. Your $25.00 target is still saved.** |

The last operation succeeded. No further clear was attempted.

There is a related numeric-draft path. A rejected masthead save of $15 followed by a successful card save of that same $15 leaves **“Couldn’t save. Please try again.”** in the masthead. The Save and Cancel controls disappear because the draft now equals the saved value.

That error comes from `activeDraft.error`, which bypasses the new feedback comparison at [target-cells.tsx](../../src/components/target-cells.tsx#L257).

#### Why this is blocking

The price watch is one of Gemuzu’s primary reasons to exist. Its two editors need to agree about whether a player has saved an alert threshold.

The current revision can display a successful save and a successful clear for the same game simultaneously, or instruct the player to retry an operation that is already complete.

I found no evidence of lost data, incorrect store prices or corrupted persistence. The failure concerns the state communicated to the player.

#### Fix

Give each game’s target feedback a lifetime tied to the latest completed edit across both surfaces.

A small shared mutation sequence per game would cover these cases. An implementation that explicitly retires the other editor’s result on a successful change would also work.

The required behavior is:

| Sequence | Expected final state |
|---|---|
| Card clears → masthead saves $15 | Both surfaces agree on $15. No “Target cleared.” remains. |
| Card saves $15 → masthead clears | Both surfaces agree on no target. No “Target saved.” remains. |
| Failed clear at $25 → card saves $15 → card saves $25 | Ordinary saved-target status. No resurrected clear failure. |
| Failed masthead save of $15 → card saves $15 | No obsolete save error or retry instruction. |
| Failed save with an independently different unsaved draft | Preserve the draft and its useful recovery controls. |
| Ordinary price re-check without a target edit | Preserve the current mutation-feedback behavior. |

Extend [m28c-cells.spec.ts](../../e2e/m28c-cells.spec.ts#L225) at **390 and 1440 px**. Assert both the masthead status and `.watch-card .save-feedback` after each completed mutation.

Keep the current signed-in optimistic rollback and price-recovery assertions. Preserve the new blank-field wording.

One coordinated correction should close all of these paths. No additional visual element or animation is needed.

## KEEP

### Per-game Updates retention

[Updates implementation](../../src/app/updates/page.tsx#L51) · [Partial-response regression test](../../e2e/m28c-updates.spec.ts#L182) · [Navigation regression test](../../e2e/m28c-updates.spec.ts#L445)

This is the strongest improvement in the revision.

The player can continue reading a patch while another followed game recovers. A partially successful response no longer discards previously readable articles belonging to games that failed to respond.

The collection and individual feeds retain separate data, which is appropriate given their different filtering and coverage rules.

The following paths passed independently.

| Scenario | Result |
|---|---|
| Readable collection → every followed game unavailable | **Pass** |
| Previously readable Cyberpunk → fresh Hades, unavailable Cyberpunk | **Pass** |
| Retained article and timeline entry remain available | **Pass** |
| Both games recover and the refresh notice disappears | **Pass** |
| Individual game loses coverage while viewing community posts | **Pass** |
| Leave Updates and return during an outage | **Pass** |
| First-load provider outage recovers to a genuinely empty feed | **Pass** |
| Retained and partial content go offline | **Pass** |

Keep the single refresh notice, named stale game, independent missing-game notice, original successful read time and recovery behavior.

### Retry controls that stay in place

[Terminal and partial retry controls](../../src/app/_components/backlog-feed.tsx#L383) · [Retained-content retry](../../src/app/updates/page.tsx#L567)

The switch to `aria-disabled` with guarded activation is a meaningful accessibility improvement.

Keep the in-place **Checking…** state, fixed button width and retained terminal panel. The player can still see the information explaining what failed while the retry runs.

The terminal outage remains particularly well composed.

| Updates outage | M2.8b CLS | M2.8d CLS | M2.8e CLS |
|---|---:|---:|---:|
| Desktop | 0.049 | 0.000 | **0.000** |
| Phone | 0.030 | 0.000 | **0.000** |

[Desktop outage](../report/shots/desktop-dark-state-outage-updates.png) · [Phone outage](../report/shots/phone-dark-state-outage-updates.png)

The quiet **NO SIGNAL / Waiting for Steam** masthead and the actionable amber panel have distinct purposes. The reserved timeline geometry continues to pay off.

### Direct Wishlist outage feedback

[Outage tests](../../e2e/m28c-cells.spec.ts#L154) · [Clear handler](../../src/components/target-cells.tsx#L391)

**“Couldn’t clear target. Your $25.00 target is still saved.”** is the right wording.

It identifies the failed operation and tells the player exactly what survived. The remaining Clear target control provides the recovery path. The separate page-level Try again can continue to mean price recovery.

The failed-clear state still satisfies the **404 px phone masthead budget** in the regression test.

Keep the polite announcement, restored marker, online retry, offline treatment and the `MutationObserver` assertion across price recovery.

### The price-watch hierarchy and intermediate widths

[Phone dark](../report/shots/phone-dark-wishlist-price-watch.png) · [Phone light](../report/shots/phone-light-wishlist-price-watch.png) · [840 px](../report/shots/split-dark-wishlist-price-watch.png) · [1024 px](../report/shots/laptop-dark-wishlist-price-watch.png)

The instrument communicates four useful facts quickly.

- $39.99 at GOG
- $14.99 above the player’s target
- Target $25.00 against Steam $59.99
- $20.00 saved versus Steam

The phone key remains understandable in both themes. The centered split-width composition has enough room for its legend and controls. The laptop layout returns to two columns cleanly.

The [768 px Deals composition](../report/shots/tablet-dark-state-deals-compared.png) also preserves both wishlist prices, the historical-low qualification and the complete primary seller action.

### The visual identity and motion

[Compared Deals](../report/shots/desktop-dark-state-deals-compared.png) · [Home](../report/shots/desktop-dark-dashboard.png) · [Split Library](../report/shots/split-dark-library.png) · [Split Updates](../report/shots/split-dark-updates.png)

The five mastheads continue to feel like parts of one game collection application while each communicates something specific to its page.

Keep:

- The Deals radar, reserved dollar leader, selection brackets and idle pause.
- The segmented price cells, 40-cell bound and opacity-only transitions.
- The Updates activity timeline, resting selection ring and keyboard navigation.
- The completed-first Home health bar.
- The filter-aware Library artwork.
- The cartridge mark, ambient background, olive ink and paper palette, restrained lime, Barlow Condensed and IBM Plex Mono.

The visual work comfortably clears my 9.5 threshold. I would keep the radar off phones.

## Nits

### 1. Make repeated refresh failures distinguishable within the same minute

[Time formatter](../../src/app/updates/page.tsx#L126) · [Refresh notice](../../src/app/updates/page.tsx#L538)

The new attempt time provides useful information, but the implementation comment promises a changing announcement on every failed retry.

I evaluated the actual formatter.

| Attempt | Displayed time |
|---|---|
| 12:01:03 PM | 12:01 PM |
| 12:01:43 PM | 12:01 PM |
| 12:02:01 PM | 12:02 PM |

Two retries in the same minute can leave the entire `role="status"` text unchanged. The `datetime` attribute changes, which does not guarantee a new spoken announcement.

The terminal panel and ordinary missing-game notice also lack an explicit completed-attempt message.

Use a small polite status that changes to **“Checking for updates…”** during a manual attempt and **“Still couldn’t refresh Cyberpunk 2077.”** on failure. Keep the visible timestamp at minute precision.

Add a keyboard test covering a second failed retry within 15 seconds. Assert focus before, during and after the request, plus an actual status-text mutation. I did not independently verify screen-reader speech.

### 2. Distinguish a retained empty result from retained posts

[Collection merge](../../src/app/updates/page.tsx#L79)

`readCollection` retains an empty array for every game that answered successfully with zero posts. Its stale-game test checks whether the map has an entry.

I evaluated the merge directly with Cyberpunk reporting one article and Hades reporting zero, followed by a response where Hades becomes unavailable.

The result contains one Cyberpunk article, no unavailable games and Hades in the stale list. The resulting notice can say **“showing its posts from 12:00 PM”** even though there are no Hades posts to show.

Use the missing-game notice when the preserved result contains no displayable articles, or qualify the last successful check without claiming there are retained posts.

This is a small copy and classification issue. The player is still informed that the refresh failed and can retry.

### 3. Qualify retained news across calendar days

[Refresh timestamps](../../src/app/updates/page.tsx#L126)

The new module-level retention makes the existing time-only limitation more relevant.

A tab left open overnight can show yesterday’s successful read as simply “3:05 PM.” Use **“Yesterday at 3:05 PM”** or **“Dec 12 at 3:05 PM”** once the local date changes.

### 4. Expand production audit coverage of the changed states

The audit remains at 124 captures. It still concentrates on initial and terminal states.

Add:

- Retained and fresh posts together at 390 and 1440 px.
- The retained notice alongside a genuinely missing game.
- A focused retry in its Checking state.
- A failed Wishlist clear and successful subsequent edit at both widths.
- Phone offline Updates and split-width outage Updates.

The current functional tests are useful. These captures would make visual regressions in the new notices easier to judge.

### 5. Tighten the 1024 px Library card actions

[Laptop Library](../report/shots/laptop-dark-library.png) · [Split Library](../report/shots/split-dark-library.png)

The laptop cards still wrap the paid amount onto a separate line and leave Remove on an isolated row.

Try reducing Launch’s horizontal padding by **8–12 px** at 1024–1199 px. The 840 px cards demonstrate a cleaner action arrangement.

This remains a polish issue. All controls are legible and usable.

### 6. Maintain layout-shift headroom

[Audit measurements](../report/report.md#L124)

Laptop game detail remains at **0.095**, with empty desktop Library at **0.091**. Both pass the specified gate.

I would retain **≤0.05** as a future optimization target, particularly for the laptop detail page.

## Comparison

| Build | Weighted score | Gate failures | Final score |
|---|---:|---:|---:|
| M2.7 | 9.510 | 0 | 9.5 |
| M2.8 original | 9.280 | 4 | 9.0 |
| M2.8 first re-check | 9.440 | 0 | 9.4 |
| M2.8 second re-check | 9.475 | 1 | 9.0 |
| M2.8 third re-check | 9.535 | 1 | 9.0 |
| **M2.8 fourth re-check** | **9.555** | **1** | **9.0** |

## Bottom line

**The previous blocking sequences are fixed. The current build has one remaining blocking issue in the reverse direction.**

Updates is ready to ship with minor follow-up improvements. The visual identity, responsive compositions, price presentation and motion work should be preserved.

I would close M2.8 after making Wishlist feedback expire consistently across both editors and verifying the four sequences specified above. The underlying score already exceeds the floor.

*Review scope — I reviewed the checked-out revision, the specified eight-file diff, both previous reviews, the production audit and additional captures across the owner-priority widths. I independently ran 53 passing Playwright tests. The reverse-edit findings were reproduced through isolated renders of the actual component handlers with simulated shared persistence, compared against `fea54b8`. The separate ad hoc Chromium execution request failed approval, so those additional sequences lack independent full-browser confirmation. I relied on the supplied 270-test result for the complete suite. Impeccable’s critique guidance was supplementary. Its optional detector was unavailable in the read-only environment. The council rubric governs the score.*