# Opus review: milestone M2.8 fifth re-check

SCORE: 9.6/10 (9.61 weighted, no gate fails), for `831758f`
Categories: 1 9.6 · 2 9.7 · 3 9.6 · 4 9.6 · 5 9.6 · 6 9.5 · 7 9.6 · 8 9.6

(Weighted: 1.44 + 1.94 + 1.44 + 0.96 + 0.96 + 0.95 + 0.96 + 0.96 = 9.61. M2.8e was 9.595, M2.8d 9.585, M2.8c 9.595, M2.8b 9.44, M2.8 9.445.)

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:** No pricing logic changed since `9078c77`; the diff touches only Updates. The refresh notice now dates reads from another day ("Dec 13, 3:05 PM"), and it says "showing" only when kept posts exist. Two slips are below the gate: the try count can belong to another game or view (nit 2), and on a request error it names a subset of the failed games (nit 1).
- **a11y P:**
  - 0 serious or critical axe findings in 124 captures, and 25/25 focus stops show an indicator.
  - Failed retries in the same minute now change the status text. The harness recorded 2 mutations over 2 failed retries, with focus kept on the button.
  - Two problems stay below the gate: the first failed retry after Back is silent (nit 2), and screen readers hear a false "0" count while a new game loads (nit 1).
- **layout P:** 0 overflow, 0 clipped text, 0 price-watch label overlaps. The longest new notice ("Couldn't refresh Cyberpunk 2077 and Hades at 12:01 PM (3 tries) · showing their posts from Dec 13, 3:05 PM · Try again") wraps cleanly at 390 and stays on one line at 1440. I rendered it with the audit build's CSS. "Dec / 13" can break across lines (nit 4).
- **stability P:**
  - Peak CLS is still 0.095 (laptop-dark-game-outside-collection), and the Updates outage frames are 0 and 0.
  - 29 responses replayed, 0 missing, 0 live.
  - The new setState-in-render counter settles. Every cycle made exactly 2 `setTries` calls (fetch start and fetch end), with 0 renders and 0 `setTries` calls across each 600 ms idle window under StrictMode. There were no console errors or warnings.
- **states P:**
  - The false "couldn't be loaded" line during a new game's first request is gone.
  - The kept-posts notice, the first-load panel, offline and recovery are unchanged.
  - The fix leaves one rare path where a game's failure goes unreported: a request error (not an outage response) for a new ID list (nit 1). The page still shows a refresh-failed notice with a Try again that recovers everything, so the gate holds.
- **touch P:** 0 phone targets under 44 px. With a coarse pointer, the notice's Try again measures 49 px tall in my render. The FeedGaps link sits in running text, so it's exempt.

**What I reviewed:** `feat/m28-fixes` at `831758f`, which didn't move during the review.
- **Diff since my last scored commit:** `9078c77..831758f -- apps packages`: `updates/page.tsx`, `updates.css`, and one new test in `m28c-updates.spec.ts`. I read all of `updates/page.tsx`, and re-read `target-edits.ts`, the save paths in `target-cells.tsx` and the `wishlist/page.tsx` card.
- **Earlier reviews:** `astra-m28e.md` and `opus-m28e.md`.
- **The audit:** it ran at 05:16, after `831758f` (05:10). The compiled CSS contains the new `[aria-disabled=true]` rule. The audit captures no state that changed in this commit.
- **Chromium harnesses**, built from the repo's React 19.1.4 and TanStack Query 5.90.8, under StrictMode, with the clock fixed to one minute:
  1. **Updates:** `readCollection`, `readGameFeed`, `clock`, `gameList`, the stalled check, the try counter and `refresh` are copied verbatim from `831758f`. The page uses the real query options and the retry policy (`retry: 1`, `retryDelay: 1500`), plus a navbar observer, a single-game feed, the pills' count logic and screen-reader text, and server responses that can be held or that error.
  2. **The notice:** a scratch page rendered with `.next-ux`'s compiled CSS, light and dark, at 390 and 1440.
- **Checks:** `eslint` on the changed files is clean, and `pnpm --filter @acme/nextjs typecheck` is clean.

**Verdict:**
- **What changed:** this round closed my five priority nits from M2.8e, and none of the changes regresses the main paths.
- **The try counter:** it's safe as React code. It can't loop, it settles in one extra render, and it counts correctly within one page view.
- **Where it miscounts:** it's per mount and per stalled episode, not per game. After Back, the first failed retry is silent again, and the count can be attributed to the wrong game or view (nit 2).
- **The unavailable list:** narrowing it to "a response said so" fixed the loading case. It also dropped the request-error case, and the pills' screen-reader count now says "0" while a game loads (nit 1).
- **Shared edit counter:** both are small fixes. The shared edit counter is unchanged and still correct.

## The requested checks

**The try counter (`updates/page.tsx:254–258`)**

```ts
const [tries, setTries] = useState({ fetching: false, count: 0 });
const finished = tries.fetching && !query.isFetching;
const triesNow = !stalled ? 0 : finished ? tries.count + 1 : tries.count;
if (tries.fetching !== query.isFetching || tries.count !== triesNow)
  setTries({ fetching: query.isFetching, count: triesNow });
```

- **Can it loop? No.** After the update, `tries.fetching === query.isFetching`, so `finished` is false and `triesNow === tries.count`, and the condition is false on the re-render. `stalled` is stable across that re-render because `keep` is idempotent and `useQuery` reads through `useSyncExternalStore`. It's React's documented "store information from previous renders" pattern, the component only sets its own state, and the React Compiler isn't enabled.
  - **Measured:** each fetch cycle makes 2 `setTries` calls. Idle windows show +0 renders and +0 calls, under StrictMode, with no warnings.
- **Within one view it counts correctly** (harness, fixed clock):

| Step | Notice |
|---|---|
| First failure | "Couldn't refresh Cyberpunk 2077 at 12:00 PM · showing its posts from 12:00 PM" |
| Retry fails, same minute | "… at 12:00 PM (2 tries) · …" (status mutated) |
| Retry fails again | "… (3 tries) · …" (status mutated) |
| Background refetch fails (focus or invalidate) | "… (4 tries) · …". These are real attempts, so this is truthful. |
| The game recovers | Notice gone, count reset |
| The game fails again | No suffix (1 try) ✓ |

- TanStack's internal retry (`retry: 1`) happens inside one fetch, so it counts once ✓.
- **Where it miscounts** (nit 2):

| Case | Result |
|---|---|
| 2 failures, open a patch note, Back, retry fails in the same minute | **0 status mutations.** The count restarts at 0 on mount and the first observed failure makes it 1, so the text doesn't change. That's the M2.8e nit 2 again, on the navigation path the kept store was built for. The 4th failure reads "(2 tries)". |
| Return to Updates | "(2 tries)" drops to no suffix, which implies fewer attempts |
| CP fails twice, then CP answers and Hades fails | "Couldn't refresh Hades at 12:00 PM **(3 tries)**". Hades failed once. |
| Collection fails 3 times, then pick Cyberpunk (its own feed is cached and failed once) | The single-game notice reads "(3 tries)", the collection's count shown next to the game feed's attempt time |

**The shared edit counter (`target-edits.ts`): unchanged since `9078c77`, still correct.**
- **The counter:** each completed save, success or failure, from either editor advances one per-game counter. Each editor shows its result only while its `edit` equals `useLatestEdit(id)`. The masthead's draft error carries `errorEdit` too.
- **Price re-checks** don't record an edit, so the outage-retirement rule (`outageFeedbackGame`) is untouched.
- **Server snapshot:** it's 0 and the map is empty at hydration, so there's no mismatch.
- **astra's six rows:**
  - A and B hold, with e2e at 390 and 1440.
  - C (ABA) and D (failed draft, then the same amount from the card) hold, with e2e at 1440 only. `if (width === 390) return;` is still at `m28c-cells.spec.ts:332`.
  - A failed save that leaves a different draft keeps its draft and its Save/Cancel, and only the error text retires.
  - A re-check without an edit changes nothing.
- **Order of completion:** saves are numbered when they complete, not when they start. If both editors' saves overlap in flight, the one that finishes last owns the message. That needs two signed-in saves within one round trip, so I'm not counting it.

**Regressions:**
- **The kept store and recovery:** Updates' kept-store, merge and recovery paths are unchanged. The navigation and partial-recovery tests still pass in the supplied 273/273 run.
- **One assertion is now vacuous** (nit 3):
  - **Where:** the partial-recovery step of "an all-unavailable collection response keeps the last readable feed until recovery" (`m28c-updates.spec.ts:243`).
  - **Why it passes:** it asserts the exact text "Couldn't refresh Cyberpunk 2077 at 12:01 PM · showing its posts from 12:00 PM" right after `recovery.release()`. That only passes because it's polled before the held response lands.
  - **The settled text:** "… at 12:01 PM (2 tries) · showing its posts from 12:00 PM". Cyberpunk failed a second time, and the harness reproduces this.

## BLOCKING FIXES

None.

## KEEP
- **The try count in the status text.** It's the right way to make a same-minute failure audible without a second live region. Keep the minute-precision visible time.
- **The checking state:** `[aria-disabled="true"]` rests the retry (`pointer-events: none`) while focus stays on it.
- **The notice wording:**
  - name up to two games ("Cyberpunk 2077 and Hades"), matching FeedGaps;
  - say "showing … from" only when there are kept posts;
  - give the date for reads from another day.
- **No false gap line while a newly followed game loads.**
- **The shared Wishlist edit counter** (`target-edits.ts`), and everything in my M2.8e KEEP:
  - per-game kept posts in module scope, merged into partial responses;
  - `checked`, so a first load never shows the notice;
  - `aria-disabled` retries that keep focus;
  - "Couldn’t clear target. Your $25.00 target is still saved.";
  - the outage panel at the loading height (CLS 0);
  - `asOf` and `ownPosts`;
  - the radar, cells and timeline;
  - the pricing rules, type and palette.

## Status of the previous blocking fixes

| Reviewer | Fix | Status | Evidence |
|---|---|---|---|
| astra M2.8e #1 | Retire superseded Wishlist feedback in both directions | **Resolved** (at `9078c77`, unchanged here) | Per-game completed-save counter in `target-edits.ts`, read by both editors. My M2.8e harness confirmed A–D. e2e covers A and B at 390 and 1440, C and D at 1440. |
| Opus M2.8e | None | — | — |
| Earlier (M2.8 to M2.8d) | Outage feedback, kept posts, `asOf`, cells, radar, phone editor | **No regressions** | None of those files changed in `9078c77..831758f` except `updates/page.tsx`, whose kept-store logic is unchanged |

**My M2.8e nits**

| Nit | Status |
|---|---|
| 1 False gap line while a new game's first request loads | **Resolved for loading** (harness: no note 150 ms into a 1.5 s load). It regressed the request-error path, and no test was added (new nits 1 and 3). |
| 2 Same-minute failed retry is silent | **Resolved within a view** (e2e and harness: "(2 tries)", "(3 tries)"). Still silent on the first retry after Back or a selection switch (new nit 2). |
| 3 Retries look clickable while checking | **Resolved:** opacity 0.6 and `pointer-events: none`. The light-theme contrast is 4.1:1 (nit 4). |
| 4 Notice wording for two games, or a game with no posts | **Resolved for the collection.** The single-game view always says "showing", even when the kept feed has no official posts (nit 4). |
| 5 Time-only timestamps | **Resolved for other days.** The same-minute pair ("at 12:00 PM · showing its posts from 12:00 PM") remains (nit 4). |
| 6 Home and the navbar don't use the kept store | Open |
| 7 Guard `keep` for the client | Open |
| 8 Audit coverage of the changed states | Open (124 captures) |
| 9 Wishlist leftovers | Open: optimistic status announced during saves, a lime pill for errors, C and D at 1440 only |
| 10 Carry-overs | Open (nit 6) |

**astra's M2.8e nits:**
- 1 (same-minute retries): resolved within a view, with the same caveat as my nit 2.
- 2 (a kept empty result claims posts): resolved by `showing`.
- 3 (calendar days): resolved.
- 4 (audit coverage): open.
- 5 (Library at 1024 px): open.
- 6 (CLS headroom): open, at 0.095.

## Nits (not blocking; most important first)

1. **A request error on a new ID list hides a game's failure.** This regressed in `831758f`.
   - **The cause:** `unavailable` is now `data ? … : []`, so when a new key's request fails outright (`isError`, no data), every game with nothing kept drops out of FeedGaps. The notice names only the kept games.
   - **Measured** (harness): follow Hollow Knight while Cyberpunk and Hades have kept posts. The request 500s after its retry. The page reads **"Couldn't refresh Cyberpunk 2077 and Hades at 12:00 PM · showing their posts from 12:00 PM · Try again"**, with no line for Hollow Knight. Naming two games implies the third answered and is quiet. At `9078c77` it got "Steam news for Hollow Knight couldn’t be loaded."
   - **The pill:** that game's count text reads "0 patch notes in the last 30 days" to screen readers. That happens both after the error and during every ordinary first load of a newly added game (it used to say "Loading patch notes count"). The visible pill is blank, the same as a real zero.
   - **Fix:** pass `collection.isError` to `readCollection`.
     - `unavailable: data ? … : failed ? ids.filter((id) => !stale.includes(id)) : []`
     - Return `pending: data || failed ? [] : ids.filter((id) => !stale.includes(id))`, and give the pill `count = undefined` for pending games.
   - **Tests:**
     - With kept posts, add a game and hold its response. Assert no `role="note"` and the pill's "Loading" text.
     - Then make the request fail, and assert the note names the new game.
2. **The try count is per mount and per stalled episode, not per game.** See the table under "The requested checks".
   - **Symptoms:** a silent first failed retry after Back (0 mutations), "(2 tries)" dropping on return, "Hades (3 tries)" after one Hades failure, and the collection's count shown in the single-game view.
   - **Fix:** derive the count from the query instead of from render history. One way is a module-scoped `Map` beside `keptCollection`, holding each game's update count at its last fresh read. Read it from `queryClient.getQueryState(key)`: `dataUpdateCount + errorUpdateCount` is monotonic, survives navigation, and works with a frozen test clock. Then tries = now − that. Show the count of the named game, or the highest among the stale games.
   - **Test:** fail, go Home and Back, retry and fail in the same minute, and assert the status text changed.
3. **Tests:**
   - **The vacuous assertion:** move the exact-text check at `m28c-updates.spec.ts:243` after `await expect(gap).toHaveCount(0)`, and expect "(2 tries)". As written, it asserts the pre-response text.
   - **Missing coverage:** this commit adds a test only for the same-minute count. Add the loading case from nit 1, a game stale with no kept posts (no "showing"), and a read from another day (`setFixedTime` to the next day after a kept read).
4. **Notice polish:**
   - **"Dec / 13" splits across lines** at 390 (scratch render). Put the `<time>` in `white-space: nowrap`.
   - **Same-minute pair:** drop the second time when both match at minute resolution. Today the notice says "at 12:00 PM · showing its posts from 12:00 PM".
   - **"Checking…" contrast:** at 0.6 opacity the light-theme label is 4.1:1 (the dark theme is 6.5:1). Disabled controls are exempt, but it's the only visible progress text. Use `color: var(--muted-foreground)` (5.8:1), or opacity 0.7 (5.6:1).
   - **Single-game "showing":** the single-game view says "showing posts from …" even when the kept feed has no official posts and community posts are off.
   - **Fallback names:** `gameList`'s fallback is "a game" and FeedGaps' is "app 123". Pick one.
5. **Still open from M2.8e:**
   - **The kept store elsewhere:** Home's What changed and the navbar dot don't read the kept store, so they disagree with Updates during an outage.
   - **Server guard:** `keep` has no `typeof window` guard.
   - **Audit coverage:** the audit captures none of the notice states, the Checking state or the Wishlist failed clear.
   - **Wishlist:** the optimistic status is announced during signed-in saves; `.save-feedback` has no error variant; sequences C and D return early at 390.
6. **Carried over, still open:**
   - **Deals:** the saved-fallback band; "Epic Games / Store" wraps; the 768 px strip's "·" line start; the Escape edge case.
   - **Updates:** the zero said three times; FeedGaps says "Steam" for Riot games.
   - **Radar and timeline:** tablet radar touch sizes; the sector button's name flips with state; radar Down vs timeline Up; the timeline's 9 px "+n".
   - **Naming:** two controls named "Target price".
   - **Home:** "Nothing else in the last 30 days".
   - **Wishlist:** Clear target is disabled offline for guests.
   - **Performance:** peak CLS 0.095; the ripple's radial-gradient raster.
   - **astra's:** Library at 1024 px; the touch-drag test; saved Deals at 840 px.
   - **M2.7:** the phone alert dot; "+N more" only at 768–1023; no "?" sheet; the audit footer.
   - **Code:** the stale `hud-radar.css` comment ("It shows from 900px").

## Compared with the M2.8 fourth re-check

| Category | M2.8e | M2.8f | Why |
|---|---:|---:|---|
| 1 Value clarity | 9.6 | 9.6 | Unchanged |
| 2 Visual craft & identity | 9.7 | 9.7 | No visual change beyond the resting retry |
| 3 Hierarchy | 9.5 | 9.6 | Stale games are named, and no false gap line during loads. Offsets: the triple zero, and a notice that runs to three lines at 390 |
| 4 Interaction & motion | 9.6 | 9.6 | **Fixed:** retries look busy while checking. **Open:** the optimistic Wishlist status |
| 5 Responsive | 9.6 | 9.6 | Unchanged. The longest notice wraps cleanly at 390; "Dec / 13" splits |
| 6 Accessibility | 9.5 | 9.5 | **Fixed:** same-minute failures are announced. **New:** the first retry after Back is silent, and screen readers hear a false "0" while a new game loads |
| 7 Trust & honesty | 9.6 | 9.6 | Dated reads, and "showing" only with posts. Offsets: misattributed try counts; a subset named on a request error |
| 8 States & resilience | 9.6 | 9.6 | **Fixed:** the loading case. **Regressed:** the request-error case for a game with nothing kept |

**Bottom line.**
- **This round:** it closed the five things I asked for, and the setState-in-render counter is sound React. It can't loop, and it settles in one render.
- **The two leftovers come from the fixes:**
  - the narrowed unavailable list drops the request-error case;
  - the counter lives in component state, so it forgets on Back and doesn't know which game it counts.
- **Before the merge, if time allows:** nit 1 is a one-line condition, a `pending` list and two assertions. Nit 3's assertion should be fixed with it. Nit 2 is better done properly, from the query's update count, than patched.
- **My score:** M2.8 stays above the floor at **9.6**, with no blocking fixes.
