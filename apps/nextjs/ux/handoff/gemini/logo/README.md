# Gemuzu Logo Exploration (4 Directions)

Replaces the current three-bar `BrandMark` ([`navbar.tsx`](../../../../src/components/navbar.tsx) and [`icon.svg`](../../../../src/app/icon.svg)) with a video-game-native mark grounded in the Gemuzu palette (`#121411` dark, `#f4f3ed` light, `#c8ed78` lime, `#3c5e16` olive, `#b6bcad` / `#596150` muted) and `Barlow Condensed` bold uppercase wordmark (`GEMUZU`).

Each folder provides:
- `mark-dark.svg` — `viewBox="0 0 32 32"`, lime `#c8ed78` on dark `#121411` (`rx="7"` tile)
- `mark-light.svg` — `viewBox="0 0 32 32"`, olive `#3c5e16` on paper `#f4f3ed` (`rx="7"` tile)
- `mark-mono.svg` — `viewBox="0 0 32 32"`, transparent single-colour (`currentColor`) for inline `BrandMark`
- `mark-16.svg` — `viewBox="0 0 16 16"`, simplified pixel-snapped favicon
- `app-icon-512.svg` — `viewBox="0 0 512 512"`, rounded-square (`rx="112"`) app icon with safe-zone margin (`12×` centered at `64, 64`)
- `lockup-dark.svg` & `lockup-light.svg` — horizontal mark + `GEMUZU` wordmark lockup

---

## Comparison & Recommendation

| Direction | Core Motif | Price / Value Cue | 16×16 Readability | Circular Crop Fit | Ties to Existing Art |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`01-cartridge-drop`** *(Recommended)* | Retro game cartridge + slot bar | Downward price-drop / insertion arrow | High (top notch removed, bolder arrow) | Safe (`y: 5–27`, `x: 7.5–25`) | Direct match with `cartridge.svg`, `empty-library.svg`, `BootIntro` |
| **`02-gem-reticle`** *(Runner-up)* | Faceted RPG loot crystal (`Gem`uzu) | Horizontal HUD price-target crosshair + core | High (ticks merged into bold hex ring + core) | Excellent (`r <= 12.5` except `3.5–28.5` side pips) | Complements `empty-wishlist.svg` target reticle |
| **`03-tag-g`** | Industrial `G` monogram as hang-tag | Price-tag chamfer + grommet hole + angled step | High (step bevel softened, bold counter) | Safe (`x: 6–26`, `y: 5–27`, `rx=2`) | Echoes `empty-wishlist.svg` tag & `Barlow Condensed` |
| **`04-dpad-target`** | Controller D-pad (`+`) | Center price-target bullseye ring | Highest (4 directional triangles omitted at 16 px) | Excellent (cross sits well inside `r=12`) | Universal gaming badge |

### Recommendation: `01-cartridge-drop`

**`01-cartridge-drop`** is the strongest fit for Gemuzu as a unified product:

1. **Bridges both core jobs in one silhouette:** A PC player immediately reads the notched shell as a game (backlog & launching), while the bright lime downward arrow inside the label reads simultaneously as *"price dropped — worth buying"* and *"insert cartridge to play."*
2. **Cohesive with existing site art:** `apps/nextjs/public/art/` and `BootIntro` already use retro-industrial cartridges for empty states and loading (`empty-library.svg`, `empty-deals.svg`, `cartridge.svg`). Using `01-cartridge-drop` turns that visual language into the brand anchor while avoiding playing cards (reserved for Library).
3. **Strong mono & launch animation:** In single-colour `currentColor`, the `evenodd` cartridge wall (`opacity="0.65"` or crisp shell) stays cleanly separated from the arrow and slot bar, and launching a game animates naturally.

*(If you want zero cartridge overlap with `BootIntro`, **`02-gem-reticle`** is the best runner-up: it anchors the name **Gem**uzu with RPG rarity + target tracking and frames cleanly inside circular social avatars.)*

---

## Direction Breakdowns

### 1. `01-cartridge-drop` — Cartridge & Drop

- **Rationale:** A retro game cartridge hovers just above a console slot bar, with a bold downward chevron inset inside its label window. For PC players, the cartridge immediately signals collecting and launching games, while the downward arrow doubles as a price-drop indicator across Steam and 14 stores.
- **Scale & Crop Checks:**
  - **16×16 favicon (`mark-16.svg`):** Removed the tiny top shoulder notch (`1.5 px` at 32 px), thickened the shell wall relative to the viewport, enlarged the downward arrow (`M8 9.1 5.3 6.5...`), and kept a full `1.5 px` air gap above the bottom slot bar so nothing blurs together.
  - **512×512 app icon (`app-icon-512.svg`):** Scaled `12×` (`384×384`) inside a `512×512` `rx="112"` squircle, keeping `64 px` padding on all sides (within Android/PWA maskable safe zones).
  - **Circular avatar crop:** Outer geometry spans `x: 7–25, y: 5–27` (max corner radius `~14.2 px` from `(16, 16)`), clearing a `32 px` circular crop cleanly.
- **Launch animation sketch (CSS/SVG):** When clicking **Launch in Steam**, translate the cartridge shell + arrow downward into the slot with a crisp tactile click:

```css
@keyframes cart-launch {
  0%   { transform: translateY(0); }
  45%  { transform: translateY(2.5px); }
  75%  { transform: translateY(1px); }
  100% { transform: translateY(0); }
}
/* Flash the slot bar opacity/brightness briefly at 45% (cartridge seated). */
```

---

### 2. `02-gem-reticle` — Loot Gem & Reticle

- **Rationale:** Plays directly on the **Gemuzu** name by combining a six-sided RPG loot crystal with a horizontal HUD targeting reticle and glowing diamond core. It communicates uncovering hidden gems in your backlog and locking onto price-target drops without relying on playing-card tropes.
- **Scale & Crop Checks:**
  - **16×16 favicon (`mark-16.svg`):** Merged the split equatorial frame and removed the external horizontal reticle ticks (which shrink below `2 px` wide at `16 px`), leaving a solid two-tone hexagonal crystal ring around a bold center core diamond.
  - **512×512 app icon (`app-icon-512.svg`):** Faceted bevels and reticle gaps stay sharp at `512 px` with generous `64 px` perimeter breathing room.
  - **Circular avatar crop:** The hexagon peaks at `y: 4.2–27.8` and side ticks end at `x: 3.5` and `28.5` along the equator (`y=16`, radius `12.5 px`), fitting inside a circle with ample margin.
- **Launch animation sketch:** Pulse the inner diamond core (`scale(0.85) -> scale(1.12) -> scale(1)`) while the two side reticle ticks nudge `1.5 px` inward (`target lock` feel).

---

### 3. `03-tag-g` — Tag-G Monogram

- **Rationale:** Shapes a condensed uppercase **G** like a classic retail hang-tag—complete with a 45° top-left bevel and grommet pinhole—while angling the crossbar tip into an inward HUD/step notch. It leads with cross-store deal hunting and price tracking while pairing tightly with the condensed `GEMUZU` wordmark.
- **Scale & Crop Checks:**
  - **16×16 favicon (`mark-16.svg`):** Replaced the angled crossbar tip (`l-1.5-2 1.5-1.8`) with a clean square bar (`H8V7.2`) and simplified corner radii (`rx="1.5"`), keeping the `G` counter open and the top-left tag eyelet crisp.
  - **512×512 app icon (`app-icon-512.svg`):** Clean `12×` upscale with optical centering on the diagonal shoulder pinhole (`cx="10.6" cy="10.6"`).
  - **Circular avatar crop:** Rounded bottom corners and the top-left 45° chamfer keep all outer points within `~14.3 px` radius of `(16, 16)`.
- **Launch animation sketch:** Slide the crossbar inward (`scaleX` / `translateX(-1.5px)`) like an active meter ticking to full, then settle back.

---

### 4. `04-dpad-target` — D-Pad Target

- **Rationale:** Fuses the universally recognized four-way controller D-pad with a centered price-target bullseye ring and crisp directional notches. Every PC player recognizes the gaming silhouette in milliseconds, and the center reticle quietly anchors Gemuzu's target-price alerts.
- **Scale & Crop Checks:**
  - **16×16 favicon (`mark-16.svg`):** Removed the four small cardinal cutout triangles inside the arms so the cross stays thick and unbroken, retaining the hollow target ring (`r=2.4`) and center bullseye dot (`r=1.1`).
  - **512×512 app icon (`app-icon-512.svg`):** Sharp `1.5 px` outer arm radii and crisp directional arrows hold their edges cleanly at `512 px`.
  - **Circular avatar crop:** A cross (`arm span 5–27, arm width 12–20`) naturally avoids square corners (`max corner radius ~11.7 px`), making this the easiest silhouette to drop into any circular avatar.
- **Launch animation sketch:** Nudge the D-pad `1 px` downward (`translateY(1px)` press feedback) while the center target dot pulses briefly.

---

## Revision (cartridge v2)

Replaces the original `01-cartridge-drop` mark (which read like a generic **Download** arrow-in-tray icon at `16 px` and `32 px`, per [`docs/gemini-output-review.md`](../../../../../../docs/gemini-output-review.md)) with three unmistakable, non-trademarked game-cartridge variants (`05-cartridge-v2-a`, `-b`, `-c`). Look at [`comparison-v2.png`](./comparison-v2.png) to compare old `01`, all three `v2` marks, and a standard Download control side by side across `16 px`, `32 px`, circular avatar, `512 px` maskable app icon, and dark/light lockups.

### What Changed Across All Three Variants
- **Removed the downward arrow and detached bottom bar:** Static marks now terminate cleanly with an integrated **4-pin PCB edge connector** (`3` integer pins at `16 px`) directly attached to the cartridge base, eliminating download-tray confusion.
- **Original, non-console cartridge silhouettes:** Symmetric stepped top caps, horizontal grip ribs, twin beveled skirts, or serrated side notches clearly avoid Nintendo/Game Boy clipped corners, floppy-disk shutters, SD-card corner cuts, and battery silhouettes.
- **Lockup width fixed (`168×36`):** Widened the horizontal lockup `viewBox` from `144` to `168` (`font-size="22"`) so `"GEMUZU"` never clips its final `U` when rendering with condensed system font fallbacks.

### Variant Rationale & 16 px Legibility

| Variant | Motif & Silhouette | Price / Brand Cue | 16 px Legibility Note | Circular / Maskable Fit |
| :--- | :--- | :--- | :--- | :--- |
| **[`05-cartridge-v2-a`](./05-cartridge-v2-a/)** *(Tag Label)* | Flared top grip ears + 2 horizontal top grooves + recessed bay + 4 bottom pins | Inner lime label shaped as a **45° chamfered price tag with grommet pinhole** | **Good:** Simplified to 1 grip bar, clean diagonal tag corner (eyehole omitted so 1 px gap doesn't blur), and 3 integer pins (`x=4, 7, 10`). | Clear (`max r ≈ 14.2`, well inside `80%` maskable safe circle). |
| **[`05-cartridge-v2-b`](./05-cartridge-v2-b/)** *(Monogram `G`)* | Smooth cartridge crown + 2 grip slots + **twin lower collar bevels** + 4 bottom pins | Bold geometric uppercase **`G`** punched into the recessed lime label | **Strong:** Rebuilt on a pure integer `16×16` grid with a `5×6` pixel-snapped `G` (`1 px` open right throat so it never closes into an `O`) and 3 integer pins. | Strongest vertical balance (`beveled lower skirt` mirrors circle curve). |
| **[`05-cartridge-v2-c`](./05-cartridge-v2-c/)** *(Pure Cartridge)* | Curved crown + center pull bar + **3 serrated side finger-grips** + 4 bottom pins | **Plain unadorned label** (pure hardware motif, matches `public/art/cartridge.svg`) | **Strongest silhouette clarity:** 1 center groove + twin integer side notches (`y=4..5`) + unbroken solid lime plate + 3 integer pins; zero tiny inner details to alias. | Clear (`max r ≈ 13.8`, crisp symmetry). |

### Recommendation & Risks

- **Primary Recommendation — [`05-cartridge-v2-b`](./05-cartridge-v2-b/) (Monogram `G` Cartridge), with [`05-cartridge-v2-c`](./05-cartridge-v2-c/) (Pure Cartridge) as the Minimalist Runner-Up:**
  - `05-cartridge-v2-b` wins on **brand ownability**: at `16 px` favicon size it reads instantly as both *"game cartridge"* (top grip groove + bottom PCB teeth) and *"**G**emuzu"* (the `5×6` pixel-snapped `G` holds cleanly without anti-aliasing blur), while the lower chamfered collar frames circular avatars cleanly.
  - `05-cartridge-v2-c` is the cleanest choice if you prefer **zero typography inside the mark** (leaving `"GEMUZU"` solely in the wordmark): its serrated side grips and solid unadorned label have the highest edge contrast at tiny sizes and tie straight into [`public/art/cartridge.svg`](../../../../public/art/cartridge.svg).
  - `05-cartridge-v2-a` carries the cleverest double meaning (cartridge + hang-tag), though at `16 px` and `32 px` monochrome its small top-left label chamfer reads more subtly than `-b`'s `G` or `-c`'s solid plate.
- **Risks to Watch:**
  1. **Monochrome `G` vs. Padlock/Briefcase (`-b`):** At `20–24 px` inline navbar scale in single-colour `currentColor`, ensure the `0.68` shell opacity keeps the dark `G` cutout crisp inside the solid `100%` label—otherwise `-c` has zero interior counter risk.
  2. **Side-notch pixel loss under fractional scaling (`-c`):** At non-integer CSS sizes (`18 px`, `22 px`), small `1 px` side serrations on `-c` can soften slightly, whereas `-b`'s lower collar bevel scales cleanly everywhere.
  3. **Tag-chamfer confusion (`-a`):** Keeping the outer cartridge casing strictly symmetric avoids SD-card confusion, though any user glancing fast at the angled inner label at `16 px` may just read it as a decorative corner highlight rather than a price tag.
  4. **Wordmark font loading:** Keep the `168×36` lockup `viewBox` (not `144×36`) whenever embedding standalone SVGs outside CSS-styled HTML where `'Barlow Condensed'` might fall back to wider system sans-serif.

### Launch Animation Sketches (CSS/SVG, `transform` + `opacity` only, `<= 450 ms`)

All three reuse the rule that the **console slot and status LED only appear during game launch** (never in the static mark). Only `transform` and `opacity` animate (`420 ms` total), with static seated state fallback under `prefers-reduced-motion`.

#### Variant A (`05-cartridge-v2-a`) — Slide-In + Tag Label Flash
```html
<svg class="cart-launch-a" viewBox="0 0 32 36" width="32" height="36" aria-hidden="true">
  <g class="cart-body">
    <path fill-rule="evenodd" d="M8.5 3.5h15a2 2 0 0 1 2 2v3h-1v13A1.5 1.5 0 0 1 23 23h-1v1.2H10V23H9a1.5 1.5 0 0 1-1.5-1.5v-13h-1v-3a2 2 0 0 1 2-2Zm1 1.5v1h13V5h-13Zm0 2v1h13V7h-13ZM10 9.8a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9.2a1 1 0 0 0-1-1H10Z" fill="#b6bcad" />
    <path fill-rule="evenodd" d="M13.2 10.4h8.4a.8.8 0 0 1 .8.8v8.4a.8.8 0 0 1-.8.8H10.4a.8.8 0 0 1-.8-.8V14l3.6-3.6Zm-.4 2.5a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1Z" fill="#c8ed78" />
    <rect class="label-flash" x="9.6" y="10.4" width="12.8" height="10" rx="0.8" fill="#f2f4eb" />
    <rect x="10.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
    <rect x="13.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
    <rect x="16.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
    <rect x="19.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
  </g>
  <rect x="5" y="27.5" width="22" height="5" rx="2" fill="#1a1d18" stroke="#596150" />
  <circle class="slot-led" cx="23.5" cy="30" r="1.3" fill="#c8ed78" />
</svg>
<style>
  .cart-launch-a .cart-body { animation: seat-a 420ms cubic-bezier(.2,.9,.3,1) forwards; }
  .cart-launch-a .label-flash { opacity: 0; animation: flash-a 420ms ease-out forwards; }
  .cart-launch-a .slot-led { opacity: 0.25; animation: led-on 420ms ease-out forwards; }
  @keyframes seat-a { 0% { transform: translateY(-2px); } 65% { transform: translateY(4.5px); } 100% { transform: translateY(4px); } }
  @keyframes flash-a { 0%, 55% { opacity: 0; } 75% { opacity: 0.55; } 100% { opacity: 0; } }
  @keyframes led-on { 0%, 55% { opacity: 0.25; } 100% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .cart-launch-a .cart-body { animation: none; transform: translateY(4px); }
    .cart-launch-a .label-flash { animation: none; opacity: 0; }
    .cart-launch-a .slot-led { animation: none; opacity: 1; }
  }
</style>
```

#### Variant B (`05-cartridge-v2-b`) — Click-In + `G` Core Pulse + Slot LED
```html
<svg class="cart-launch-b" viewBox="0 0 32 36" width="32" height="36" aria-hidden="true">
  <g class="cart-body">
    <path fill-rule="evenodd" d="M9 3.5h14a2 2 0 0 1 2 2v14L22.5 23H22v1.2H10V23h-.5L7 19.5v-14a2 2 0 0 1 2-2ZM10 5v1h12V5H10Zm0 2v1h12V7H10Zm0 2.7a1 1 0 0 0-1 1v8.8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8.8a1 1 0 0 0-1-1H10Z" fill="#b6bcad" />
    <path fill-rule="evenodd" d="M10.4 10.2h11.2a1 1 0 0 1 1 1v7.6a1 1 0 0 1-1 1H10.4a1 1 0 0 1-1-1v-7.6a1 1 0 0 1 1-1Zm3.2 1-1.4 1.4v6.2h7.4v-4.2h-3.8v1.5h2.1v1.1H14v-4.4h3.9v.5h1.7v-2.1h-6Z" fill="#c8ed78" />
    <rect x="10.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
    <rect x="13.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
    <rect x="16.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
    <rect x="19.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
  </g>
  <rect x="5" y="27.5" width="22" height="5" rx="2" fill="#1a1d18" stroke="#596150" />
  <circle class="slot-led" cx="23.5" cy="30" r="1.4" fill="#c8ed78" />
</svg>
<style>
  .cart-launch-b .cart-body { transform-box: fill-box; transform-origin: center; animation: seat-b 400ms cubic-bezier(.2,.9,.3,1) forwards; }
  .cart-launch-b .slot-led { transform-box: fill-box; transform-origin: center; opacity: 0.2; animation: led-b 400ms ease-out forwards; }
  @keyframes seat-b { 0% { transform: translateY(-2px); opacity: 0.9; } 65% { transform: translateY(4.5px) scale(0.98); opacity: 1; } 100% { transform: translateY(4px) scale(1); opacity: 1; } }
  @keyframes led-b { 0%, 55% { opacity: 0.2; transform: scale(0.8); } 80% { opacity: 1; transform: scale(1.15); } 100% { opacity: 1; transform: scale(1); } }
  @media (prefers-reduced-motion: reduce) {
    .cart-launch-b .cart-body { animation: none; transform: translateY(4px); opacity: 1; }
    .cart-launch-b .slot-led { animation: none; opacity: 1; transform: none; }
  }
</style>
```

#### Variant C (`05-cartridge-v2-c`) — Mechanical Drop + Slot LED Bar Glow
```html
<svg class="cart-launch-c" viewBox="0 0 32 36" width="32" height="36" aria-hidden="true">
  <g class="cart-body">
    <path fill-rule="evenodd" d="M9 3.5h14a2 2 0 0 1 2 2v.4h-1.2V7H25v1.1h-1.2v1.1H25v12.3a1.5 1.5 0 0 1-1.5 1.5H22v1.2H10V23H8.5A1.5 1.5 0 0 1 7 21.5V9.2h1.2V8.1H7V7h1.2V5.9H7v-.4a2 2 0 0 1 2-2Zm2 1.8v1.1h10V5.3H11Zm-.5 4.9a1 1 0 0 0-1 1v8.2a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-8.2a1 1 0 0 0-1-1h-11Z" fill="#b6bcad" />
    <rect x="10.2" y="10.9" width="11.6" height="8.8" rx="1" fill="#c8ed78" />
    <rect class="label-flash" x="10.2" y="10.9" width="11.6" height="8.8" rx="1" fill="#f2f4eb" />
    <rect x="10.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
    <rect x="13.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
    <rect x="16.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
    <rect x="19.5" y="23" width="2" height="3.2" rx="0.6" fill="#c8ed78" />
  </g>
  <rect x="5" y="27.5" width="22" height="5" rx="2" fill="#1a1d18" stroke="#596150" />
  <rect class="slot-led" x="21" y="29.3" width="3.5" height="1.4" rx="0.7" fill="#c8ed78" />
</svg>
<style>
  .cart-launch-c .cart-body { animation: seat-c 380ms cubic-bezier(.2,.9,.3,1) forwards; }
  .cart-launch-c .label-flash { opacity: 0; animation: flash-c 380ms ease-out forwards; }
  .cart-launch-c .slot-led { opacity: 0.2; animation: led-c 380ms ease-out forwards; }
  @keyframes seat-c { 0% { transform: translateY(-2.5px); } 70% { transform: translateY(4.5px); } 100% { transform: translateY(4px); } }
  @keyframes flash-c { 0%, 58% { opacity: 0; } 78% { opacity: 0.45; } 100% { opacity: 0; } }
  @keyframes led-c { 0%, 60% { opacity: 0.2; } 100% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) {
    .cart-launch-c .cart-body { animation: none; transform: translateY(4px); }
    .cart-launch-c .label-flash { animation: none; opacity: 0; }
    .cart-launch-c .slot-led { animation: none; opacity: 1; }
  }
</style>
```

---

## Wiring Notes for Claude

- Replace `BrandMark` in [`apps/nextjs/src/components/navbar.tsx`](../../../../src/components/navbar.tsx) with the chosen `mark-mono.svg` paths (`fill="currentColor"`).
- Replace [`apps/nextjs/src/app/icon.svg`](../../../../src/app/icon.svg) with the chosen `mark-dark.svg` (or `mark-16.svg` for crisp 16 px browser tabs).
- Regenerate `apps/nextjs/public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, and `src/app/apple-icon.png` from `app-icon-512.svg` (updating the old mint palette noted in `docs/known-issues.md`).
