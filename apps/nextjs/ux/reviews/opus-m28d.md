# Opus review: milestone M2.8 third re-check

SCORE: 9.6/10 (9.585 weighted, no gate fails)
Categories: 1 9.6 · 2 9.7 · 3 9.5 · 4 9.6 · 5 9.6 · 6 9.5 · 7 9.6 · 8 9.5

(Weighted: 1.44 + 1.94 + 1.425 + 0.96 + 0.96 + 0.95 + 0.96 + 0.95 = 9.585. M2.8c was 9.595, M2.8b 9.44, M2.8 9.445.)

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:** No pricing logic changed. The phone key "Saved vs Steam: $20.00" comes from `compareToSteam` on a live offer and a fresh Steam price (target-cells.tsx:194). Outage lines make no price claim. "Showing posts from 12:00 PM" uses the read time of the last *usable* response, not of the failed one (e2e checks the `datetime`).
- **a11y P:** 0 serious or critical axe findings in 124 captures, and 25/25 focus stops show an indicator. The Wishlist mutation result uses the existing `role="status"` with `aria-live="polite"` (e2e at 390 and 1440). One new focus regression is below the gate (nit 3).
- **layout P:** 0 overflow, 0 clipped text, 0 price-watch label overlaps. The retry reserves its width (`min-inline-size` 7rem on the panel button, 5rem on text links), so "Checking…" doesn't move it: the e2e asserts an identical bounding box.
- **stability P:** Peak CLS is still 0.095 (laptop-dark-game-outside-collection). The Updates outage frames stay at 0 and 0. Console errors appear only in simulated outage and offline captures. 29 responses replayed, 0 missing, 0 live.
- **states P:**
  - A failed clear during a price outage says so, and keeps the saved target and Clear target.
  - An all-unavailable 200 keeps the Updates feed and timeline, with the refresh notice.
  - A first-load outage still gets the designed panel.
  - Offline shows no retries.
- **touch P:** 0 phone targets under 44 px. The coarse-pointer 44 px rule still covers the panel's Try again and the notice's link. The FeedGaps link sits in running text and gets 13 px block padding from `p .text-link`.

**What I reviewed:** `feat/m28-fixes` at `f75d2ea`, against my M2.8c review (`opus-m28c.md`) and astra's (`astra-m28c.md`). I did not read any M2.8d review by astra.
- **The diff:** `ba25d6e..feat/m28-fixes -- apps packages` (8 files, +801 / −43). I read in full:
  - `updates/page.tsx`;
  - the `target-cells.tsx` status logic and save handler;
  - the `FeedUnavailable` and `FeedGaps` changes;
  - both new specs, `m28c-updates.spec.ts` and `m28c-cells.spec.ts`;
  - for context: `useCollectionFeed`, the navbar's feed, `fetchCollectionFeed`, `fetchSteamFeed`, `readJson`, `useWishlistPrices` and `priceState`.
- **The audit of this build:** it ran at 04:20–04:25, after `f75d2ea` at 04:17. I looked at:
  - the Wishlist outage frames (desktop and phone);
  - the phone price watch, dark and light, with the key enlarged 2×;
  - the phone offline Wishlist;
  - Updates loaded (desktop, split, phone) and Updates outage (desktop, phone).
- **Chromium harness:** a scratch page with:
  - `useUsableResponse` copied verbatim;
  - React 19.1.4 and TanStack Query 5.90.8 from the repo, under StrictMode;
  - the collection's real options (staleTime 5 min, `retry: 1`, `retryDelay: 1500`);
  - a second observer on the same key, standing in for the navbar.

  A second scratch page measured where focus goes when a focused retry becomes `disabled`.
- **Lint:** `eslint` on the three changed source files is clean.

**Verdict: both of astra's blocking fixes landed with tests that reproduce astra's own scenarios. I found no correctness bug in the three places I was asked to check.**
- The retained feed never shows one game's posts under another.
- It never shows a notice during a first load.
- Its render-phase updates settle in one extra render.

The new logic does less than astra's spec in two ways:
- **It lives in page state.** Navigating away and back during an outage loses it. That includes the obvious path of opening a retained post and pressing Back.
- **It is all-or-nothing per response.** Any partial response drops the games that were readable a moment ago. Anyone who follows a Riot game always gets a partial response during a Steam outage.

Both gaps fall back to the honest, designed outage states, so I don't block on them. They are the first thing I'd fix before merging: one small change and one test. The rest are copy and focus nits.

## The three requested checks

**Stale posts under the wrong game: none.**
- **Game feed:** retained responses are keyed by `steamAppId`. On a key change, TanStack's observer returns the new key's data, or `undefined`, in the same render, so `usableGame` can never be another game's response.
- **Collection:** keyed by the joined followed IDs. A reorder or an added game gives a new key with nothing retained, so it shows the loading line, never someone else's posts.
- **Test:** the e2e switches to Hades after Cyberpunk recovers. It gets the outage panel with no Cyberpunk post, no blip and no notice.

**A notice while loading: none.**
- **First load:** `refreshFailed` needs `isRefetchError` or a defined but unusable `data`, and a first load has neither. Switching to an uncached game shows "Loading Steam news…" with no notice.
- **During a retry:** while an unusable response is being retried, the notice stays and its link reads "Checking…". That's accurate, because the last response did fail.
- **Retried terminal outage:** `loading = isPending && !isFetched`, so it keeps the panel, now with a disabled "Checking…". The e2e asserts the same bounding box, no "Loading Steam news…", and the ruler still says "Waiting for Steam".

**setState during render: terminates.**
- **`useUsableResponse`:** it writes once per new `(data, updatedAt)`, and on the next render `previous.data === data && previous.updatedAt === updatedAt` returns early. `useCollectionFeed` has no `select`, so `data` is TanStack's stable reference. The harness measured 7 renders after the outage under StrictMode, still 7 after 500 ms idle, and no console errors.
- **`TargetCells`:** its two branches can't both hold. `feedbackOnly` needs `!liveOffer`, while retiring needs `liveOffer` and `outageFeedbackGame === id`. Each branch flips its own guard, so there is at most one extra render. The retire branch runs during render, so React discards that render before commit, and the old result is never painted or announced. The e2e confirms this with a MutationObserver.

## What changed, area by area

**Wishlist** (desktop-dark-state-outage-wishlist, phone-dark-state-outage-wishlist, phone dark and light price watch, phone-dark-state-offline-wishlist)
- **Status logic:** `saveStatus` is no longer suppressed by `unavailable` or `busy`. The mutation result outranks the passive outage line in the same `role="status"` ("feedbackOnly").
- **Failed clear:** it says "Couldn’t clear target. Try again." The draft error is reserved for failed draft saves, so a failed clear always reaches the status.
- **Recovery:** a successful clear says "Target cleared." When a live price returns, the result is retired quietly. The e2e records every live-region text change across the recovery and finds neither result repeated.
- **Offline:** Clear target is disabled (e2e). The phone masthead stays ≤ 404 px with the error line wrapped (e2e).
- **Phone key:** it now reads "Saved vs Steam: $20.00" with the 10 px swatch, matching the desktop legend. It's neutral across themes: in light theme the swatch is olive, and the copy no longer says "Lime".

**Updates** (desktop-dark-state-outage-updates, phone-dark-state-outage-updates, desktop/split/phone loaded)
- **Retention:** the page keeps the last usable response and its read time, per game and per followed-ID list. An `available: false` game, or a collection where every followed ID is unavailable, keeps:
  - the posts and the timeline;
  - the tab and the community filter;
  - the notice "Couldn't refresh · showing posts from 12:00 PM · Try again".
- **Tests:** they cover both routes, readable → unavailable → recovered, including a previously unavailable ID (Hades).
- **Masthead:** "No signal / Waiting for Steam". The panel alone says "Steam news didn't load.", so my M2.8c nit 3 is fixed.
- **Retries:**
  - **Labels:** all three retries now read "Checking…" and are disabled while the query fetches.
  - **No flash:** the panel no longer collapses to a loading line.
  - **One retry:** the FeedGaps retry gives way to the notice, so there's still only one.
  - **Offline:** no retry sits beside cached posts (e2e for both the partial and the retained case).
- **Loaded frames:** unchanged, with no regression.

## BLOCKING FIXES

None.

**Why not blocking:** nits 1 and 2 are the remaining half of astra's fix 2, and I weighed them as blocking.
- **For blocking:** the symptom matches the one astra blocked on, posts you were reading replaced by the outage panel.
- **Against blocking:**
  - The common case is now handled and tested: an all-Steam collection or a single game, losing Steam while you're on the page.
  - What remains needs an outage and a navigation, or a mixed response.
  - Every path ends on the designed, honest panel or the FeedGaps line, each with a working retry.
  - Last round I treated the broader version of this issue as a nit, so blocking on a narrower part now would be inconsistent.

I'd still do both before merging. Together they're about 30 lines and two tests.

## KEEP
- **Wishlist feedback:**
  - the mutation result outranks the passive outage line in the one status;
  - "Couldn’t clear target…" keeps the target marker and Clear target;
  - "Target cleared.";
  - retiring the result during render, so it is never announced twice;
  - the MutationObserver test;
  - Clear target disabled offline;
  - the 404 px phone masthead budget with the error line.
- **Phone key:** "Saved vs Steam: $X", tied to the desktop legend by the `savedVsSteam` constant.
- **Updates retention:**
  - keyed per game and per followed-ID list, with the last usable read time;
  - `refreshFailed` covers both rejected and unusable responses;
  - `loading` excludes fetched queries, so retries never flash the loading line;
  - the three m28c Updates tests: collection, game with community filter, terminal retry.
- **Updates copy:**
  - "Waiting for Steam" in the instrument and "Steam news didn't load." in the panel;
  - "Checking…" in place at a reserved width;
  - no retries offline;
  - exactly one retry on the page.
- **Everything in my M2.8c KEEP:**
  - the house outage panel and No-signal ruler at the loading height (CLS 0);
  - one clock (`asOf`) and one unread rule (`ownPosts` over the same 24 IDs);
  - timeline hover intent, SVG chevrons and the resting ring;
  - the radar intro tied to `hud-lock-in.finished`, and menus that consume their Escape;
  - the opacity-only cells and the ≤ 40-cell rounding;
  - the centred compositions at 640–899 px;
  - the pricing honesty rules, the type and the palette.

## Status of the previous blocking fixes

**astra's (M2.8c)**

| # | Fix | Status | Evidence |
|---|---|---|---|
| 1 | Restore feedback when clearing a Wishlist target during a price outage | **Resolved** | **States:** the failed clear says "Couldn’t clear target. Try again." and keeps the $25.00 marker and Clear target; the successful retry says "Target cleared." while the outage lasts. **Recovery:** the result retires without being repeated. **Tests:** offline disables Clear target; all of it is in e2e at 390 and 1440 with a signed-in fixture and a rejected `upsertBacklogItem`. **Left over:** two copy and status nits (4 and 5). |
| 2 | Keep readable Updates through actual upstream news failures | **Mostly resolved** | **Met, each with an e2e:** every row of astra's table (first-load outage, `available: false` game, all-unavailable collection, genuinely empty success, recovery), no posts from another game, offline retries suppressed. **Not met:** "for the same query identity". The kept response lives in `UpdatesPage` state, while the query lives app-wide (the navbar and Home share it). Navigating away and back loses it (measured; nit 1). It is also whole-response, so a partial response drops the readable games (nit 2). |

**Earlier blocking fixes (M2.8 re-check):** no regressions.
- **Updates refetch (astra 1 and my 1):** now covered by the fix above, with the same two gaps.
- **Clock and unread rule (astra 2 and 3):** `asOf` and `ownPosts` are untouched, and their tests pass.
- **Cells (astra 4):** the cells' CSS is untouched.
- **Radar (my 2):** the radar is untouched.

**My M2.8c review:** no blocking fixes.

**My M2.8c nits**

| Nit | Status |
|---|---|
| 1 A Steam outage arriving as a 200 replaces the feed | **Mostly resolved.** Whole-response retention while on the page; navigation and partial responses still drop posts (nits 1–2) |
| 2 Try again gives no feedback | **Mostly resolved.** "Checking…" disabled in place; the panel and ruler don't flash. Left: `disabled` drops focus, and a failed retry announces nothing (nit 3) |
| 3 "Steam news didn't load" said twice | **Resolved** ("Waiting for Steam") |
| 4 "Lime:" wrong in light theme | **Resolved** ("Saved vs Steam: $20.00") |
| 5 Saved-fallback blank band at 768–840 | Open |
| 6 768 strip line starts with "·" | Open |
| 7 One Escape can do nothing | Open |
| 8 Audit coverage | Open (still 124 captures; nit 8) |
| 9 Phone offline Wishlist empty row | Open (about 50 px under "You’re offline. Reconnect to check prices.") |
| 10 Phone key hidden by a dated low | Unchanged, still acceptable |
| 11 Carry-overs | Open (nit 10) |
| 12 Stale `hud-radar.css` comment | Open ("It shows from 900px", line 2) |

**astra's M2.8c nits:**
- 1 (Library at 1024 px): open.
- 2 (phone key copy): **resolved**.
- 3 (qualify older retained timestamps): open (nit 7).
- 4 (touch drag in the cells test): open.
- 5 (CLS headroom): open, peak 0.095.

## Nits (not blocking; most important first)

1. **Retained posts don't survive navigation.**
   - **The cause:** `useUsableResponse` keeps its map in `UpdatesPage` state. The collection query is app-wide, because the navbar (navbar.tsx:110) and Home's What changed observe the same key, and Next doesn't preserve the page's state on Back (`Activity` is only used with `cacheComponents`).
   - **Measured with the shipped hook and the real query options:**

     | Step | Updates shows |
     |---|---|
     | Load, usable | posts |
     | Refetch → 200, every ID unavailable, on the page | posts + "Couldn't refresh" ✓ |
     | Navigate away and back; the cache holds the unusable 200 | **"Steam news didn't load."** |
     | Recover; on another page the navbar's refetch hits the outage; open Updates | **"Steam news didn't load."** |

     The first failing path is the natural one: open a retained post with "Read patch notes", then press "Back to Updates". During an outage the patch reader usually can't load either, because `loadPatch` calls the same Steam news API and returns `SERVICE_UNAVAILABLE`. So the player loses both pages.
   - **Fix:** move the store out of component state into a module-level `Map<string, { data, updatedAt }>` keyed by the query hash. Write it from a `useEffect`, or from TanStack's `queryCache.subscribe` on `updated` events with a usable result, and read it during render. Home's What changed can then use the same store.
   - **Test:** retained notice → "Read patch notes" → "Back to Updates" → the same post, blip and notice.
2. **Retention is all-or-nothing, so partial responses still drop readable games.**
   - **The cause:** `usableCollection` accepts any response where one followed ID is readable, and that response replaces everything kept. Partial responses are common during a Steam outage:
     - **A Riot game:** anyone who follows one (the Wishlist explicitly supports this) gets it readable while Steam is down. Their Steam posts vanish behind "Steam news for 5 games couldn’t be loaded", and retention never engages.
     - **The server cache:** `readJson` caches each `GetNewsForApp` URL for 5 minutes, and the single-game feed and patch reader refresh those entries at different times. A game you opened recently answers while the rest fail.
   - **Pinned by a test:** m28c-updates.spec.ts:245 asserts that Cyberpunk's readable post disappears when a recovery response marks it unavailable.
   - **Fix:** keep the last readable items per ID, `{ items, at }`. When a response marks a previously readable ID unavailable, merge that ID's kept items back in. The notice should name what's stale: "Couldn't refresh Hades · showing its posts from 3:05 PM · Try again", or "Couldn't refresh 3 games…". FeedGaps should list only IDs with nothing kept.
   - **Test:** two games readable → a response with one unavailable → both posts stay, with one notice naming the stale game.
3. **The retries lose focus, and a failed retry is silent to screen readers.**
   - **Focus:** `disabled` on a focused button sends focus to `<body>` in Chromium. I measured it both while checking and after a failed retry. Tab still continues from the button's position, because Chromium keeps the focus starting point, but the focus ring disappears and a screen reader announces nothing.
   - **Live regions:** after a failed retry the notice's `role="status"` text is identical ("Couldn't refresh · showing posts from 12:00 PM"). The panel's `role="alert"` text is also unchanged. So nothing is re-announced.
   - **Fix:**
     - Use `aria-disabled="true"` and ignore clicks while `isFetching`. That keeps focus, and the name change to "Checking…" is read out.
     - After a failed attempt, add its time: "Couldn't refresh at 3:07 PM · showing posts from 3:05 PM".
     - While checking, use `cursor: progress` instead of `.action`'s `not-allowed`.
4. **"Couldn’t clear target. Try again." sits near a "Try again" that does something else.**
   - **The collision:** the page's only button named Try again is in the summary row (desktop x≈1274, y≈413; phone y≈625), and it re-checks prices. A player who follows the copy re-checks prices, the error quietly retires when prices return, and the target is still set.
   - **Lost reassurance:** the line also drops the reassurance the passive state gave.
   - **Fix:** "Couldn’t clear target. Your $25.00 target is still saved." Clear target, right below, is the retry.
5. **Feedback outranks the aged-price state, not just the outage.**
   - **The cause:** `feedbackOnly = saveStatus !== undefined && !liveOffer`. When a live price ages out after a save, `checkedPrice` returns `undefined` while `unavailable` is false.
   - **The result:** the status reads "Target saved." alone, where M2.8c read "Target saved. No current price · check again". Because `role="status"` is atomic, "Target saved." is also read out a second time.
   - **Fix:** `feedbackOnly = saveStatus !== undefined && (unavailable || busy)`; otherwise keep the M2.8c prefix form.
6. **FeedGaps names Steam for Riot games.** "Steam news for VALORANT couldn’t be loaded." (backlog-feed.tsx:545). This predates M2.8.
   - **Fix:** say "News for …", or pick the source per ID with `isRiotGame`.
7. **Retained timestamps are a time only** (astra's M2.8c nit 3). After a tab is left open overnight, "showing posts from 3:05 PM" overstates freshness.
   - **Fix:** use "Yesterday, 3:05 PM" or "Dec 12, 3:05 PM" when the read isn't from today.
8. **The audit doesn't capture any state this round changed.** It still has 124 captures, so I judged these from the e2e tests and code only.
   - **Add:**
     - the retained notice at 1440 and 390;
     - the panel's "Checking…";
     - the Wishlist failed clear at 1440 and 390;
     - `desktop-dark-state-offline-updates`, `phone-dark-state-offline-updates` and `split-dark-state-outage-updates`.
9. **Clear target is disabled offline even for guests,** whose saves are local and would succeed (phone-dark-state-offline-wishlist), and the cards' Edit target stays enabled beside it. This predates the round.
   - **Fix:** disable it only for signed-in users.
10. **Carried over, still open:**
    - **Deals:** the saved-fallback band; "Epic Games / Store" wraps; the 768 px strip's "·" line start; the Escape edge case.
    - **Updates:** the zero said three times (eyebrow, legend, rail).
    - **Radar and timeline:** tablet radar touch sizes; the sector button's name flips with state; radar Down vs timeline Up; the timeline's 9 px "+n".
    - **Naming:** two controls named "Target price".
    - **Home:** "Nothing else in the last 30 days" (page.tsx:244).
    - **Performance:** peak CLS 0.095; the ripple's radial-gradient raster.
    - **astra's:** Library at 1024 px; the touch-drag test.
    - **M2.7:** the phone alert dot; "+N more" only at 768–1023; no "?" sheet; the audit footer.
    - **Code:** the stale `hud-radar.css` comment.

## Compared with the M2.8 second re-check

| Category | M2.8c | M2.8d | Why |
|---|---:|---:|---|
| 1 Value clarity | 9.6 | 9.6 | Unchanged. The phone key now names the saving the same way the desktop legend does. |
| 2 Visual craft & identity | 9.7 | 9.7 | No visual changes beyond copy; the redesign stands. |
| 3 Hierarchy | 9.5 | 9.5 | The outage instrument and panel now say different things. Offsets: the triple zero on Updates and the "Try again" collision on the Wishlist. |
| 4 Interaction & motion | 9.6 | 9.6 | Every retry acknowledges in place at a fixed width, and the Wishlist clear always answers. Offsets: focus dropped on disable, the arrow-key mismatch, the Escape edge case. |
| 5 Responsive | 9.6 | 9.6 | The phone error line fits the 404 px masthead, and the phone key is theme-neutral. Tablet radar sizes and the saved band remain. |
| 6 Accessibility | 9.6 | 9.5 | Correct live regions for the new feedback. New: a focused retry is disabled out from under the keyboard, and failed retries re-announce nothing (nit 3). |
| 7 Trust & honesty | 9.6 | 9.6 | "Showing posts from" uses the last usable read time, and the Wishlist says what happened to your target. Offsets: FeedGaps says "Steam" for Riot games, and timestamps are time-only. |
| 8 States & resilience | 9.5 | 9.5 | **Fixed:** the Wishlist mutation feedback; retention through the common outage; retries that don't flash; no retries offline. I missed the Wishlist regression last round; astra caught it. **Holding it at 9.5:** retention that doesn't survive Back and doesn't cover partial outages (nits 1–2). |

**Bottom line.**
- **The fixes:** this round fixed what astra blocked on, without regressions. The tests are well aimed: real 200-with-unavailable payloads, a held response to observe "Checking…", a MutationObserver on the live region, and a bounding-box check on the retry.
- **The logic I was asked to check is correct.** It doesn't leak posts across games, doesn't show a notice while loading, and doesn't loop.
- **The gaps:** retention covers less than astra's spec. It's page-scoped instead of query-scoped, and it's whole-response instead of per game.
- **My score:** M2.8 stays above the floor at 9.6. I'd merge after nits 1–4, which are small.
- **Next pass:** a module-level per-ID store with one navigation test and one partial-response test, then `aria-disabled` and the corrected clear-failure copy.
