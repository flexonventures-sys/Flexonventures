import { defineConfig } from '@playwright/test';

/**
 * The review artifact's proof (D-27): dist-artifact/index.html as a claude.ai artifact frame serves it, through
 * scripts/serve-artifact.mjs (a deep path, a document skeleton around the file, a strict CSP, every other path 404).
 * Build first: `node scripts/build-artifact.mjs`, then `npx playwright test -c playwright.artifact.config.ts`.
 */
const port = Number(process.env.PORT ?? 4961);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e/artifact',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results-artifact',
  use: { baseURL, browserName: 'chromium', trace: 'off', screenshot: 'only-on-failure' },
  projects: [
    { name: 'phone-390', use: { viewport: { width: 390, height: 844 } } },
    { name: 'desktop-1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'node scripts/serve-artifact.mjs',
    url: `${baseURL}/x/y/z/index.html`,
    env: { PORT: String(port), DIST_DIR: process.env.DIST_DIR ?? 'dist-artifact' },
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
