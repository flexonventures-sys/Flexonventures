#!/usr/bin/env node
// Turns the static export in dist/ into an installable web app. Runs after
// `expo export -p web` (see `npm run build:web`). Safe to run twice.
//
//   1. copies the icons from assets/pwa/ to dist/icons/
//   2. writes dist/manifest.webmanifest (colours from src/theme/tokens.ts)
//   3. adds the manifest link, theme-color and touch icon to every exported .html
//   4. writes dist/sw.js: the service worker, with a cache version that is a hash
//      of every precached file
//   5. writes dist/.nginx/routes.conf: the location rules for the dynamic shells
//   6. writes dist/.nginx/security-headers.conf: the CSP (with a hash of every inline
//      script of every page), HSTS and the other security headers (SEC-09).
//      scripts/serve-dist.mjs sends the same headers, so the e2e suite runs under them.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { NOT_FOUND_FILE, findDynamicShells, listFiles } from './lib/static-routes.mjs';
import { tokens } from './lib/tokens.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
// DIST_DIR lets parallel builds use separate folders (default dist).
const distDir = join(root, process.env.DIST_DIR || 'dist');
const iconSource = join(root, 'assets', 'pwa');

if (!existsSync(join(distDir, 'index.html'))) {
  console.error('postexport-pwa: dist/index.html not found. Run `expo export -p web` first.');
  process.exit(1);
}

const themeColor = tokens.brand.nearBlack;

// 1. Icons -------------------------------------------------------------------
const iconFiles = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
mkdirSync(join(distDir, 'icons'), { recursive: true });
for (const file of iconFiles) {
  copyFileSync(join(iconSource, file), join(distDir, 'icons', file));
}

// 2. Manifest ----------------------------------------------------------------
const manifest = {
  name: 'FLEXON',
  short_name: 'FLEXON',
  description:
    'FLEXON, the sports ecosystem: live scores, tournaments, entries, courts, events and venues.',
  id: '/',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  theme_color: themeColor,
  background_color: themeColor,
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    {
      src: '/icons/icon-maskable-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};
writeFileSync(join(distDir, 'manifest.webmanifest'), `${JSON.stringify(manifest, null, 2)}\n`);

// 3. Head tags ---------------------------------------------------------------
const MARKER = '<!--flexon-pwa-->';
const headTags = [
  MARKER,
  '<link rel="manifest" href="/manifest.webmanifest"/>',
  `<meta name="theme-color" content="${themeColor}"/>`,
  '<meta name="mobile-web-app-capable" content="yes"/>',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>',
  '<meta name="apple-mobile-web-app-title" content="FLEXON"/>',
  '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"/>',
].join('');

let files = listFiles(distDir);
let injected = 0;
for (const file of files.filter((name) => name.endsWith('.html'))) {
  const absolute = join(distDir, file);
  const html = readFileSync(absolute, 'utf8');
  if (html.includes(MARKER)) continue;
  if (!html.includes('</head>')) {
    console.error(`postexport-pwa: no </head> in ${file}`);
    process.exit(1);
  }
  writeFileSync(absolute, html.replace('</head>', `${headTags}</head>`));
  injected += 1;
}

// 4. Service worker ----------------------------------------------------------
files = listFiles(distDir);
const shells = findDynamicShells(files);
// The home's picture loops (D-33) are not precached: they load only on screen, never under Save-Data.
const precache = files.filter(
  (file) =>
    file !== '/sw.js' &&
    !file.endsWith('.map') &&
    !file.endsWith('.mp4') &&
    // The PDF reader loads only when an organiser gives IV-AI a PDF.
    !file.startsWith('/vendor/') &&
    file !== '/metadata.json',
);

const hash = createHash('sha256');
for (const file of precache) {
  hash.update(file);
  hash.update(
    createHash('sha256')
      .update(readFileSync(join(distDir, file)))
      .digest(),
  );
}
const version = hash.digest('hex').slice(0, 16);

const config = {
  version,
  precache,
  shells: shells.map(({ file, pattern }) => ({ file, pattern })),
  notFound: NOT_FOUND_FILE,
};
const template = readFileSync(join(here, 'lib', 'sw-template.js'), 'utf8');
writeFileSync(join(distDir, 'sw.js'), `const CONFIG = ${JSON.stringify(config)};\n${template}`);

// 5. nginx rules for the dynamic shells ---------------------------------------
const nginx = [
  '# Generated by scripts/postexport-pwa.mjs from the files in dist/. Do not edit.',
  '# Include inside the server block, before the catch-all `location /`:',
  '#     include /path/to/dist/.nginx/routes.conf;',
  '# Each rule serves a dynamic route shell for ids that were not pre-rendered.',
  '',
  ...shells.map(
    ({ pattern, file }) =>
      `location ~ "${pattern.replace(/\$$/, '/?$')}" { try_files $uri $uri.html "${file}" =404; }`,
  ),
  '',
].join('\n');
mkdirSync(join(distDir, '.nginx'), { recursive: true });
writeFileSync(join(distDir, '.nginx', 'routes.conf'), nginx);

// 6. Security headers ------------------------------------------------------------
// The project URL comes from the build's EXPO_PUBLIC_SUPABASE_URL; without it the placeholder stays, and the
// deploy replaces it (README, deploy step 2). It is a valid host, so a browser reads the policy either way.
const SUPABASE_PLACEHOLDER = 'https://YOUR-PROJECT.supabase.co';
const supabase = (() => {
  if (!process.env.EXPO_PUBLIC_SUPABASE_URL) return SUPABASE_PLACEHOLDER;
  try {
    const url = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL);
    return url.protocol === 'https:' ? url.origin : SUPABASE_PLACEHOLDER;
  } catch {
    return SUPABASE_PLACEHOLDER;
  }
})();
const supabaseSocket = supabase.replace(/^https:/, 'wss:');
const YOUTUBE = 'https://www.youtube-nocookie.com';
const RAZORPAY_CHECKOUT = 'https://checkout.razorpay.com';
const RAZORPAY_API = 'https://api.razorpay.com';

// Every inline script of every page (the saved theme, the service worker registration, Expo's hydrate flag),
// allowed by its hash: no 'unsafe-inline' for scripts.
const inlineScript = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
const scriptHashes = new Set();
for (const file of listFiles(distDir).filter((name) => name.endsWith('.html'))) {
  for (const [, body] of readFileSync(join(distDir, file), 'utf8').matchAll(inlineScript)) {
    if (body.length > 0) scriptHashes.add(`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  }
}
const csp = [
  "default-src 'self'",
  `script-src 'self' ${[...scriptHashes].sort().join(' ')} ${RAZORPAY_CHECKOUT}`,
  // react-native-web writes its styles inline.
  "style-src 'self' 'unsafe-inline'",
  // Photos: data and blob URLs on the device and from the mock, Storage on the backend.
  `img-src 'self' data: blob: ${supabase}`,
  // Fonts are bundled (no Google Fonts at runtime).
  "font-src 'self' data:",
  // The API, Realtime's websocket, and Razorpay Checkout's calls.
  `connect-src 'self' ${supabase} ${supabaseSocket} ${RAZORPAY_API}`,
  // The court stream (C-38) and Razorpay Checkout.
  `frame-src ${YOUTUBE} ${RAZORPAY_CHECKOUT} ${RAZORPAY_API}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' ${RAZORPAY_API}`,
  "frame-ancestors 'none'",
].join('; ');
const stream = `(self "${YOUTUBE}")`;
const permissions = [
  // The referee's scorer keeps the screen on.
  'screen-wake-lock=(self)',
  // What the stream iframe asks for (src/features/play/match/parts.tsx).
  `autoplay=${stream}`,
  `encrypted-media=${stream}`,
  `picture-in-picture=${stream}`,
  `fullscreen=${stream}`,
  `payment=(self "${RAZORPAY_CHECKOUT}" "${RAZORPAY_API}")`,
  // Nothing else is used.
  ...['accelerometer', 'bluetooth', 'camera', 'display-capture', 'geolocation', 'gyroscope', 'hid', 'idle-detection', 'magnetometer', 'microphone', 'midi', 'serial', 'usb', 'browsing-topics'].map((feature) => `${feature}=()`),
].join(', ');
const headers = [
  ['Content-Security-Policy', csp],
  // HTTPS only from the first visit on (the server block already redirects port 80). No includeSubDomains and no
  // preload: the domain owner decides those.
  ['Strict-Transport-Security', 'max-age=31536000'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', permissions],
  // For browsers that predate frame-ancestors.
  ['X-Frame-Options', 'DENY'],
];
const quoteFor = (value) => (value.includes('"') ? `'${value}'` : `"${value}"`);
writeFileSync(
  join(distDir, '.nginx', 'security-headers.conf'),
  [
    '# Generated by scripts/postexport-pwa.mjs from the pages in dist/. Do not edit, except the placeholder below.',
    '# Include at the server level (README, "The server block"):',
    '#     include /path/to/dist/.nginx/security-headers.conf;',
    `# Supabase project URL: ${supabase === SUPABASE_PLACEHOLDER ? `${SUPABASE_PLACEHOLDER} is a placeholder: replace YOUR-PROJECT with the project ref, or build with EXPO_PUBLIC_SUPABASE_URL set.` : `${supabase}, from EXPO_PUBLIC_SUPABASE_URL.`}`,
    '# To try the policy first without enforcing it, rename Content-Security-Policy to Content-Security-Policy-Report-Only.',
    '# No Cache-Control here: the server block chooses it.',
    '',
    ...headers.map(([name, value]) => `add_header ${name} ${quoteFor(value)} always;`),
    '',
  ].join('\n'),
);

const bytes = precache.reduce((sum, file) => sum + readFileSync(join(distDir, file)).length, 0);
console.log(`postexport-pwa: manifest, ${iconFiles.length} icons, head tags in ${injected} pages`);
console.log(
  `postexport-pwa: sw.js version ${version}, ${precache.length} files precached (${(bytes / 1024 / 1024).toFixed(2)} MB), ${shells.length} dynamic shells`,
);
console.log(`postexport-pwa: security-headers.conf, ${scriptHashes.size} inline script hashes, Supabase ${supabase}`);
