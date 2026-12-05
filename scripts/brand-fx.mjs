// The official FLEXON Ventures logo in the web app's browser icons and link previews, run by sync-fx.mjs after the
// export is copied. It keeps the export's own tags (favicon, manifest, apple-touch-icon) and replaces the files they
// point to with the logo; it adds the link-preview tags (Open Graph, Twitter) beside the export's description.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const SITE = "https://www.flexonventures.in";
const NAVY = { r: 11, g: 16, b: 32, alpha: 1 }; // the logo's own background

export async function brand(root, pages) {
  const pub = join(root, "public");
  const mark = join(pub, "brand", "flexon-mark.png");
  const logo = join(pub, "brand", "flexon-logo.jpg");
  const made = [];
  const icon = async (size, out, pad = 0) => {
    const inner = size - pad * 2;
    await sharp(mark).resize(inner, inner).extend({ top: pad, bottom: pad, left: pad, right: pad, background: NAVY }).png().toFile(join(pub, out));
    made.push(out);
  };
  await icon(192, "icons/icon-192.png");
  await icon(512, "icons/icon-512.png");
  await icon(512, "icons/icon-maskable-512.png", 52); // the safe zone of a maskable icon
  await icon(180, "icons/apple-touch-icon.png");

  // favicon.ico: 16, 32 and 48 px PNGs in one ICO file.
  const sizes = [16, 32, 48];
  const pngs = await Promise.all(sizes.map((s) => sharp(mark).resize(s, s).png().toBuffer()));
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

  // The link preview: the full logo on its navy, 1200 x 630.
  await sharp(logo).resize(630, 630).extend({ left: 285, right: 285, background: NAVY }).jpeg({ quality: 88 }).toFile(join(pub, "brand", "og-image.jpg"));
  made.push("brand/og-image.jpg");

  const tags = [
    `<meta property="og:site_name" content="FLEXON"/>`,
    `<meta property="og:type" content="website"/>`,
    `<meta property="og:title" content="FLEXON · The sports ecosystem"/>`,
    `<meta property="og:description" content="Live scores, tournaments, entries, courts, events and venues."/>`,
    `<meta property="og:image" content="${SITE}/brand/og-image.jpg"/>`,
    `<meta property="og:image:width" content="1200"/>`,
    `<meta property="og:image:height" content="630"/>`,
    `<meta property="og:image:alt" content="FLEXON Ventures"/>`,
    `<meta name="twitter:card" content="summary_large_image"/>`,
    `<meta name="twitter:image" content="${SITE}/brand/og-image.jpg"/>`,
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
