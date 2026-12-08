# Review of Gemini's design outputs (2026-12-06 batch)

Reviewed 2026-12-08 by Claude: `docs/masthead-directions.md`,
`docs/interactivity-ideas.md`, `docs/ui-ux-craft-research.md`, and the SVG
sketches in `apps/nextjs/ux/handoff/gemini/{logo,mastheads,interactivity}/`.
I checked claims against the current code (`main` plus PR #23) and rendered
every sketch.

## Overall

The outputs are useful as a design brief. The thinking is strong: one job per
page, cards only on Library, and an honest outage state for every new
widget. Gemini also treats "never fake a low or a saving" as a design
constraint, not an afterthought. Weaknesses:

- **Some evidence is stale or comes from the environment.** Gemini browsed
  :3100 while CheapShark was rate-limited and no database was running.
  - Since then the following have shipped: "Read more", "Save target", Track
    closing on Escape, and light `--subtle` contrast.
  - Several "missing" things already exist: "I own this" has Undo,
    `tabular-nums` is used in 6 stylesheets, and Updates has "Mark all as
    read".
  - The "stuck on Loading price history >8 s" observation probably comes from
    the database-less server. I couldn't reproduce it (:3100 is down now).
- **Some proposals repeat information the page already shows.** That is the
  problem the owner raised about the decks.
- **Mock copy mixes in designer notes.** For example "Click any store bar to
  filter · Steam-only fallback hides scorebars cleanly" sits in the Deals
  header. Don't ship it.

## Logo

Rendered: `apps/nextjs/ux/handoff/gemini/logo/comparison.png`.

| Direction | Verdict |
|---|---|
| 01 cartridge-drop (Gemini's pick) | Right idea, wrong read. At 16–32 px, an arrow pointing down into a box with a bar under it is the universal **download** icon. Players will see "download", not "cartridge". Worth a revision: grip ridges or a top notch, a label window, connector pins at the bottom, and the arrow replaced by a small price tick or a G on the label. |
| 02 gem-reticle | Ties to the **Gem**uzu name and is distinctive at large sizes. At 16 px it becomes an indistinct hexagon, and the side pips look like an eye. |
| 03 tag-g | Most legible at every size and most ownable as a lettermark. Least "game". |
| 04 dpad-target | Reads as "gaming" instantly and survives 16 px, but it's the most generic: many gaming sites use a d-pad. |

**Recommendation:** ask Gemini for a 01 revision that reads unmistakably as a
cartridge (see above), with 04 as the fallback. 03 is the safe choice if
small-size legibility matters most.

## Mastheads

| Page | Gemini | My view |
|---|---|---|
| Home | Replace the deck with a Collection HUD (backlog bar, Price watch tile, Patch digest tile) | **Modify.** Home already has a metrics rail and Price watch and What changed sections. The HUD tiles repeat them ("1 ready to buy" is Price watch). Either merge the HUD into the existing metrics rail (replace it, don't add to it) or give Home no masthead visual. The backlog balance bar is the one new idea worth keeping. |
| Deals | Replace Price Radar with a Store Scoreboard (top 4 stores beating Steam, as filter buttons) | **Accept.** It stays visible below 900 px, doubles as a store filter, and has a clean Steam-only state. Caveats: the counts change as Load more adds batches, so label them "in these N results". Drop the "biggest saving" footer if the featured deal already shows it. |
| Library | Keep the deck (exclusive) | **Accept.** Matches the owner's call. |
| Wishlist | Replace the chart with Alt A, a price-space gauge ($0 → target → now → Steam), or Alt B, a readiness summary | **Alt B, slimmed.** Alt A is the per-card `PriceTrack` made bigger, which repeats the cards below, as the decks did. Alt B answers the page-level question ("is anything worth buying now?"): keep its readiness bar and counts and drop the top-3 list, which repeats the cards. The drag-to-set target (idea #5) belongs on the card's track, where targets are edited. |
| Updates | No visual; move Mark all as read up | **Accept.** |
| Game | Keep the hero | **Accept.** Read more has already shipped. |

The owner disliked the current Wishlist chart. Under this plan it goes away
as a masthead. The price-history work stays useful on the game page, where
one game's history belongs.

## Interactivity: Gemini's top 5, re-ranked

1. **Cartridge launch dock (#1).** Small effort, and the owner already named
   the cartridge for launching. Reuse the hidden boot-intro art. Open
   question: should it offer "Mark as playing?" Status must stay
   user-confirmed.
2. **Play-next matchmaker (#2).** High value, and it fits PLAN §0 (Steam
   doesn't know what you paid or what you own elsewhere). Watch the tone:
   "highest-spend unplayed title" can read as guilt; prefer neutral reasons.
   Genres need exposing from Steam metadata.
3. **Drag-to-set target (#5).** Good, but build it into the card's
   `PriceTrack` and the target editor with steppers and an explicit Save. Not
   as a masthead.
4. **Patch topic chips (#11).** Useful, but keyword tagging will mislabel
   patches. Ship with "General" as the default and only a few
   high-confidence topics.
5. **Deal rarity tiers (#4). Lower priority than Gemini ranks it.**
   "LEGENDARY / EPIC / RARE" risks the hype the rubric warns about ("gamers
   distrust pages that oversell deals"). "RARE · beats Steam" would also fire
   for a $0.01 saving. If it's built: thresholds in dollars, restrained names,
   and the outage guard Gemini already specifies.

Worth doing later: the checkout loadout (#12, strongly §0: a cross-store
total against Steam) and the wishlist pruner (#10). Hold XP, ranks, badges
and quests (#3, #6, #7) until the core is done; they're the most likely to
feel gimmicky. Steam profile import (#9) is the biggest conversion lever but
is M3 scope (prompt 2, not run yet).

## Craft research

Mostly general advice we already follow. Actionable items:

- Focus rings over bright key art: check them on the game hero and Play next.
- 44 px targets on narrow viewports regardless of pointer type. The audit's
  phone gate passes, but it measures at 390 px with touch emulation only.
- Container queries for cards shared across pages: a refactor, not urgent.

## Suggested next steps for the owner

1. Pick a logo path: a 01 revision (recommended), 04, or 03.
2. Approve the masthead plan with the modifications above, especially Home
   (merge or none) and Wishlist (Alt B slimmed).
3. Pick the first interactivity build. I suggest the cartridge launch dock,
   then the matchmaker.
