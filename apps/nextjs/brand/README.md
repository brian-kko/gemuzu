# Gemuzu brand mark

The cartridge mark with a "G" label (owner pick, 2026-12-08; Gemini's
`05-cartridge-v2-b`, see `ux/handoff/gemini/logo/README.md`).

| File | Used for |
|---|---|
| `mark-mono.svg` | Source of the navbar `BrandMark` (`currentColor`). |
| `../src/app/icon.svg` | Browser tab icon: the pixel-snapped 16 px grid version. |
| `app-icon.svg` | Rounded app icon → `public/icons/icon-192.png`, `icon-512.png`. |
| `app-icon-full-bleed.svg` | Square art for platforms that apply their own mask → `public/icons/icon-maskable-512.png`, `src/app/apple-icon.png`. |

Regenerate the PNGs after changing a source: `pnpm --filter @acme/nextjs brand:icons`.
