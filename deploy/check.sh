#!/bin/sh
# Every check before a merge or deploy, on your own computer (10.21):
# server tests, loader tests, client tests, lint, build, then the browser tests on desktop and phone.
# Stops at the first failure. Run from anywhere: deploy/check.sh
set -eu
cd "$(dirname "$0")/.."

# .env.test in the repo root, as section 7 of the README sets it up.
ENV_TEST="${NA3DB_ENV_TEST:-.env.test}"
LOG="$(mktemp)"
trap 'rm -f "$LOG"' EXIT

echo "== Server tests"
node --env-file="$ENV_TEST" --test "*.test.js" "db/*.test.js" > "$LOG" 2>&1 \
  || { tail -40 "$LOG"; exit 1; }
grep -E "^ℹ (pass|fail)" "$LOG"

# After the server tests, never during: they expect only the 120 seed entries.
# The fixtures go out again even when a test fails.
echo "== Base pair tests (NApair fixtures)"
python3 db/load_test_fixtures.py --env "$ENV_TEST" > "$LOG" 2>&1 || { tail -40 "$LOG"; exit 1; }
if node --env-file="$ENV_TEST" --test "fixture_tests/*.test.js" > "$LOG" 2>&1; then fixtures=ok; else fixtures=failed; fi
python3 db/load_test_fixtures.py --env "$ENV_TEST" --remove > /dev/null 2>&1
[ "$fixtures" = ok ] || { tail -40 "$LOG"; exit 1; }
grep -E "^ℹ (pass|fail)" "$LOG"

# After the server tests, never during: the loader tests add a made-up entry to the test database.
echo "== Loader tests (Python)"
ENV_ABS="$(realpath "$ENV_TEST")"
(cd db && NA3DB_ENV_TEST="$ENV_ABS" python3 -m unittest test_load_napair test_load_cif test_load_safety \
   test_load_layouts_2d test_make_layouts_2d > "$LOG" 2>&1) || { tail -40 "$LOG"; exit 1; }
grep -E "^(Ran|OK)" "$LOG"

echo "== Client tests, lint and build"
(cd client && npx vitest run --reporter=dot && npx eslint src test && npm run build > /dev/null)

echo "== Browser tests (desktop and phone)"
npx playwright test

echo "All checks passed."
