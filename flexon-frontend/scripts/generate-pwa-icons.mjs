#!/usr/bin/env node
// Draws the FLEXON icon set into assets/pwa/: a ball-yellow pickleball on
// near-black, colours from src/theme/tokens.ts. The PNGs are committed; run
// `node scripts/generate-pwa-icons.mjs` again only if the tokens change.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { encodePng } from './lib/png.mjs';
import { tokens } from './lib/tokens.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'assets', 'pwa');

const background = tokens.hexToRgb(tokens.brand.nearBlack);
const ball = tokens.hexToRgb(tokens.brand.ball);

// Hole layout of a pickleball, in units of the ball radius.
const holes = [
  [0, 0],
  ...Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i + Math.PI / 6;
    return [Math.cos(angle) * 0.56, Math.sin(angle) * 0.56];
  }),
];
const HOLE_RADIUS = 0.115;

/** Coverage of a disc at a pixel centre, anti-aliased over one pixel. */
function disc(px, py, cx, cy, radius) {
  const distance = Math.hypot(px - cx, py - cy);
  return Math.min(1, Math.max(0, radius - distance + 0.5));
}

function mix(a, b, t) {
  return Math.round(a + (b - a) * t);
}

/**
 * @param {number} size   icon edge in px
 * @param {number} ratio  ball radius as a share of the icon edge
 */
function drawIcon(size, ratio) {
  const pixels = new Uint8Array(size * size * 4);
  const centre = size / 2;
  const radius = size * ratio;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      let coverage = disc(px, py, centre, centre, radius);
      for (const [hx, hy] of holes) {
        coverage *=
          1 - disc(px, py, centre + hx * radius, centre + hy * radius, HOLE_RADIUS * radius);
      }
      const i = (y * size + x) * 4;
      pixels[i] = mix(background[0], ball[0], coverage);
      pixels[i + 1] = mix(background[1], ball[1], coverage);
      pixels[i + 2] = mix(background[2], ball[2], coverage);
      pixels[i + 3] = 255;
    }
  }
  return encodePng(size, size, pixels);
}

// `any` icons fill most of the square; the maskable icon keeps the ball inside
// the safe zone (a circle of 40% radius) so launchers can crop it to any shape.
const icons = [
  { file: 'icon-192.png', size: 192, ratio: 0.36 },
  { file: 'icon-512.png', size: 512, ratio: 0.36 },
  { file: 'icon-1024.png', size: 1024, ratio: 0.36 },
  { file: 'icon-maskable-512.png', size: 512, ratio: 0.28 },
  { file: 'apple-touch-icon.png', size: 180, ratio: 0.36 },
];

mkdirSync(outDir, { recursive: true });
for (const { file, size, ratio } of icons) {
  writeFileSync(join(outDir, file), drawIcon(size, ratio));
  console.log(`wrote assets/pwa/${file} (${size}x${size})`);
}
