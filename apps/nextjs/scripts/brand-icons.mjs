// Rasterises the brand SVGs into the PNG app icons. Run from apps/nextjs:
// `pnpm brand:icons`.
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const outputs = [
  {
    source: "brand/app-icon.svg",
    target: "public/icons/icon-192.png",
    size: 192,
  },
  {
    source: "brand/app-icon.svg",
    target: "public/icons/icon-512.png",
    size: 512,
  },
  {
    source: "brand/app-icon-full-bleed.svg",
    target: "public/icons/icon-maskable-512.png",
    size: 512,
  },
  {
    source: "brand/app-icon-full-bleed.svg",
    target: "src/app/apple-icon.png",
    size: 180,
  },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { source, target, size } of outputs) {
  const svg = await readFile(source, "utf8");
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  await page.screenshot({ path: target, omitBackground: true });
  console.log(`${target} (${size}px)`);
}
await browser.close();
