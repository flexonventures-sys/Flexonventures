#!/usr/bin/env node
// Serves dist-artifact/index.html the way a claude.ai artifact frame does, for the Playwright proof
// (e2e/artifact, playwright.artifact.config.ts): wrapped in a minimal document skeleton, at a deep path the web
// app does not know, under a strict CSP, and nothing else (a reload of any other path is a 404, as in the frame).
//
//   /x/y/z/index.html     the page, wrapped
//   /sandboxed/index.html the same page inside <iframe sandbox="allow-scripts"> (an opaque origin)
//
// Usage: node scripts/serve-artifact.mjs   (PORT, default 4961; DIST_DIR, default dist-artifact)
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, process.env.DIST_DIR || 'dist-artifact', 'index.html');
const port = Number(process.env.PORT ?? 4961);
if (!existsSync(file)) {
  console.error(`${file} not found. Run \`node scripts/build-artifact.mjs\` first.`);
  process.exit(1);
}

const PAGE_PATH = '/x/y/z/index.html';
const CSP =
  "default-src 'self' 'unsafe-inline' data: blob:; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src https://www.youtube-nocookie.com";
const wrap = (body) =>
  `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n</head>\n<body>\n${body}\n</body>\n</html>\n`;

createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': CSP,
    'cache-control': 'no-store',
  };
  if (path === PAGE_PATH) {
    res.writeHead(200, headers);
    res.end(wrap(readFileSync(file, 'utf8')));
  } else if (path === '/sandboxed/index.html') {
    res.writeHead(200, {
      ...headers,
      'content-security-policy': `${CSP.replace('frame-src ', `frame-src 'self' `)}`,
    });
    res.end(
      wrap(
        `<iframe title="FLEXON" sandbox="allow-scripts" src="${PAGE_PATH}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`,
      ),
    );
  } else {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
}).listen(port, '127.0.0.1', () =>
  console.log(`serve-artifact: http://127.0.0.1:${port}${PAGE_PATH}`),
);
