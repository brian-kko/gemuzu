# Opus review: milestone M2.7

SCORE: 9.6/10 (9.56 weighted, no gate fails)
Categories: 1 9.6 · 2 9.6 · 3 9.5 · 4 9.4 · 5 9.5 · 6 9.6 · 7 9.6 · 8 9.6

(Weighted: 1.44 + 1.92 + 1.425 + 0.94 + 0.95 + 0.96 + 0.96 + 0.96 = 9.555. Round 28 was 9.515.)

Reviewed `5bb6c41` (`main`, PR #25) against my round 28 (`e9b59e7`). Same method as round 28:
- the diff `e9b59e7..5bb6c41 -- apps packages`: deals/page.tsx, deals.css, styles.css, navbar.tsx (`BrandMark`), price-chart.tsx, icon.svg, manifest.ts, the PNG icons and `brand/`, plus the new and changed e2e assertions in smoke.spec.ts;
- the 2026-12-08 audit of this code (124 captures, 96 interaction checks, cheapshark-429 replay with 29 responses, 0 missing and 0 live);
- the captures for each step-1 item, cropped and re-read at 768 / 840 / 1024 / 1280 / 1440 and on phone, and the navbar mark at 3× in dark and light;
- the 16 px tab icon rasterised from `src/app/icon.svg` at 16 and 32 px, and `public/icons/icon-192.png`.

**Read 9.6 as "a notch above round 28", not a step change.** 9.555 sits on the rounding line. Two things moved it:
- The new cartridge mark makes the chrome say "games" in a way the old stacked bars never did.
- Two honesty nits closed: the "+N more" count and the chart's failure wording.

Nothing a player would hit as a defect is open. The remaining items are the two nits deliberately left (phone alert dot, shortcut hint), plus small spacing and wording carry-overs.

Gates: honesty P · a11y P · layout P · stability P · states P · touch P
- **honesty P:**
  - The strip's "+N more on Wishlist" now counts every hidden hit (`alerts.length - 2`, deals/page.tsx:216–217). A new e2e test feeds four hits at 840 and asserts two visible plus "+2 more on Wishlist".
  - The chart's failure status says whose history failed ("Gemuzu’s price history didn’t load", price-chart.tsx:1044). It no longer reads as contradicting the CheapShark low beside it.
  - No price claim changed. "Lowest ever · $6.99 over target" on Helldivers 2 is still the compared fixture's live-shaped read.
- **a11y P:**
  - 0 serious or critical axe findings across 124 captures, and heading structure passes.
  - 25/25 focus stops show an indicator.
  - Add game opens focused and closes on Escape (786 ms desktop, 784 ms phone).
  - `BrandMark` stays `aria-hidden`, and the "Wishlisted" chip is a link to /wishlist with the heart `aria-hidden`.
- **layout P:**
  - 0 overflow, 0 clipped text, 0 broken images and no chart collisions.
  - The strip still fits at 768 and 840: Helldivers 2's "$31.99 at Fanatical ↗" ends inside the strip.
- **stability P:**
  - Every `*-state-deals-compared` capture has CLS 0, and desktop-dark-dashboard is 0.002.
  - Worst CLS is still 0.091 (desktop empty Library, unchanged).
  - Console errors appear only in the simulated outage and offline captures.
- **states P:** unchanged from round 28. The outage, offline, empty and loading captures pass the same checks.
- **touch P:** 0 phone targets under 44 px. Tiny text is now 0 on every phone capture, because the 12 px badges cleared the metric.

## Round-28 nits: resolved / partial / not

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | "+N more on Wishlist" undercounts | **Resolved at 768–1023** | See below. The ≥1024 half is carried. |
| 2 | Strip meta truncates at split widths | **Partial** | Whole at 840, still cut at 768. |
| 3 | "♥ Wishlisted ▾" tight at ≥1280 | **Resolved** | See below. |
| 4 | Two wordings for one state on Deals | **Resolved** | See below. |
| 5 | "Price history unavailable" contradiction | **Resolved** | See below. |
| 6 | Phone bottom whitespace | **Resolved** | See below. My round-28 measurement was mostly a capture artefact. |
| 7 | 11 px phone nav badges | **Resolved** | See below. |
| 8 | Phone alert dot placement | Not done (as stated) | See below. |
| 9 | Shortcut discoverability ("?" hint) | Not done (as stated) | Category 4 stays at 9.4. |

**1. The "+N more" count.**
- **The fix.** `+{alerts.length - 2} more on` (deals/page.tsx:216–217).
- **The audit can't show it.** Its fixtures have two hits, so the tablet and split captures correctly show a bare "Wishlist" link. The new e2e test covers it ("the split-width wishlist strip counts every target hit it leaves out").
- **Still open.** `.strip-more` is shown only at 768–1023 (deals.css:1156–1172). At ≥1024 the strip shows three hits and names no fourth, and on phone it never names any. See nits.

**2. "over target".**
- **The fix.** `.replace(/ above your target$/, " over target")` (deals/page.tsx:274).
- **split-dark-state-deals-compared (840), y≈492:** "Lowest ever · $6.99 over target" is whole.
- **tablet-dark-state-deals-compared (768), y≈505:** it still reads "Lowest ever · $6.99 over…". The 768 half of the nit (drop the prefix or allow 2 lines) wasn't taken. This is a nit, not a blocker, because the price and store sit whole beside it.

**3. The ≥1280 actions column.**
- **The fix.** `120px minmax(0,1fr) 90px 142px 120px 232px` (deals.css:573).
- **desktop-dark-state-deals-compared, Helldivers 2 row:** "♥ Wishlisted ▾" sits in a ≈122 px button with about 10 px each side, against about 16 px around "Buy ↗".
- **desktop-1280-dark-state-deals-compared:** the same.
- **The Steam column:** "Steam $39.99" still fits the 142 px column.

**4. One word on Deals.**
- **The fix.** `.deals-page .collection-chip` now shows `chip-label-short` at every width (deals.css:1525–1532).
- **desktop-1280-dark-state-deals-compared:** the Hades deck card says "♥ Wishlisted" next to "I own this", and the ledger row says "♥ Wishlisted ▾".
- **Elsewhere:** other pages keep "On your wishlist". That's fine, because Deals is the only page that shows both forms.
- **Tests:** both e2e assertions moved to the link name "Wishlisted".

**5. The chart's failure status** now reads "Gemuzu’s price history didn’t load", and the e2e assertion was updated. It says whose snapshots failed, so "Lowest ever $17.99 (CheapShark)" beside it no longer reads as a contradiction.

**6. Phone bottom space.**
- **The fix.** `.page-shell { padding-bottom: 24px }` on phones (styles.css:2123–2127), down from `pb-16`. The body still reserves 56 px plus the safe area for the tab bar.
- **My round-28 measurement was mostly the capture.** `shoot()` grows the viewport to `scrollHeight` (audit.spec.ts:151–157), and `.page-shell` has `min-height: calc(100dvh - var(--nav-h))` (styles.css:179). The shell then stretches to the grown viewport and pushes the site footer out of frame.
- **What the captures show.** phone-dark-dashboard still shows about 128 px of blank above the tab bar (y≈1874–2002) and no footer. desktop-dark-dashboard has no footer either.
- **On a device.** The gap is now 24 px, then the footer ("Gemuzu · not affiliated…", "Prices in USD from CheapShark and Steam…").
- **Follow-up.** The audit needs a tooling fix (see nits), not the app.

**7. Phone nav badges** are 12 px (styles.css:2072) and still 16 px tall. In phone-dark-dashboard and phone-light-dashboard the "3" and "2" read cleanly in both themes, and tiny text is 0.

**8. The phone alert dot.** It is confirmed unchanged. In phone-dark-state-deals-compared the lime dot sits left of the heart and "2" sits right. phone-dark-dashboard has no dot because the replay is Steam-only and nothing meets a target at Steam, which is correct.

## The new mark: helps Visual craft & identity (2: 9.5 → 9.6)

**What changed.**
- The stacked-bars mark read as a generic list or analytics glyph. It could have fronted any productivity app, which is why I'd parked it as "slated for redesign".
- The cartridge with a "G" label is a game object, and gamers will read it as one:
  - the top grip ridges;
  - a label recess carrying the initial;
  - four edge contacts.
- It follows the owner's brand direction (game motifs lead) and gives the planned cartridge boot and launch motion a source to animate from.

**Navbar** (desktop-dark-dashboard and desktop-light-dashboard, 3× crops):
- The mark is lime from `currentColor`: the shell at .68 opacity and the label solid, with the "G" cut out to the page colour.
- On light it turns olive, and the label still separates from the shell.
- It stands about 19 px tall beside the 15 px caps of "GEMUZU", so it carries its weight without shouting.

**16 px tab icon** (`src/app/icon.svg`, rasterised at 16 and 32):
- Pixel-snapped on a 16 grid: grey shell, lime label with a hard-edged "G", three lime contacts.
- At 16 px it stays crisp and still reads as a cartridge. A soft-edged downscale of the navbar path wouldn't hold up like that.
- It is clearly not Steam's tab icon, which matters when both are open.

**App icons** (icon-192 viewed):
- The grey-shell, lime-label version on `#121411` matches the tab icon.
- The navbar uses the mono variant. Mono in UI chrome and two-tone in icons is the right split.
- Dropping the 16 px SVG from the manifest is correct: installs now get the drawn PNGs, not a 16-grid icon scaled up.

**What keeps it from more:**
- **The lockup is loose.** The cartridge spans x 7–25 of its 32-unit box, so about 5.7 px of empty viewBox sits on each side at 26 px. The CSS gap is 10 px (`gap-2.5`), but the optical gap to "GEMUZU" measures about 16 px (mark x≈142–157, wordmark from x≈172). The old bars filled their box, so this is new.
- **The "G" is close to its floor at 26 px:** about 6 px tall in the navbar. It is legible on a 1× capture and fine at 2×.

## What improved
- **The brand now says "games" at a glance.** Tab, navbar and home-screen icon share one cartridge, and it is the first visual in the app that couldn't belong to a spreadsheet.
- **The strip's count is now true.** At split widths "+2 more on Wishlist" means two, which matters for a strip whose whole job is "worth buying".
- **One word for one state on Deals.** "♥ Wishlisted" on the deck card and "♥ Wishlisted ▾" on the ledger row, with room to breathe at ≥1280.
- **The chart failure names its owner.** "Gemuzu’s price history didn’t load" beside a CheapShark low reads as two sources, one down.

## BLOCKING FIXES

None.

## KEEP
- **M2.7:**
  - the cartridge mark family: the mono `BrandMark` from `currentColor`, the pixel-snapped 16 px `icon.svg`, and the PNGs generated from `brand/` by `pnpm brand:icons`, with no SVG in the manifest's install icons;
  - "+N more" counting every hidden hit, and its e2e test;
  - "over target" in the strip;
  - "Wishlisted" everywhere on Deals;
  - the 232 / 142 px columns at ≥1280;
  - "Gemuzu’s price history didn’t load";
  - 12 px phone badges;
  - the 24 px phone bottom padding.
- **Round 28:**
  - target-hit-first ordering in the strip;
  - two fitted columns at 768–1023 with the overflow named, not scrolled;
  - "♥ Wishlisted ▾" / "In library ▾" on ledger rows with an unchanged accessible name;
  - the digest's "N more … on Updates".
- **Round 27 and earlier:**
  - Chart honesty: per-game "Previously recorded low … (CheapShark)" qualification, "Lowest ever" only with a current check, Retry history keeping the series, one automatic re-read per offer check, and required `allTimeLow.checkedAt`.
  - Deals: "Free" and "Get free", store-initial art, the filled lime bookmark, the "Stores · Steam" fallback pill, the announced next check.
  - Nav: the Wishlist badge counting games, plus its alert dot with an sr-only count; the Sign in menu closing on Escape and outside click.
  - Wishlist: "Save target" and the fast target-edit acknowledgement (26 ms desktop, 22 ms phone).
  - Home: "0 at Steam / other stores paused" and "Spent on unplayed".
  - Game detail: Read more, the outage illustration, and Launch only for owned Steam games.
  - Barlow Condensed and Plex Mono; the olive/lime palette and light theme; reduced motion; 44 px phone targets.

## Nitpicks (not blocking)
- **Tighten the lockup.**
  - The problem: about 16 px of optical gap between the cartridge and "GEMUZU" (desktop-dark-dashboard x≈157–172), against the 10 px the CSS asks for.
  - Fix: crop the mark's box to the cartridge at the same scale, e.g. `viewBox="6.5 4 19 24" width="15.5" height="19.5"` in `BrandMark`. `gap-2.5` then becomes the real gap.
  - Optional: icon-192/512 could take the cartridge about 10% larger. It fills roughly 40% of the tile's width.
- **Name the hidden hits at every width.**
  - The problem: at ≥1024 the strip shows three and never names a fourth (`.strip-more` is display:none outside 768–1023). On phone it names none.
  - Fix: render the count against what each width shows. At 768–1023 that is `alerts.length - 2`. At ≥1024 and on phone it is `alerts.length - 3`, shown only when > 0. Two spans toggled by the same media queries would do.
- **The 768 strip meta still truncates.**
  - The problem: "Lowest ever · $6.99 over…" (tablet-dark-state-deals-compared y≈505).
  - Fix: drop the "Lowest ever · " prefix when a target gap is present at 768–1023, or let the meta wrap to two lines. The 56 px row fits two 16 px lines.
- **"♥ Wishlisted ▾" is tight at 1024–1279.**
  - The problem: at 1024 (laptop-dark-state-deals-compared, Helldivers 2 row, x≈886–992, y≈1492–1536) the label leaves about 3 px each side in a ≈106 px button. That is the ≥1280 problem one breakpoint down.
  - Fix: at 1024–1279 use `120px minmax(0,1fr) 80px 108px 96px 224px`. The Steam column there holds only "$39.99".
- **The audit never pictures the footer**, and it overstates bottom whitespace (see item 6).
  - Fix, in `shoot()`, before growing the viewport: inject `.page-shell{min-height:<original viewport height − nav height>px}`. The shell then keeps its real-device floor, and the footer lands in frame.
- **Carried from round 28:**
  - The phone Wishlist alert dot sits left of the heart while the count sits right (phone-dark-state-deals-compared). Put both top-right: the dot at `top: 2px; left: calc(50% + 6px)` with the badge nudged right, or the dot as a ring on the badge itself.
  - Category 4: a "?" hint listing "/" and Esc would make shortcuts discoverable.
- **Slated for redesign, so no fixes spent here:**
  - the Home and Updates card decks;
  - the Wishlist chart masthead (the one-point instrument at 390 is still my priority there).
