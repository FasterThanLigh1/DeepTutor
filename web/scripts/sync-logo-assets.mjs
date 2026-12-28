#!/usr/bin/env node
// Run from the source checkout: npm --prefix web run sync:logo
// sharp is installed with Next.js. Keep the approved source images untouched.
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.resolve(webRoot, "../assets/nhg");
const publicRoot = path.join(webRoot, "public");
const targetRoot = path.join(publicRoot, "brand");
await mkdir(targetRoot, { recursive: true });

const white = { r: 255, g: 255, b: 255, alpha: 1 };

// The NHG logo is never recoloured or stretched: put it on an opaque white plate
// (so it reads in dark mode), trim the empty margins and add an even border.
async function plate(source) {
  const { data, info } = await sharp(path.join(sourceRoot, source))
    .flatten({ background: white })
    .trim()
    .png()
    .toBuffer({ resolveWithObject: true });
  const pad = Math.ceil(Math.max(info.width, info.height) * 0.05);
  return sharp(data)
    .extend({ left: pad, right: pad, top: pad, bottom: pad, background: white })
    .png()
    .toBuffer();
}

// The square N mark, for favicons and spots too small for the wide logo.
const MARK_SIZE_PX = 512;
const SVG_DENSITY_DPI = 1152;
const mark = await sharp(path.join(sourceRoot, "favicon.svg"), { density: SVG_DENSITY_DPI })
  .resize(MARK_SIZE_PX, MARK_SIZE_PX)
  .png()
  .toBuffer();
// Not upscaled: the source wordmark is small and enlarging it only blurs it.
const wide = await plate("logo.png");

// The app shows the untouched transparent logo; CSS adds the plate in dark themes.
await copyFile(path.join(sourceRoot, "logo.png"), path.join(targetRoot, "nhg-logo.png"));
await sharp(mark).toFile(path.join(targetRoot, "nhg-mark.png"));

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
  // The page links these names: browsers keep showing a cached icon while its URL is unchanged.
  await copyFile(path.join(targetRoot, name), path.join(targetRoot, `nhg-${name}`));
}

// An .ico file is a small header followed by a PNG.
const ICO_SIZE_PX = 32;
const ICO_HEADER_BYTES = 22;
const icoImage = await sharp(mark).resize(ICO_SIZE_PX, ICO_SIZE_PX).png().toBuffer();
const icoHeader = Buffer.alloc(ICO_HEADER_BYTES);
icoHeader.writeUInt16LE(1, 2); // type: icon
icoHeader.writeUInt16LE(1, 4); // image count
icoHeader.writeUInt8(ICO_SIZE_PX, 6);
icoHeader.writeUInt8(ICO_SIZE_PX, 7);
icoHeader.writeUInt16LE(1, 10); // colour planes
icoHeader.writeUInt16LE(32, 12); // bits per pixel
icoHeader.writeUInt32LE(icoImage.length, 14);
icoHeader.writeUInt32LE(ICO_HEADER_BYTES, 18); // image offset
await writeFile(path.join(publicRoot, "favicon.ico"), Buffer.concat([icoHeader, icoImage]));
