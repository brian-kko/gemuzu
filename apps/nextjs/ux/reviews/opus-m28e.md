# Opus review: milestone M2.8 fourth re-check

SCORE: 9.6/10 (9.595 weighted, no gate fails), for the branch tip `9078c77`
Categories: 1 9.6 · 2 9.7 · 3 9.5 · 4 9.6 · 5 9.6 · 6 9.5 · 7 9.6 · 8 9.6

(Weighted: 1.44 + 1.94 + 1.425 + 0.96 + 0.96 + 0.95 + 0.96 + 0.96 = 9.595. M2.8d was 9.585, M2.8c 9.595, M2.8b 9.44, M2.8 9.445.)

**At the briefed build, `2022e13`, the score would be 9.0** (9.555 weighted, capped by the states gate). The cause was the card-side half of astra's fix (below). `9078c77` landed on the branch while I was reviewing and fixes it. I checked that commit by reading the code and with a Chromium harness, not with the e2e suite.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:** No pricing logic changed. The failed clear now says what still holds: "Couldn’t clear target. Your $25.00 target is still saved." The Updates notice states two times: when the refresh was attempted, and when the kept posts were read. The kept time is the oldest among the stale games (`Math.min`), so it never overstates freshness within a day.
- **a11y P:**
  - 0 serious or critical axe findings in 124 captures, and 25/25 focus stops show an indicator.
  - All three retries now use `aria-disabled`, so focus stays on the button while it reads "Checking…" and after a failed retry (harness: `activeElement` stays on the retry).
  - A failed retry within the same minute still announces nothing (nit 2). That is below the gate.
- **layout P:** 0 overflow, 0 clipped text, 0 price-watch label overlaps. The longer notice ("Couldn't refresh Cyberpunk 2077 at 12:01 PM · showing its posts from 12:00 PM · Try again") wraps normally. It isn't captured at 390 px (nit 8).
- **stability P:** Peak CLS is still 0.095 (laptop-dark-game-outside-collection). The Updates outage frames stay at 0 and 0. Console errors appear only in simulated outage and offline captures. 29 responses replayed, 0 missing, 0 live. The harness shows no render loop: 0 renders in 500 ms idle under StrictMode, and no console errors.
- **states P (at `9078c77`):**
  - Both Wishlist editors now show a result only while it is the latest completed save for that game.
  - Kept posts survive navigation and partial responses.
  - The first-load outage panel, the offline variant and recovery are unchanged.
  - A transient false gap line during a new ID list's first load remains (nit 1). **At `2022e13` this gate was F:** the card's save pill could contradict the target the masthead had just changed (see "Status of the previous blocking fixes").
- **touch P:** 0 phone targets under 44 px. The coarse-pointer 44 px rule still covers the notice's link and the panel's Try again.

**What I reviewed:** `feat/m28-fixes`, against my M2.8d review and astra's (`astra-m28d.md`).
- **Not read:** `astra-m28e.md`, which arrived in `9078c77`.
- **The briefed diff:** `fea54b8..2022e13 -- apps packages` (8 files, +289 / −73). I read in full:
  - `updates/page.tsx`;
  - the `target-cells.tsx` status and save logic;
  - the `WatchCard` save path;
  - `backlog-provider.tsx`'s optimistic save and rollback;
  - the diffs of the four changed specs.
- **The post-brief commit:** `2022e13..9078c77` (`target-edits.ts`, the `target-cells.tsx` and `wishlist/page.tsx` changes, and the new m28c-cells test).
- **The audit:** it ran at 04:51, after `2022e13` (04:44). I looked at:
  - the Wishlist outage at phone size;
  - Updates during an outage, on desktop.

  No visual change landed, and the audit doesn't capture any of the changed states.
- **Chromium harnesses**, built from the repo's React 19.1.4 and TanStack Query 5.90.8 under StrictMode:
  1. **Updates:** `keep`, `readCollection` and the notice logic copied verbatim. It uses the collection's real query options, has a navbar observer on the same key, and holds responses.
  2. **Wishlist:** the masthead's status binding and the card's message, over `backlog-provider`'s optimistic `setQueryData`, with rollback and rethrow. I ran it twice: once with the `2022e13` value binding, once with the `9078c77` save counter.
- **Lint:** `eslint` on the five changed source files is clean.

**Verdict:**
- **Updates:** my nits 1–2 are done properly. Kept posts are per game and module-scoped, they merge into partial responses, and the notice names the game that's stale. I found no leak between selections, no qualification that outlives recovery, and no unsafe render-phase write.
- **Wishlist at `2022e13`:** the masthead's message was bound to the target. The card's message wasn't, and the value binding could revive an old error.
- **Wishlist at `9078c77`:** a per-game save counter closes both gaps. That's the right design, and it also avoids the rollback ordering problem a value binding has.
- **What's left:** nits. The most important is a false "couldn’t be loaded" line, shown while a newly followed game's first request is still loading.

## The requested checks

**A game's posts leaking into another selection: none.**
- **Collection:** `readCollection` keeps each game's items filtered by `steamAppId`, and builds the view only from the current `ids`. An unfollowed game drops out, and items come only from `fresh ∪ stale` within `ids`. The server stamps every item with the requested ID (`fetchSteamFeed(steamAppId)`), so the per-game filter can't misfile a post.
- **Single game:** `readGameFeed` reads `keptGames.get(current.steamAppId)` only.
- **Tests:** the M2.8d test that switches to Hades after Cyberpunk is unchanged and passes in the 270/270 run. It gets the panel, no Cyberpunk post and no notice.

**Stale qualification that never clears: none found.**
- **Partial response:** a stale game becomes fresh on the next response that answers for it, and leaves `stale`.
- **Request error:** `isRefetchError` clears on the next success.
- **Single game:** `staleSince` is `undefined` whenever `data.available`.
- **Harness:** readable → partial → all down → navigate away and back → recovery. The notice appears and clears at each step as expected.
- **Kept forever:** kept entries are never evicted, so they last for the tab's lifetime. That's why time-only stamps matter more now (nit 5).

**Writes during render: safe as built.**
- **Idempotent and monotonic:** `keep` writes only when `updatedAt` is newer, and only from data already in the query cache. A discarded or StrictMode-doubled render rewrites the same value.
- **Settles:** the harness measured 0 renders in 500 ms idle after the outage, and no console errors.
- **Client-only, by accident:** it's safe on the server only because nothing prefetches `getCollectionFeed` or `getSteamFeed` there. A future `HydrateClient` prefetch would fill a process-wide map shared across requests (nit 7).

**Notice wording, one game versus many:**

| Case | Notice |
|---|---|
| One stale of several | "Couldn't refresh Cyberpunk 2077 at 12:01 PM · showing its posts from 12:00 PM" ✓ |
| All stale, or the single-game page | "Couldn't refresh at 12:01 PM · showing posts from 12:00 PM" ✓ |
| Two or more stale of several | "Couldn't refresh 2 games at … · showing their posts from …". It doesn't say which games, though FeedGaps names up to two (nit 4). |
| A stale game whose kept list is empty, because it had no posts in the last response | "Couldn't refresh Hollow Knight … · showing its posts from …", with none on screen (simulated; nit 4) |
| Request failed while posts were kept | Names only the kept games. FeedGaps still lists the rest, without a second retry ✓ |

**Wishlist binding and the optimistic rollback**

At `2022e13`, the masthead showed `feedback.text` only while `feedback.target === saved`.
- **Rollback ordering:** this was correct for the rollback path. `backlog-provider` restores the cache with `setQueryData`, then rethrows, and TanStack delivers that change through `setTimeout(0)` (`systemSetTimeoutZero`). That's after the `catch` block's microtask. So for one render the error is hidden, then it shows. A stateful "retire on mismatch" would have killed the error before the rollback arrived.
- **Value binding revives an old error:** after a failed clear at $25, the card saves $15 and then $25 again. The masthead re-announces "Couldn’t clear target. Your $25.00 target is still saved." (harness, step 3).
- **The card's pill wasn't bound to anything:**
  - the masthead clears, and the card shows "Your target None" with a lime **Target saved.** pill (harness, step 5);
  - after a failed card save, the pill reads "Couldn’t save. Please try again.", whatever the masthead later saves.

At `9078c77`, both editors compare against `useLatestEdit(id)`, a per-game counter that each completed save (success or failure) advances through `recordEdit`.
- **Harness, same steps:**
  - the ABA case shows "Your $25.00 target is saved", with no revived error;
  - after a masthead clear, the card pill is empty;
  - the rollback error shows as soon as it's set, because it no longer waits for the cache.
- **Draft errors:** they carry `errorEdit` too, so a card save supersedes a failed masthead draft.
- **Tests:** the new e2e covers sequences A and B at 390 and 1440. C (ABA) and D (failed draft superseded) run at 1440 only (nit 9).

## BLOCKING FIXES

None at `9078c77`.

At `2022e13` I'd have blocked on this one item, and `9078c77` fixes it:

**Bind the card's save pill to the latest save, as the masthead's is.**
- **The scope gap:** astra's principle was "regardless of which editor performed the edit". The brief says "Any later edit supersedes it, whichever editor made it". Both held for the masthead's message only.
- **What it looked like:** the card's `.save-feedback` pill is styled as a confirmation, a lime pill (styles.css:489). It kept "Target saved." under "Your target None", or "Target cleared." under "$20.00".
- **Same class as astra's gate fail:** this is the defect astra failed the states gate on in M2.8d, and it occurs without any outage.

I found it on `2022e13` before I saw `9078c77`. The counter in `target-edits.ts` is a better fix than binding each editor to the value, because of the ABA case and the rollback timing.

## KEEP
- **Updates retention:**
  - module-scope kept posts per game, written only when newer;
  - the merge of fresh and kept posts within the current IDs;
  - FeedGaps limited to games with nothing to show;
  - the notice that names one stale game and gives the attempt time and the kept time;
  - `checked`, so a first load never shows the notice.
- **Updates tests:** the navigation test (Home and back during an outage), and the partial → recovery test that asserts the merge and then the clear.
- **Retries:** `aria-disabled` with guarded clicks, so focus stays; "Checking…" in place at the reserved width; one retry per page; none offline.
- **Wishlist feedback:**
  - the per-game save counter shared by both editors;
  - "Couldn’t clear target. Your $25.00 target is still saved.";
  - the card's "Target cleared." for a blank save;
  - `feedbackOnly` limited to outage and re-check, so an aged price keeps "No current price · check again";
  - the recovery MutationObserver test;
  - the 404 px phone masthead budget.
- **Everything in my M2.8d KEEP:**
  - the outage panel and No-signal ruler at the loading height (CLS 0);
  - `asOf` and `ownPosts`;
  - the timeline, radar, cells and centred mid-width compositions;
  - the pricing rules, type and palette.

## Status of the previous blocking fixes

**astra's (M2.8d)**

| # | Fix | Status | Evidence |
|---|---|---|---|
| 1 | Retire obsolete Wishlist feedback when the other editor changes the target | **Resolved at `9078c77`** (partly at `2022e13`) | **At `2022e13`:** every row of astra's table was met for the masthead, with e2e at 390 and 1440. The card's pill was still unbound, and the value binding revived an old error on ABA (harness). **At `9078c77`:** a per-game save counter governs both editors. The harness confirms both directions, the ABA case and immediate rollback errors. The e2e covers A and B at both widths, C and D at 1440. The card's blank save says "Target cleared." |

**My M2.8d review:** no blocking fixes.

**Earlier blocking fixes (M2.8 to M2.8c):** no regressions. `asOf`, `ownPosts`, the cells' CSS and the radar are untouched, and the masthead outage feedback rules still hold.

**My M2.8d nits**

| Nit | Status |
|---|---|
| 1 Retained posts don't survive navigation | **Resolved.** Module scope; e2e via Home and back; harness. |
| 2 Retention is all-or-nothing | **Resolved.** Kept per game, merged into partial responses, notice names the stale game, FeedGaps lists only games with nothing kept. Left: new nits 1 and 4. |
| 3 Retries lose focus; a failed retry is silent | **Mostly resolved.** Focus stays (harness). A failed retry is announced only if the minute changed: 0 status mutations in the same minute (nit 2). The busy look went with `disabled` (nit 3). |
| 4 "Try again" collision on a failed clear | **Resolved.** "Couldn’t clear target. Your $25.00 target is still saved." |
| 5 Feedback outranks the aged-price state | **Resolved.** `feedbackOnly` requires `unavailable \|\| busy`. |
| 6 FeedGaps says "Steam" for Riot games | Open (backlog-feed.tsx:548) |
| 7 Time-only timestamps | Open, and more pressing now (nit 5) |
| 8 Audit coverage | Open (still 124 captures) |
| 9 Clear target disabled offline for guests | Open (`disabled={saving \|\| offline}`) |
| 10 Carry-overs | Open (nit 10) |

**astra's M2.8d nits:** all open.
- 1 (timestamps across days): see nit 5.
- 2: Library at 1024 px.
- 3: audit capture of the kept feed.
- 4: touch drag on the cells.
- 5: CLS headroom; the peak is still 0.095.
- 6: saved Deals at 840 px.

## Nits (not blocking; most important first)

1. **A newly followed game is reported as failed while its first request is still loading.** This is new in this round.
   - **The cause:** `readCollection` with `data === undefined` returns `unavailable: ids.filter(id => !fresh.has(id) && !stale.includes(id))`, so every ID with nothing kept is listed. The kept posts make `posts` defined, so the page skips "Loading Steam news…" and renders FeedGaps. `refresh` is undefined until `checked`, so FeedGaps also gets its retry, which reads "Checking…".
   - **Measured** (harness): add Stardew Valley while on Updates. That's one click on the navbar's "+ Add game", and the new ID list is a new query key. 150 ms into a 1.5 s response, the page reads **"Steam news for Stardew Valley couldn’t be loaded. Checking…"** above the kept posts. The line goes when the response lands, so the list moves up by the note's height.
   - **Fix:** `unavailable: data ? ids.filter(…) : []`. If you want a hint, use "Loading news for Stardew Valley…" in the same slot.
   - **Test:** with kept posts, add a game, hold the new key's response, and assert no `role="note"`.
2. **A failed retry is still silent when it fails in the same minute,** which is most retries.
   - **The cause:** `clock()` has minute resolution, so "Couldn't refresh at 12:01 PM" doesn't change. The harness recorded **0** status mutations across a failed retry, with focus correctly kept.
   - **Fix:** make each attempt change the live text. One way is to show "Checking for new posts…" in the status while `isFetching`, then the result. Another is "Still couldn't refresh at 12:01 PM" when an attempt follows a failure.
   - **Test:** a MutationObserver over two failed retries in the same frozen minute.
3. **While checking, the retries look clickable.**
   - **The cause:** `aria-disabled` doesn't match `:disabled`. While the label reads "Checking…", `.action.secondary:hover:not(:disabled)`, `.action:active:not(:disabled)` (translateY 1px) and `cursor: pointer` all still apply. Before, the button was at 50% opacity.
   - **Fix:** `[aria-disabled="true"] { cursor: progress }`, and exclude it from the hover and active rules.
4. **The notice wording for two games, or for a game with no posts.**
   - **Two games:** "Couldn't refresh 2 games" doesn't say which. FeedGaps names up to two ("Hades and Hollow Knight"), so use the same rule. For three or more, add the read time to the stale games' pill `sr-only` text.
   - **A game with no posts:** a stale game whose kept list is `[]` gets "showing its posts" with none on screen. Say "Couldn't refresh Hollow Knight at 12:01 PM" alone in that case.
5. **Timestamps are still time-only,** and kept posts now last the tab's lifetime (my M2.8d nit 7, astra's nit 1).
   - **The risk:** a PWA left open overnight can say "showing posts from 3:05 PM" about yesterday.
   - **Same-minute pairs:** a refresh that fails in the same minute as the read gives "at 12:00 PM · showing its posts from 12:00 PM". The e2e itself asserts that string.
   - **Fix:** "Yesterday, 3:05 PM" or "Dec 12, 3:05 PM" off the current day. Drop the second time when the two match at minute resolution.
6. **Home and the navbar don't use the kept store.**
   - **What it causes:** during an outage, Home's What changed shows the raw unavailable response, and the navbar dot reads `feed.data.items` without the kept posts. Meanwhile Updates shows the kept posts and their "New" marks. The navbar comment says the dot and the page agree; here they don't.
   - **Fix:** export `readCollection`, and read from it in both places.
7. **Guard the render-phase write for the client.** Add `if (typeof window === "undefined") return;` in `keep`. Then a future server prefetch can't fill a module map shared by every request.
8. **The audit still doesn't capture any state this milestone changed.** It has 124 captures. Add:
   - the kept-posts notice at 1440 and 390, with a long title;
   - a partial merge;
   - the Wishlist failed clear;
   - offline Updates at 390.
9. **Wishlist leftovers:**
   - **Optimistic status:** while a signed-in save is in flight, the masthead's polite status announces the optimistic verdict, such as "Set a target when prices return" before "Couldn’t clear target…" (harness). Show "Clearing…" or "Saving…" there while `saving`.
   - **Error styling:** "Couldn’t save. Please try again." on a card uses the lime confirmation pill. `.save-feedback` has no error variant, and the same applies in Library.
   - **Test widths:** 9078c77's sequences C and D return early at 390.
10. **Carried over, still open:**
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

## Compared with the M2.8 third re-check

| Category | M2.8d | M2.8e (`9078c77`) | Why |
|---|---:|---:|---|
| 1 Value clarity | 9.6 | 9.6 | Unchanged |
| 2 Visual craft & identity | 9.7 | 9.7 | No visual changes |
| 3 Hierarchy | 9.5 | 9.5 | The notice now says which game is stale. Offsets: "2 games" unnamed; the false gap line during a load; the triple zero |
| 4 Interaction & motion | 9.6 | 9.6 | The two Wishlist editors no longer contradict each other, and retries keep focus. Offsets: the retries' busy look is gone (nit 3) |
| 5 Responsive | 9.6 | 9.6 | Unchanged. The longer notice isn't captured at 390 |
| 6 Accessibility | 9.5 | 9.5 | **Fixed:** focus kept. **Not fixed:** same-minute failed retries announce nothing, and an optimistic status is announced during saves |
| 7 Trust & honesty | 9.6 | 9.6 | Stale games named with both times, and a failed clear that says what still holds. Offsets: time-only stamps now last the tab's lifetime; "its posts" when there are none |
| 8 States & resilience | 9.5 | 9.6 | **Fixed:** kept posts survive Back and partial outages, and Wishlist results are bound across editors. **New:** a transient false gap line during a new ID list's first load (nit 1) |

**Bottom line.**
- **This round:** it did what I asked last time, and did it well. The per-game kept store is correct on all four points I was asked to check, and the tests pin both the merge and navigation.
- **Wishlist:** at `2022e13` the card side of astra's fix was missing, and I'd have capped on it. `9078c77`'s save counter fixes it more robustly than a value binding could.
- **My score:** M2.8 is above the floor at **9.6** for `9078c77`. Run the full suite on the tip before merging.
- **Before the merge, if time allows:** nit 1 (one line and a test) and nit 2 (a live-text change per attempt).
