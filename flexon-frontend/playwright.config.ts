import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests run against the built static export in dist/, served by
 * scripts/serve-dist.mjs (the same URL rules as production nginx).
 * Build first: `npm run build:web`, then `npm run e2e`.
 */
const port = Number(process.env.PORT ?? 4321);
const distDir = process.env.DIST_DIR ?? 'dist';

// SEC-07: the suite drives the mock adapter (`__FLEXON_MOCK__`), so it runs only against a build that names it:
// `EXPO_PUBLIC_API_ADAPTER=mock npm run build:web` (or `npm run build:web -- --adapter mock`).
process.env.EXPO_PUBLIC_API_ADAPTER = 'mock';
const buildInfo = join(__dirname, distDir, '.nginx', 'build.json');
const builtWith = existsSync(buildInfo) ? (JSON.parse(readFileSync(buildInfo, 'utf8')) as { adapter?: string }).adapter : undefined;
// A build from before the guard has no build.json; it was a mock build, since the mock was the default then.
if (builtWith !== undefined && builtWith !== 'mock') {
  throw new Error(`${distDir} was built with the ${builtWith} adapter; e2e needs EXPO_PUBLIC_API_ADAPTER=mock npm run build:web`);
}
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  // e2e/tmp holds agents' scratch specs: never part of the suite. e2e/artifact runs on its own config
  // (playwright.artifact.config.ts) against the one-file review artifact.
  testIgnore: ['tmp/**', 'artifact/**'],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL,
    browserName: 'chromium',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone-390', use: { viewport: { width: 390, height: 844 } } },
    { name: 'tablet-768', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'desktop-1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'node scripts/serve-dist.mjs',
    url: baseURL,
    env: { PORT: String(port), DIST_DIR: distDir, EXPO_PUBLIC_API_ADAPTER: 'mock' },
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
