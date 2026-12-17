# Gemuzu UI council — M2.8 · astra

**SCORE: 9.0/10** · `main` at `7b2a415` · **9.28 weighted, capped by hard gates**

**Milestone verdict — below the 9.5 floor.**

The redesign gives Gemuzu a stronger identity. Each header now has a reason to exist, and the HUD radar is the most distinctive piece of interface design the product has shipped. The regressions are concentrated in the new interactive surfaces, particularly their editing, keyboard, outage and offscreen states. I would keep the design direction and fix those before signing off.

## Categories

| # | Category | Weight | M2.7 | M2.8 | Weighted |
|---|---|---:|---:|---:|---:|
| 1 | Value clarity & audience fit | 15% | 9.5 | **9.6** | 1.440 |
| 2 | Visual craft & identity | 20% | 9.6 | **9.7** | 1.940 |
| 3 | Information hierarchy & scannability | 15% | 9.5 | **9.2** | 1.380 |
| 4 | Interaction & motion | 10% | 9.4 | **8.7** | 0.870 |
| 5 | Responsive & mobile | 10% | 9.5 | **9.0** | 0.900 |
| 6 | Accessibility | 10% | 9.6 | **9.0** | 0.900 |
| 7 | Trust & data honesty | 10% | 9.3 | **9.4** | 0.940 |
| 8 | States & resilience | 10% | 9.6 | **9.1** | 0.910 |
| | **Total** | **100%** | **9.51** | | **9.280** |

## Hard gates

**Gates: honesty P · a11y F · layout F · stability P · states F · touch F**

| Gate | Verdict | Evidence |
|---|---|---|
| Pricing honesty | **PASS** | The radar consumes verified comparisons in cents. Wishlist checks both Steam freshness and the history source’s own expiry. Saved offers retain dates and check-price actions. [Saved Deals](../report/shots/desktop-dark-state-deals-saved.png) · [History freshness](../../src/components/price-chart.tsx#L173) |
| Accessibility | **FAIL** | Zero axe violations and 25 dashboard focus stops pass. Escape on the Updates timeline removes its visible focus proxy while keyboard focus remains on a visually hidden button. [Timeline](../../src/components/updates-timeline.tsx#L164) · [Audit scope](../audit.spec.ts#L1047) |
| Layout integrity | **FAIL** | All recorded captures pass overflow and clipping checks. The phone Wishlist header cannot accommodate a longer seller alongside its no-target verdict. The audit excludes ellipsized text and uses GOG for this fixture. [Phone Wishlist](../report/shots/phone-dark-wishlist-price-watch.png) · [Measurement code](../audit.spec.ts#L268) |
| Stability | **PASS** | 124 captures, 96 successful interaction checks, 34 upstream responses replayed, zero missing or live requests. Peak CLS is **0.095** on laptop game detail. [Report](../report/report.md#L161) |
| States | **FAIL** | Updates can report zero posts when collection news is unavailable, and can disagree with the selected game's feed. The simulated phone outage also leaves a 169 px empty timeline reserve. [Phone outage](../report/shots/phone-dark-state-outage-updates.png) · [Updates](../../src/app/updates/page.tsx#L172) |
| Touch | **FAIL** | The phone price-watch draft exposes 28 px-high Save target and Cancel controls. The tappable cells surface is 32 px high. The existing test checks the handle and game arrows only. [CSS](../../src/app/styles/target-cells.css#L493) · [Test](../../e2e/smoke.spec.ts#L7959) |

The production audit is green. Its coverage misses several interactions introduced by this milestone, which accounts for the difference between the automated result and this review.

## BLOCKING FIXES

### 1. Finish the phone Wishlist editor

[Phone price watch](../report/shots/phone-dark-wishlist-price-watch.png) · [TargetCells](../../src/components/target-cells.tsx#L689) · [Control styles](../../src/app/styles/target-cells.css#L487)

The 44 px handle is good. After dragging it, the player gets two much smaller confirmation controls. The coarse-pointer rule reserves a 44 px row, but the buttons themselves retain their 28 px minimum height and sit centered within it.

- Give **Save target** and **Cancel** a minimum of **44 × 44 px** on coarse pointers and at widths ≤480 px.
- Expand the interactive cells surface from 32 to **44 px**, keeping the visual cells at 16 px.
- With no saved target, use **“Tap the cells to set a target”** on phones. The current instruction offers typing while the header input is hidden.
- Clearing a target should acknowledge **“Target cleared.”** The shared save handler currently reports “Target saved.”
- Format a zero target as **“Free”** in the marker and accessible value. An isolated render with `target=0` produced `Target $0.00`.

Extend the 390 px test through dragging, cancelling, saving and a failed save. Measure every visible control in each state.

### 2. Make the Updates timeline usable with a keyboard and pointer

[Desktop Updates](../report/shots/desktop-dark-updates.png) · [Phone Updates](../report/shots/phone-dark-updates.png) · [Timeline interaction](../../src/components/updates-timeline.tsx#L88)

The concept is good, but there are three concrete interaction defects.

- **Keyboard:** Tab into the timeline, arrow to another post, press Escape. The only visible outline belongs to `.is-locked`. Escape clears that class while the focused button remains inside `.sr-only`. Keep a distinct keyboard-focus state, with a **2 px outline and 2 px offset** on the focused post until focus leaves.
- **Mouse:** The locked readout offers **Read patch notes**, but leaving the plotting area clears the selection before the pointer can reach that link. On touch, pressing the link also triggers the outside-stage dismissal handler. Treat the entire figure as the interaction boundary.
- **Phone:** At 390 px, 358 px of content width divided into 30 columns with 29 three-pixel gaps leaves approximately **9 px per day**. Even an isolated blip's horizontal selection region is under 38 px. Adjacent posts compete for substantially less.

Keep the trace, and provide **44 × 44 px previous/next post controls** plus a stable selected-post action on touch. The trace can remain an additional direct-selection method.

The existing keyboard test verifies ArrowLeft and Enter. Add Escape, moving from a blip to its readout, and tapping the readout action.

### 3. Give the Updates header and feed one definition of a recent post

[Split Updates](../report/shots/split-dark-updates.png) · [Phone outage](../report/shots/phone-dark-state-outage-updates.png) · [Page data selection](../../src/app/updates/page.tsx#L75) · [Timeline columns](../../src/components/updates-timeline.tsx#L65)

There are three ways this header can contradict the content below it.

1. The page uses a rolling 720-hour window. The timeline uses today and the previous 29 UTC dates. An isolated render with a **719.99999-hour-old patch** produced “No posts from your games” and zero patches, despite that post qualifying for the page count.
2. The collection query follows 24 games. Selecting game 25 in the picker loads that game's individual feed below, while the timeline continues filtering the original 24-game response.
3. A successful collection response with every ID in `unavailable` renders the timeline's empty verdict. The feed correctly announces an error. [Feed error handling](../../src/app/_components/backlog-feed.tsx#L545)

Use a shared cutoff and the same filtered data for the timeline, counts and visible feed. When a specific game is selected, derive the timeline from that game's query. When coverage is unavailable, suppress the zero-count verdict and show **“Recent activity unavailable”** with the existing retry.

On phone, remove the 169 px loading reserve once an error is terminal. The current capture leaves roughly **220 px** between the introduction and game picker.

### 4. Actually pause all perpetual header animation

[HUD animation rules](../../src/app/styles/hud-radar.css#L329) · [Radar observer](../../src/components/hud-radar.tsx#L462) · [Wishlist glint](../../src/app/styles/target-cells.css#L279)

I support the owner's 9-second ambient scan and 60-second bezel rotation. The implementation falls short of the updated motion constraint.

The production CSS compiles the offscreen pause selector to:

```css
.hud-radar[data-idle]
  :is(.hud-radar-arcs, .hud-radar-sweep, .hud-radar-dot) {
  animation-play-state: paused;
}
```

The pseudo-element selectors inside `:is()` have disappeared. Consequently, the **9 s dot flares** and **2.6 s locked-contact pulse** remain scheduled. Wishlist's **4.8 s infinite glint** has no intersection or visibility pause at all.

- Give the radar pseudo-elements explicit, separate pause selectors.
- Track both intersection and `document.hidden` for each animated header.
- Gate the Wishlist glint the same way.
- Skip the portal ripple when the radar's bounding box has zero width or height. Below 640 px the radar is CSS-hidden, but the portal can still be created against its zero-sized position. [Ripple calculation](../../src/components/hud-radar.tsx#L420)
- Remove the cells' animated background-color and box-shadow changes. Crossfade prepainted layers if the transition is important.

Add an animation test that scrolls each header offscreen and checks that **all infinite animations, including pseudo-elements, are paused**. Repeat with reduced motion enabled.

### 5. Preserve the radar's dollar-saving leader at larger result counts

[Compared Deals](../report/shots/desktop-dark-state-deals-compared.png) · [Contact selection](../../src/components/hud-radar.tsx#L109) · [Leader lookup](../../src/components/hud-radar.tsx#L356)

The six-contact audit fixture looks right. Larger lists expose a mismatch between the two ranking rules.

The radar takes the 30 deepest percentage discounts, then searches those 30 for the biggest dollar saving. I reproduced the following with isolated component renders.

| Offers | Plotted | Biggest saving link | Default brackets |
|---:|---:|---|---|
| 30 | 30 | Present | Present |
| 31 | 30 | Missing | Missing |

The fixture has one $40 saving on a $100 Steam price and thirty $8 savings on $10 Steam prices. The $40 winner drops out despite leading the Deals page. Its introductory ripple also loses its origin.

Reserve **one of the 30 contacts** for the dollar leader whenever necessary. Fill the remaining 29 by percentage and update the coverage label accordingly.

Also make Escape dismiss a mouse-hover lock without first requiring focus inside the radar. The current Escape test explicitly focuses a contact before pressing the key. [Test](../../e2e/smoke.spec.ts#L1754)

### 6. Protect the seller and verdict at phone width

[Phone price watch](../report/shots/phone-dark-wishlist-price-watch.png) · [Price styling](../../src/app/styles/target-cells.css#L131) · [Phone grid](../../src/app/styles/target-cells.css#L569)

The GOG fixture fits nicely. Longer store names and unsaved states expose the weakness of the shared price/verdict row.

At 390 px the content width is **358 px**. The verdict can occupy **187.2 px**, with an 8 px column gap, leaving approximately **163 px** for the price and store.

Using the production font files, `$39.99 at Green Man Gaming` measures approximately **206 px** at the specified sizes. The no-target instruction measures approximately **217 px**. Both exceed their respective allocations. Save-failure feedback is longer still.

Give the seller a full readable line, and move the verdict below when needed. Reserve a consistent **two-line, 44–48 px** price-and-status area for phone layouts. Allow the error message to wrap.

Add Green Man Gaming, Epic Games Store, no target, and failed save to the dark and light 390 px fixtures. Assert that the actual price, seller and status text fit, including elements styled with ellipsis.

## KEEP

- **The distinct role of each header.** Home answers how the backlog is going, Deals answers what beats Steam, Wishlist answers how far the price needs to fall, and Updates answers what happened recently. Library earns exclusive ownership of the cover deck.
- **The HUD radar's visual language.** The fine bezel, segmented rings, brackets and restrained glow feel authored for a PC gaming product. Keep the distinction between percentage position and dollar leadership, including the persistent lock and direct navigation to a deal.
- **The segmented Wishlist cells.** The $25 target against $39.99 now and $59.99 Steam is immediately intelligible. The picker art, confirm-before-save behavior and independent per-game drafts are strong improvements.
- **The tucked Library deck.** It looks particularly good at [840 px](../report/shots/split-dark-library.png) and [1024 px](../report/shots/laptop-dark-library.png). Filtering the hand, making an unmatched hand inert and keeping keyboard activation direct are the right refinements.
- **The pricing discipline.** Hades leads at $9.99 with $0.01 under target, Hollow Knight reads Free, and saved offers carry their dates. The live-history expiry protections survived the redesign.
- **The cartridge feedback.** The smaller optical mark is crisp. The 220 ms seating motion, brief press, 6 px light and accessible “Opening Steam” announcement give Launch a memorable identity without claiming the game successfully opened.
- **The baseline interface improvements.** Instant Add game, theme-aware native controls, 180 ms tab underlines, restrained olive paper and ink, and consistent mono price typography all deserve to stay.

## Nits

1. **Home's lime implies the wrong segment.** [Desktop Home](../report/shots/desktop-dark-dashboard.png) shows lime “33% cleared” while lime represents Playing and Completed is the darkest segment. The three equal sample counts conceal the ambiguity. Give Completed the lime segment or make the cleared percentage neutral. Check a library with 1 playing, 2 unplayed and 7 completed.

2. **The 768 px strip is improved.** My M2.7 nit is substantially resolved. [Tablet Deals](../report/shots/tablet-dark-state-deals-compared.png) now preserves “$6.99 over target” before the trailing “lowest…”. Give the secondary lowest-ever label a second line where necessary.

3. **The radar scale is unusually small.** The percentages are painted at **10 px and 75% opacity** on canvas, so the DOM tiny-text audit cannot see them. Try 11–12 px at 90% opacity, particularly in light mode. [Canvas drawing](../../src/components/hud-radar.tsx#L257)

4. **The Steam-only fallback repeats its condition.** At [840 px](../report/shots/split-dark-deals.png), the eyebrow, sales block, disabled store picker and warning all communicate reduced coverage. Keep the warning and next-check time together. The 108 px gap between the capsules and search also feels excessive.

5. **Library at 1024 px could use a tighter action row.** [Laptop Library](../report/shots/laptop-dark-library.png) wraps the paid amount and strands Remove on a separate line. Reduce Launch's horizontal padding at 1024–1199 px and use a compact overflow menu for Remove if necessary.

6. **Watch CLS headroom.** Laptop game detail at 0.095 and empty desktop Library at 0.091 pass, but leave very little margin. Aim for **≤0.05** in the next performance pass.

7. **Keep the radar off phones for now.** In [phone compared Deals](../report/shots/phone-dark-state-deals-compared.png), the featured offer already begins around y=849 on an 844 px viewport. Adding another 290 px above search would be costly. If the owner wants a phone expression of the radar, borrow the compact, expandable instrument pattern from **Strava's activity charts**. A one-line “Biggest saving · $42.00” disclosure could open the full radar on demand.

## Comparison with M2.7

M2.7 scored **9.51**. M2.8 scores **9.28 before the cap**, a decline of **0.23**.

The redesign improved the product's character and made the headers more useful. I would choose these headers over the previous repeated decks. The largest gains are the radar's distinctiveness, the Library's connection to active filters, and the more actionable price watch.

The loss comes from the interaction and state combinations those additions introduced. A polished screenshot can coexist with an unreachable readout link, an invisible keyboard focus position, undersized confirmation buttons and a radar that loses its most important contact.

**I would hold M2.8, retain the redesign, and recheck the six fixes against the same production replay plus the additional interaction fixtures.**

*Review scope — I verified HEAD, inspected the supplied audit and captures, reviewed the implementation and compiled production CSS, and ran isolated component renders and font measurements. Automatic approval rejected the additional headless Chromium run, so I could not independently measure live animation smoothness or browser interaction timing. The optional Impeccable detector was also unavailable in the read-only environment. The council rubric governs the scores above.*