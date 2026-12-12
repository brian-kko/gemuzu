# Review: `codex/ui-polish` (1ac199e), 2026-12-12

Reviewer: Claude (Opus), acting as UI/UX lead. The branch is one commit, "Polish Gemuzu navigation, mastheads and responsive workflows across all seven pages". It touches 22 files (+934 / −313) and is based on `adb2741`, the Library deck commit before PR #33 merged.

## Checks

| Check | Result |
| --- | --- |
| `pnpm typecheck` | pass |
| `pnpm --filter @acme/nextjs lint` | 6 problems, down from 10 (it fixes 4) |
| Full e2e, `pnpm --filter @acme/nextjs test:e2e` | 215/215 |
| Screenshots | 390 / 840 / 1024 / 1440 on Home, Deals, Library, Wishlist and Updates, plus the Library hover and the radar intro |

The engineering is clean. The problems are product and design decisions that go against things the owner has already decided.

## Verdict

**Don't merge as is.** About half of it is good and should land. The other half goes against owner decisions made this week, or against the COUNCIL hard constraints. I've carried the good half over to `polish/pages-2026-12-12` as separate changes, so this branch can be closed (or kept as reference) without losing that work.

## Good, carried over

1. **Fixes the known flake.** "deal controls change color instantly…" and "deal filter pickers…" now wait for deal cards before opening the store picker. This is the "All stores not found" failure that also failed on unmodified main.
2. **Lint cleanups.** The Deals hidden-owned effect gets real dependencies, the stale eslint-disable is removed, the test non-null assertion is gone, and the `afterEach` no longer pretends to be async.
3. **Updates.** The Patch notes / Events tab is kept in the URL (`?tab=events`), and back/forward restores it.
4. **Library empty state.** It names the search ("No completed games match “zzz”.") and offers **Search all statuses**.
5. **Patch reader.**
   - The loading and error states get the back link and an h1, instead of a bare line.
   - The proportion bar is hidden when only one kind of change exists.
   - The version isn't repeated when the title already contains it.
6. **Game page.** It says "Checking stores…" while the buy slot is still unknown, instead of a gap.
7. **Wording.** Uses "completed" instead of "finished", to match the **Completed** filter on Home and Library.
8. **Guest banner.** "Keep samples · keeping them removes example prices and targets." is accurate: `keepSamples()` strips the samples' `amountPaid` and `targetPrice`. That's a real honesty improvement over "keep the ones you own".
9. **Radar.**
   - "Biggest saving" becomes a link to that deal.
   - A **Highlighting {store} ×** chip appears while a sector is selected, so the selection is visible and can be undone.
   - The duplicate big "N beat Steam" number goes, since the page stat line already says it.
10. **Narrow widths.**
    - A 320px test checks there's no horizontal scroll.
    - The wordmark hides below 360px.

## Not carried over: these conflict with owner decisions or hard constraints

1. **The Library deck's hover is reworked.** The owner said today, after seeing a redesign, that they want the old deck's animation, sizing and tuck, "just enhanced" (PR #33). This branch changes all of it:
   - The lifted card loses its lime outline and ring.
   - The cards restack outward from the hovered one.
   - The hit areas now move with the cards. The fixed hit areas existed so that a lifted card can't cover its neighbours and the pointer never skips a card.
   - The touch first-tap-inspects behaviour that #33 shipped is removed.
2. **The page description is swapped out on hover.** Hovering a card hides the Library description and puts "Elden Ring · Unplayed" in its place. Heading copy that vanishes on hover reads as a glitch, and the title is already on the card art.
3. **Blurred image washes behind the deck.** Up to seven extra cover images are drawn with `filter: blur(32px) saturate(1.25)`. COUNCIL's hard constraints say no blur or filter effects, because the owner's GPU is disabled.
4. **The radar ripple is shrunk.** The owner asked that the across-screen ripple stays and replays on every refresh (2026-12-11). This branch clips it inside the scope circle and drops the second ring.
5. **The positioning copy goes generic.**
   - Home drops "checks prices from N stores, not just Steam", which is the PLAN §0 differentiator, in the normal state.
   - Library goes from "Every game you own, how far you've got, and what you paid at each store." to "Track your progress and purchases across stores."
   - Deals goes from "Compare PC game prices across Steam and other stores." to "Compare offers against Steam and filter by store."

   These are factual or positioning copy changes made without asking.
6. **The Wishlist repeats a fact.** The new dynamic description ("Helldivers 2 is closest to your target, $6.99 away.") says the same thing as the price watch beside it ("$6.99 above your target"). The rubric's hierarchy category asks for no repeated facts.
7. **The Wishlist price watch is harder to read.**
   - A hero-art wash sits behind the cells and lowers their contrast.
   - The target field becomes borderless "Edit target $ 25" text that doesn't read as an input.
8. **Phone filter chips become a 2×2 grid.** On Deals and Library the chips grow to 44px blocks: about 110px of controls before any content at 390px. The faded horizontal scroller was a deliberate, tested choice. (Not a hard no; I'd revisit it with real data.)

## Owner decisions this review relies on

- Library: keep the old tucked `CoverDeck`, enhanced (2026-12-12).
- Radar: the across-screen ripple stays and replays every refresh (2026-12-11).
- COUNCIL hard constraints: no blur or filter effects; transform/opacity motion only.
- PLAN §0: each screen should say why Gemuzu beats just using Steam.
