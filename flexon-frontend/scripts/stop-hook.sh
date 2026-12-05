#!/usr/bin/env bash
# Stop hook for the FLEXON frontend.
# Runs `npm run verify` only when code under flexon-frontend/ changed since the
# last green verify, and blocks finishing (exit 2) when it fails.
# Doc-only changes (docs/, reference/, *.md) never trigger a run.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 0
[ -f package.json ] || exit 0            # scaffold not there yet
[ -d node_modules ] || exit 0            # dependencies not installed: nothing to verify with
[ "${FLEXON_SKIP_VERIFY:-0}" = "1" ] && exit 0

CACHE="$ROOT/.cache"; mkdir -p "$CACHE"
STAMP="$CACHE/verify-stamp"; FAILS="$CACHE/verify-fails"

# Fingerprint of every tracked or untracked code file (content-based).
fingerprint() {
  git ls-files -co --exclude-standard -- . \
    ':!docs' ':!reference' ':!*.md' ':!.cache' 2>/dev/null \
    | LC_ALL=C sort | while IFS= read -r f; do
        [ -f "$f" ] && printf '%s %s\n' "$(git hash-object -- "$f" 2>/dev/null)" "$f"
      done | git hash-object --stdin
}

NOW="$(fingerprint)"
[ -f "$STAMP" ] && [ "$(cat "$STAMP")" = "$NOW" ] && exit 0   # nothing changed since last green run

LOG="$CACHE/verify-last.log"
if npm run --silent verify >"$LOG" 2>&1; then
  echo "$NOW" >"$STAMP"; rm -f "$FAILS"; exit 0
fi

N=$(( $(cat "$FAILS" 2>/dev/null || echo 0) + 1 )); echo "$N" >"$FAILS"
if [ "$N" -gt 5 ]; then
  echo "flexon verify has failed $N times in a row; letting the session stop. Fix before handover. Log: $LOG" >&2
  exit 0
fi
{
  echo "flexon-frontend: npm run verify FAILED (attempt $N). Fix it before finishing."
  echo "--- last 60 lines of $LOG ---"
  tail -n 60 "$LOG"
} >&2
exit 2
