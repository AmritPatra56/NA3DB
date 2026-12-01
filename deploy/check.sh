#!/bin/sh
# Every check before a merge or deploy, on your own computer (10.21):
# server tests, client tests, lint, build, then the browser tests on desktop and phone.
# Stops at the first failure. Run from anywhere: deploy/check.sh
set -eu
cd "$(dirname "$0")/.."

ENV_TEST="${NA3DB_ENV_TEST:-../interface/.env.test}"
LOG="$(mktemp)"
trap 'rm -f "$LOG"' EXIT

echo "== Server tests"
node --env-file="$ENV_TEST" --test "*.test.js" "db/*.test.js" > "$LOG" 2>&1 \
  || { tail -40 "$LOG"; exit 1; }
grep -E "^ℹ (pass|fail)" "$LOG"

echo "== Client tests, lint and build"
(cd client && npx vitest run --reporter=dot && npx eslint src test && npm run build > /dev/null)

echo "== Browser tests (desktop and phone)"
npx playwright test

echo "All checks passed."
