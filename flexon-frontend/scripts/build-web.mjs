// Builds the static web export into DIST_DIR (default dist), then makes it an
// installable web app. Cross-platform: works the same in PowerShell and bash.
//
// The adapter must be named (SEC-07): there is no default, so a production
// build can never ship the mock by accident.
//   npm run build:web -- --adapter mock        demo, unit and e2e builds
//   npm run build:web -- --adapter supabase    production
// or set EXPO_PUBLIC_API_ADAPTER (bash: EXPO_PUBLIC_API_ADAPTER=mock npm run build:web;
// PowerShell: $env:EXPO_PUBLIC_API_ADAPTER='mock'; npm run build:web).
// DIST_DIR=dist-a picks a separate output folder.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ADAPTERS = ['mock', 'supabase', 'live'];
const flag = process.argv.indexOf('--adapter');
const adapter = flag === -1 ? process.env.EXPO_PUBLIC_API_ADAPTER : process.argv[flag + 1];
if (!ADAPTERS.includes(adapter ?? '')) {
  console.error(
    `build-web: name the API adapter: --adapter mock (demo and tests) or --adapter supabase (production), or set EXPO_PUBLIC_API_ADAPTER. Got: ${adapter === undefined || adapter === '' ? 'nothing' : JSON.stringify(adapter)}.`,
  );
  process.exit(1);
}
console.log(`build-web: API adapter "${adapter}"`);

const outDir = process.env.DIST_DIR || 'dist';
const env = { ...process.env, EXPO_PUBLIC_API_ADAPTER: adapter };
const run = (cmd, args) => {
  const result = spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
};
run('npx', ['expo', 'export', '-p', 'web', '--output-dir', outDir]);
run('node', ['scripts/postexport-pwa.mjs']);
// Which adapter this export holds, outside the web root's served files: Playwright refuses to test anything but a mock build.
mkdirSync(join(outDir, '.nginx'), { recursive: true });
writeFileSync(join(outDir, '.nginx', 'build.json'), `${JSON.stringify({ adapter })}\n`);
