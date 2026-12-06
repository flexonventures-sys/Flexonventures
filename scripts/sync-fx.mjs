// Copies the FLEXON web app's static export (flexon-frontend, built with the live adapter) into public/ and writes
// the routes Next.js needs to serve it (lib/fx/routes.json), the way the export's own .nginx/routes.conf does:
// each page at its path, each dynamic route ([id], [n]) through its shell.
//
//   cd flexon-frontend && DIST_DIR=dist-live node scripts/build-web.mjs --adapter live && cd ..
//   node scripts/sync-fx.mjs
//
// The previous sync's files are removed first (public/.fx-files.json lists them), so a page that left the app goes.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brand } from "./brand-fx.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "flexon-frontend", process.env.DIST_DIR || "dist-live");
const pub = join(root, "public");
const manifestFile = join(pub, ".fx-files.json");
if (!existsSync(join(dist, "index.html"))) throw new Error(`No export at ${dist}: build it with --adapter live first`);
const build = JSON.parse(readFileSync(join(dist, ".nginx", "build.json"), "utf8"));
if (build.adapter !== "live") throw new Error(`The export was built with the ${build.adapter} adapter; production needs live`);

// Pages that are not for production: the design catalogue, and shells pre-rendered for the demo's ids.
const DEMO_IDS = /^(organiser\/(match\/m\d+|t\/(diwali|kol26|league1))|play\/(court\/\d|enter\/(diwali|kol26|league1)|match\/m\d+|p\/as|t\/(diwali|kol26|league1))|ref\/court\/\d)\.html$/;
const SKIP = (rel) => rel === "_catalogue.html" || rel.startsWith(".nginx") || DEMO_IDS.test(rel);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [relative(dist, full).split(sep).join("/")];
  });
}

if (existsSync(manifestFile)) {
  for (const rel of JSON.parse(readFileSync(manifestFile, "utf8"))) rmSync(join(pub, rel), { force: true });
}

const copied = [];
const routes = [];
for (const rel of walk(dist)) {
  if (SKIP(rel)) continue;
  // A dynamic route's shell: "[id].html" is served as "__id__.html" (brackets do not survive URLs and rewrites).
  // Only the shells: the scripts they load keep their names ("[id]-<hash>.js"), as the pages reference them.
  const out = rel.endsWith(".html") ? rel.replace(/\[(\w+)\]/g, "__$1__") : rel;
  mkdirSync(dirname(join(pub, out)), { recursive: true });
  cpSync(join(dist, rel), join(pub, out));
  copied.push(out);
  if (!rel.endsWith(".html")) continue;
  const page = rel.slice(0, -".html".length);
  if (page === "+not-found") continue;
  const path = "/" + page.replace(/(^|\/)index$/, "").replace(/\[(\w+)\]/g, ":$1");
  routes.push({ source: path === "/" ? "/" : path.replace(/\/$/, ""), destination: "/" + out });
}

// The FLEXON home's seed pictures, where the backend's URLs point (server/engine.ts: /assets/images/home/<key>.webp).
const homeSrc = join(root, "flexon-frontend", "assets", "images", "home");
for (const name of readdirSync(homeSrc)) {
  const out = `assets/images/home/${name}`;
  mkdirSync(dirname(join(pub, out)), { recursive: true });
  cpSync(join(homeSrc, name), join(pub, out));
  copied.push(out);
}

// The official logo in the browser icons and the link previews (brand-fx.mjs).
const branded = await brand(root, copied.filter((f) => f.endsWith(".html")));
for (const f of branded) if (!copied.includes(f)) copied.push(f);

// Static pages before dynamic shells, so /play/t/:id never shadows a page of the same depth.
routes.sort((a, b) => Number(a.source.includes(":")) - Number(b.source.includes(":")) || b.source.length - a.source.length);
// The export's Content-Security-Policy (script hashes of its inline scripts), for its pages only. The live adapter
// talks to this origin alone, so the placeholder Supabase project goes.
const headers = readFileSync(join(dist, ".nginx", "security-headers.conf"), "utf8");
// Promo videos go straight from the browser to FLEXON's file storage (too big for a function), so connect-src
// names the storage origin: FX_STORAGE_ORIGIN, or the Supabase URL in .env.local.
const envLocal = existsSync(join(root, ".env.local")) ? readFileSync(join(root, ".env.local"), "utf8") : "";
const storage = process.env.FX_STORAGE_ORIGIN || envLocal.match(/^NEXT_PUBLIC_SUPABASE_URL=(https:\/\/[a-z0-9]+\.supabase\.co)/m)?.[1] || "";
const csp = (headers.match(/Content-Security-Policy "([^"]+)"/)?.[1] ?? "")
  .replace(/\s*(https|wss):\/\/YOUR-PROJECT\.supabase\.co/g, "")
  .replace("connect-src 'self'", `connect-src 'self'${storage ? ` ${storage}` : ""}`);
writeFileSync(join(root, "lib", "fx", "routes.json"), JSON.stringify({ csp, routes }, null, 1) + "\n");
writeFileSync(manifestFile, JSON.stringify(copied.sort()) + "\n");
console.log(`sync-fx: ${copied.length} files, ${routes.length} routes (adapter ${build.adapter})`);
