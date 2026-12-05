// Route resolution for the static export, shared by the local server
// (serve-dist.mjs), the service worker and the generated nginx rules, so all
// three agree on which file answers which URL.
//
// Order: exact file -> path.html -> path/index.html -> dynamic shell -> not found.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export const NOT_FOUND_FILE = '/+not-found.html';

/** Paths that are files or nothing: never answered with an HTML shell. */
export const ASSET_PREFIXES = ['/_expo/', '/assets/', '/icons/'];

/** Every file under `dir`, as URL paths (`/play/t/[id].html`), dot-folders skipped. */
export function listFiles(dir, prefix = '') {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const urlPath = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      out.push(...listFiles(join(dir, entry.name), urlPath));
    } else if (entry.isFile()) {
      out.push(urlPath);
    }
  }
  return out.sort();
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Dynamic shells are the exported files with a `[param]` segment, e.g.
 * `/play/t/[id].html`. Each one answers every URL of its shape, so ids created
 * after the build still load on a hard refresh.
 *
 * @param {string[]} files URL paths from `listFiles`
 * @returns {{ file: string, route: string, pattern: string }[]} most specific first
 */
export function findDynamicShells(files) {
  const shells = [];
  for (const file of files) {
    if (!file.endsWith('.html') || !file.includes('[')) continue;
    const route = file.replace(/\/index\.html$/, '').replace(/\.html$/, '');
    const segments = route.split('/').filter(Boolean);
    let staticCount = 0;
    let catchAllCount = 0;
    const parts = segments.map((segment) => {
      if (/^\[\.\.\..+\]$/.test(segment)) {
        catchAllCount += 1;
        return '.+';
      }
      if (/^\[.+\]$/.test(segment)) return '[^/]+';
      staticCount += 1;
      return escapeRegExp(segment);
    });
    shells.push({
      file,
      route,
      pattern: `^/${parts.join('/')}$`,
      staticCount,
      catchAllCount,
      length: segments.length,
    });
  }
  shells.sort(
    (a, b) =>
      b.staticCount - a.staticCount ||
      a.catchAllCount - b.catchAllCount ||
      b.length - a.length ||
      a.file.localeCompare(b.file),
  );
  return shells.map(({ file, route, pattern }) => ({ file, route, pattern }));
}

/** `/play/` -> `/play`; the root stays `/`. */
export function normalisePath(pathname) {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

/**
 * @param {string} pathname decoded URL path
 * @param {Set<string>} fileSet URL paths that exist
 * @param {{ file: string, pattern: string }[]} shells from `findDynamicShells`
 * @returns {{ file: string | null, status: 200 | 404 }}
 */
export function resolveRoute(pathname, fileSet, shells) {
  const path = normalisePath(pathname);
  if (fileSet.has(path)) return { file: path, status: 200 };
  if (ASSET_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return { file: null, status: 404 };
  }
  if (path === '/') {
    if (fileSet.has('/index.html')) return { file: '/index.html', status: 200 };
  } else {
    if (fileSet.has(`${path}.html`)) return { file: `${path}.html`, status: 200 };
    if (fileSet.has(`${path}/index.html`)) return { file: `${path}/index.html`, status: 200 };
    for (const shell of shells) {
      if (new RegExp(shell.pattern).test(path)) return { file: shell.file, status: 200 };
    }
  }
  return { file: fileSet.has(NOT_FOUND_FILE) ? NOT_FOUND_FILE : null, status: 404 };
}
