#!/usr/bin/env bash
# One command that says whether the web app is healthy:
# typecheck -> lint -> unit tests -> web export with the mock (with the PWA step)
# -> a Supabase export that must hold no mock code (SEC-07, SEC-08).
# Stops at the first failure with a non-zero exit code. Works from any directory.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

started=$(date +%s)
current="(none)"

banner() {
  current="$1"
  printf '\n==================================================================\n'
  printf '  %s\n' "$1"
  printf '==================================================================\n'
}

finish() {
  local code=$?
  local elapsed=$(( $(date +%s) - started ))
  printf '\n'
  if [ "$code" -eq 0 ]; then
    printf 'VERIFY PASS  (%ss)\n' "$elapsed"
  else
    printf 'VERIFY FAIL  at step: %s  (exit %s, %ss)\n' "$current" "$code" "$elapsed"
  fi
}
trap finish EXIT

banner "1/5  Typecheck (tsc --noEmit)"
npm run --silent typecheck

banner "2/5  Lint (eslint)"
npm run --silent lint

banner "3/5  Unit tests (jest)"
npm run --silent test

banner "4/5  Web export, mock adapter (expo export + PWA step)"
EXPO_PUBLIC_API_ADAPTER=mock npm run --silent build:web

banner "5/5  Supabase export carries no mock (SEC-08)"
supabase_dir="${DIST_DIR:-dist}-supabase-check"
EXPO_PUBLIC_API_ADAPTER=supabase DIST_DIR="$supabase_dir" npm run --silent build:web
# Strings only the mock has: the demo login code, the test hook, the mock store's leader lock, the Demo dock (D-27).
for needle in 482913 __FLEXON_MOCK__ flexon-mock-leader demo-sheet; do
  if grep -rlq -- "$needle" "$supabase_dir/_expo" "$supabase_dir"/*.html; then
    printf 'The Supabase bundle contains the mock-only string "%s"\n' "$needle"
    exit 1
  fi
done
printf 'Supabase bundle: no mock code\n'
