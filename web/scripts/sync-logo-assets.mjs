#!/usr/bin/env node
// Run from the source checkout: npm --prefix web run sync:logo
// sharp is installed with Next.js. Keep the approved source images untouched.
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.resolve(webRoot, "../18062026-nhg-design-system/public");
const publicRoot = path.join(webRoot, "public");
const targetRoot = path.join(publicRoot, "brand");
await mkdir(targetRoot, { recursive: true });

const white = { r: 255, g: 255, b: 255, alpha: 1 };

// The NHG logo is never recoloured or stretched: put it on an opaque white plate
// (so it reads in dark mode), trim the empty margins and add an even border.
async function plate(source, { square }) {
  const { data, info } = await sharp(path.join(sourceRoot, source))
    .flatten({ background: white })
    .trim()
    .png()
    .toBuffer({ resolveWithObject: true });
  const pad = Math.ceil(Math.max(info.width, info.height) * 0.05);
  const side = Math.max(info.width, info.height) + 2 * pad;
  const x = square ? side - info.width : 2 * pad;
  const y = square ? side - info.height : 2 * pad;
  return sharp(data)
    .extend({
      left: Math.floor(x / 2),
      right: Math.ceil(x / 2),
      top: Math.floor(y / 2),
      bottom: Math.ceil(y / 2),
      background: white,
    })
    .png()
    .toBuffer();
}

const mark = await sharp(await plate("icon-logo.png", { square: true })).resize(512, 512).png().toBuffer();
// Not upscaled: the source wordmark is small and enlarging it only blurs it.
const wide = await plate("logo.png", { square: false });

// There is one colour logo, so the "black" names carry it too.
for (const color of ["color", "black"]) {
  for (const [kind, image] of [["logo", mark], ["word", wide], ["full", wide]]) {
    const name = `${color}-${kind}.png`;
    const info = await sharp(image).toFile(path.join(targetRoot, name));
    console.log(`${name}: ${info.width} × ${info.height}`);
  }
}

// Keep old URLs useful for images embedded in already-saved notes/documents.
for (const [alias, source] of Object.entries({
  "logo.png": "color-logo.png",
  "logo_black.png": "black-logo.png",
  "banner.png": "color-word.png",
  "logo-ver2.png": "color-logo.png",
})) {
  await copyFile(path.join(targetRoot, source), path.join(publicRoot, alias));
}

for (const [name, size] of [["favicon-16x16.png", 16], ["favicon-32x32.png", 32], ["apple-touch-icon.png", 180]]) {
  await sharp(path.join(targetRoot, "color-logo.png")).resize(size, size).png().toFile(path.join(targetRoot, name));
  await copyFile(path.join(targetRoot, name), path.join(publicRoot, name));
}
