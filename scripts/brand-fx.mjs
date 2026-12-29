// The official FLEXON Ventures logo in the web app's browser icons and link previews, run by sync-fx.mjs after the
// export is copied. The logo is the one the live
// pages show. It keeps the export's own tags (favicon, manifest, apple-touch-icon) and replaces the files they
// point to with the logo; it adds the link-preview tags (Open Graph, Twitter) beside the export's description.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const SITE = "https://www.flexonventures.in";
const GREEN = "#145A3A"; // the web app's green (theme `slab`)
const LIME = "#9EDF1B"; // and its lime (theme `ball`)

/** The logo as the live pages draw it: read from the web app's own art, white and lime on the green. */
function logoSvg(root, name, width, height, share) {
  const source = readFileSync(join(root, "flexon-frontend", "src", "ui", "brand", "art.ts"), "utf8");
  const from = source.indexOf(`\n  ${name}: {`);
  const block = source.slice(from, source.indexOf("\n  },", from));
  const [w, h] = [Number(/\bw: ([\d.]+)/.exec(block)?.[1]), Number(/\bh: ([\d.]+)/.exec(block)?.[1])];
  const parts = [...block.matchAll(/\[\s*'(word|ventures|symbol|dot)',\s*'([^']+)',?\s*\]/g)];
  if (from < 0 || !w || !h || parts.length === 0) throw new Error(`brand-fx: no "${name}" logo in art.ts`);
  const scale = Math.min((width * share) / w, (height * share) / h);
  const at = `translate(${(width - w * scale) / 2} ${(height - h * scale) / 2}) scale(${scale})`;
  const paths = parts.map(([, kind, d]) => `<path fill="${kind === "word" || kind === "symbol" ? "#FFFFFF" : LIME}" d="${d}"/>`).join("");
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${GREEN}"/><g transform="${at}">${paths}</g></svg>`);
}

export async function brand(root, pages) {
  const pub = join(root, "public");
  const made = [];
  const save = async (svg, out) => {
    const image = sharp(svg);
    await (out.endsWith(".jpg") ? image.jpeg({ quality: 92 }) : image.png()).toFile(join(pub, out));
    made.push(out);
  };
  const mark = (size, share = 0.78) => logoSvg(root, "symbol", size, size, share);
  await save(mark(192), "icons/icon-192.png");
  await save(mark(512), "icons/icon-512.png");
  await save(mark(512, 0.58), "icons/icon-maskable-512.png"); // the safe zone of a maskable icon
  await save(mark(180), "icons/apple-touch-icon.png");
  writeFileSync(join(pub, "icon.svg"), mark(512));

  // favicon.ico: 16, 32 and 48 px PNGs in one ICO file.
  const sizes = [16, 32, 48];
  const pngs = await Promise.all(sizes.map((s) => sharp(mark(s, 0.86)).png().toBuffer()));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((s, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(s, e); header.writeUInt8(s, e + 1); header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(pngs[i].length, e + 8); header.writeUInt32LE(offset, e + 12);
    offset += pngs[i].length;
  });
  writeFileSync(join(pub, "favicon.ico"), Buffer.concat([header, ...pngs]));
  made.push("favicon.ico");

  // The link preview, 1200 x 630. Chat apps keep a picture by its address for weeks, so the new logo has a new one;
  // the old address shows it too. The square one is for emails.
  for (const out of ["brand/flexon-link-preview.png", "brand/og-image.jpg"]) await save(logoSvg(root, "secondary", 1200, 630, 0.7), out);
  await save(logoSvg(root, "secondary", 800, 240, 0.8), "brand/flexon-email-logo.png");

  const tags = [
    `<meta property="og:site_name" content="FLEXON"/>`,
    `<meta property="og:type" content="website"/>`,
    `<meta property="og:title" content="FLEXON · The sports ecosystem"/>`,
    `<meta property="og:description" content="Live scores, tournaments, entries, courts, events and venues."/>`,
    `<meta property="og:image" content="${SITE}/brand/flexon-link-preview.png"/>`,
    `<meta property="og:image:type" content="image/png"/>`,
    `<meta property="og:image:width" content="1200"/>`,
    `<meta property="og:image:height" content="630"/>`,
    `<meta property="og:image:alt" content="FLEXON Ventures"/>`,
    `<meta name="twitter:card" content="summary_large_image"/>`,
    `<meta name="twitter:image" content="${SITE}/brand/flexon-link-preview.png"/>`,
    `<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png"/>`,
  ].join("");
  for (const page of pages) {
    const file = join(pub, page);
    const html = readFileSync(file, "utf8");
    if (html.includes('property="og:image"')) continue;
    writeFileSync(file, html.replace(/(<link rel="icon" href="\/favicon\.ico"\/>)/, `$1${tags}`));
  }
  return made;
}
