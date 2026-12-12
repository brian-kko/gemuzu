# Gemuzu brand mark

The cartridge mark with a "G" label (owner pick, 2026-12-08; Gemini's
`05-cartridge-v2-b`, see `ux/handoff/gemini/logo/README.md`).

| File | Used for |
|---|---|
| `mark-small.svg` | Small optical size (12 × 13 grid, `currentColor`): the navbar `BrandMark` at 2× and the launch light at 1×. One groove, three broad contacts, a flush label: crisp at header size. |
| `mark-mono.svg` | The fuller drawing (`currentColor`) for larger mono uses. |
| `../src/app/icon.svg` | Browser tab icon: the pixel-snapped 16 px grid version. |
| `app-icon.svg` | Rounded app icon → `public/icons/icon-192.png`, `icon-512.png`. |
| `app-icon-full-bleed.svg` | Square art for platforms that apply their own mask → `public/icons/icon-maskable-512.png`, `src/app/apple-icon.png`. |

Regenerate the PNGs after changing a source: `pnpm --filter @acme/nextjs brand:icons`.

Use the small mark at whole multiples of its 12 × 13 grid; scale the fuller
drawings only where they have room (2026-12-11, after the design reviews
found the full drawing soft and busy at 21 × 26).
