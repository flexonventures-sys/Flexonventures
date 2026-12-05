#!/usr/bin/env node
// Builds the review release (D-27) as ONE self-contained page for a private claude.ai artifact:
// dist-artifact/index.html, with the mock adapter, the JS bundle and the styles inlined, the five fonts as base64
// @font-face rules, and no service worker. The host wraps the file in its own document skeleton, so the file
// has no <!doctype>, <html>, <head> or <body> of its own. It serves it from an unknown origin and path under a
// strict CSP (scripts only inline or from its own files, no other network), so nothing here fetches anything.
//
//   node scripts/build-artifact.mjs            build (DIST_DIR, default dist-artifact)
//   node scripts/build-artifact.mjs --keep     keep the intermediate single-page export (<DIST_DIR>-spa)
//
// Publish: docs/handover/artifact.md. Cross-platform: works the same in PowerShell and bash.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const outDir = join(root, process.env.DIST_DIR || 'dist-artifact');
const spaDir = `${outDir}-spa`;
const LIMIT = 16 * 1024 * 1024;

// 1. A single-page export (app.config.js: FLEXON_WEB_OUTPUT=single, no lazy route chunks) on the mock, with
//    expo-font loading nothing (src/theme/fonts.ts: EXPO_PUBLIC_FLEXON_ARTIFACT).
rmSync(spaDir, { recursive: true, force: true });
const env = {
  ...process.env,
  FLEXON_WEB_OUTPUT: 'single',
  EXPO_PUBLIC_API_ADAPTER: 'mock',
  EXPO_PUBLIC_FLEXON_ARTIFACT: '1',
  // D-30: the Demo dock shows only in a tab opened with #tools; the role links have none.
  EXPO_PUBLIC_DEMO_DOCK: 'tab',
};
const exported = spawnSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', spaDir], {
  cwd: root,
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32',
});
if (exported.status !== 0) process.exit(exported.status ?? 1);

const shell = readFileSync(join(spaDir, 'index.html'), 'utf8');
const scripts = [...shell.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
const styles = [...shell.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(
  (m) => m[1],
);
const reset = shell.match(/<style id="expo-reset">[\s\S]*?<\/style>/)?.[0] ?? '';
if (scripts.length !== 1)
  fail(
    `expected one JS bundle, found ${scripts.length} (${scripts.join(', ')}): a lazy chunk cannot load in the artifact`,
  );
const fileOf = (url) => join(spaDir, decodeURIComponent(url.replace(/^\//, '')));

// 2. The bundle, made safe to sit inside an inline <script>: no "</script", "<!--" or "<script" (they only occur
//    in strings and regular expressions, where \x3C and <\/ mean the same), and ASCII only, so the page does not
//    depend on the host declaring UTF-8. Asset URLs (/assets/...) become data URLs: the frame has no such path.
//    That includes the home's four picture loops (D-33), which the page plays through blob URLs made from them.
const mime = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ttf: 'font/ttf',
  mp4: 'video/mp4',
};
let inlinedAssets = 0;
let js = readFileSync(fileOf(scripts[0]), 'utf8').replace(
  /"(\/assets\/[^"]+\.(png|jpe?g|gif|webp|svg|mp4))"/g,
  (whole, url, ext) => {
    const file = fileOf(url);
    if (!existsSync(file)) return whole;
    inlinedAssets += 1;
    return JSON.stringify(
      `data:${mime[ext.toLowerCase()]};base64,${readFileSync(file).toString('base64')}`,
    );
  },
);
js = asciiOnly(
  js
    .replace(/<\/(script)/gi, '<\\/$1')
    .replace(/<!--/g, '\\x3C!--')
    .replace(/<(script)/gi, '\\x3C$1'),
);
try {
  new vm.Script(js, { filename: 'bundle.js' });
} catch (error) {
  fail(`the escaped bundle no longer parses: ${error.message}`);
}

// CSS escapes a character as a backslash, its hex code and a space.
const css = styles
  .map((url) => readFileSync(fileOf(url), 'utf8'))
  .join('\n')
  .replace(/[^\x00-\x7f]/gu, (c) => `\\${c.codePointAt(0).toString(16)} `);

// 3. The five fonts of src/theme/fonts.ts, under the family names of src/theme/tokens.ts (each weight its own family).
const FONTS = [
  [
    'BigShouldersDisplay_700Bold',
    '@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_700Bold.ttf',
  ],
  [
    'BigShouldersDisplay_900Black',
    '@expo-google-fonts/big-shoulders-display/BigShouldersDisplay_900Black.ttf',
  ],
  [
    'InstrumentSans_400Regular',
    '@expo-google-fonts/instrument-sans/400Regular/InstrumentSans_400Regular.ttf',
  ],
  [
    'InstrumentSans_600SemiBold',
    '@expo-google-fonts/instrument-sans/600SemiBold/InstrumentSans_600SemiBold.ttf',
  ],
  [
    'InstrumentSans_700Bold',
    '@expo-google-fonts/instrument-sans/700Bold/InstrumentSans_700Bold.ttf',
  ],
];
const fontFaces = FONTS.map(
  ([family, path]) =>
    `@font-face{font-family:"${family}";src:url(data:font/ttf;base64,${readFileSync(require.resolve(path)).toString('base64')}) format("truetype");font-display:swap}`,
).join('\n');

// 4. Before the bundle: the saved light or dark choice (as app/+html.tsx does), then the route. The artifact is
//    served from a path Expo Router does not know, and a reload of a deep path is not served, so the router always
//    starts at "/" or at the route a plain #name asks for (#organiser, #ref, #owner, #play ...).
// ARTIFACT_SCOPE: 'all' (one page for every role, D-30), 'user' (home, Play, Builds, Events, Venues, player and
// captain) or 'admin' (organiser console and referee). Separate artifacts do not share data.
const SCOPE = process.env.ARTIFACT_SCOPE || 'all';
const SCOPES = {
  all: { start: '/', title: 'FLEXON', drop: [] },
  user: { start: '/', title: 'FLEXON', drop: ['organiser', 'ref', 'referee', 'tools'] },
  admin: { start: '/organiser', title: 'FLEXON organiser console', drop: ['home', 'play', 'player', 'matches', 'tournaments', 'players', 'owner', 'captain', 'builds', 'events', 'venues'] },
};
if (!SCOPES[SCOPE]) throw new Error(`ARTIFACT_SCOPE must be one of ${Object.keys(SCOPES).join(', ')}`);
const ALL_ROUTES = {
  home: '/',
  play: '/play',
  matches: '/play/matches',
  tournaments: '/play/tournaments',
  players: '/play/players',
  organiser: '/organiser',
  ref: '/ref',
  referee: '/ref',
  owner: '/owner',
  captain: '/owner',
  player: '/play',
  builds: '/builds',
  events: '/events',
  venues: '/venues',
};
const ROUTES = Object.fromEntries(Object.entries(ALL_ROUTES).filter(([k]) => !SCOPES[SCOPE].drop.includes(k)));
const boot = `(function () {
  try {
    var t = window.localStorage.getItem('flexon/theme');
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  } catch (e) {}
  var routes = ${JSON.stringify(ROUTES)};
  var name = /^#([a-z-]+)$/.test(location.hash) ? location.hash.slice(1) : '';
  if (name === 'tools' && ${SCOPE !== 'user'}) {
    try { window.sessionStorage.setItem('flexon/review-tools', '1'); } catch (e) {}
    name = 'home';
  }
  try {
    history.replaceState(null, '', Object.prototype.hasOwnProperty.call(routes, name) ? routes[name] : ${JSON.stringify(SCOPES[SCOPE].start)});
  } catch (e) {}
})();`;

const page = [
  `<title>${SCOPES[SCOPE].title}</title>`,
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
  '<meta name="color-scheme" content="light dark">',
  reset,
  `<style id="flexon-fonts">\n${fontFaces}\n</style>`,
  `<style id="flexon-styles">\n${css}\n</style>`,
  '<div id="root"></div>',
  `<script>\n${boot}\n</script>`,
  `<script>\n${js}\n</script>`,
  '',
].join('\n');

// 5. Checks: no document tags of its own (outside the inline scripts), no service worker, size.
const outsideScripts = page.replace(/<script>[\s\S]*?<\/script>/g, '');
for (const tag of [/<!doctype/i, /<html[\s>]/i, /<head[\s>]/i, /<body[\s>]/i])
  if (tag.test(outsideScripts)) fail(`the page has its own ${tag.source} tag`);
if (/serviceWorker\.register/.test(page)) fail('the page registers a service worker');
if (page.length > LIMIT) fail(`the page is ${mb(page.length)}, over the 16 MB limit`);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'index.html'), page);
if (!process.argv.includes('--keep')) rmSync(spaDir, { recursive: true, force: true });
console.log(
  `build-artifact: ${join(outDir, 'index.html')} ${mb(statSync(join(outDir, 'index.html')).size)} (${inlinedAssets} images and loops, and ${FONTS.length} fonts inlined)`,
);

function asciiOnly(text) {
  return text.replace(
    /[^\x00-\x7f]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}
function mb(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
function fail(message) {
  console.error(`build-artifact: ${message}`);
  process.exit(1);
}
