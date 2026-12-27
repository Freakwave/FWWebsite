#!/usr/bin/env bash
set -euo pipefail

# Zero-touch safety guard for AI-generated CI fixes.
# Compares the current working tree (staged + unstaged + untracked changes)
# against HEAD (or an optional base ref passed as $1).

BASE_REF="${1:-HEAD}"

# Collect changed paths (tracked against BASE_REF, plus untracked files).
CHANGED_FILES="$(
  {
    git diff --name-only "$BASE_REF"
    git ls-files --others --exclude-standard
  } | sort -u
)"

if [ -z "$CHANGED_FILES" ]; then
  echo "::error::AI diff guard failed: no changes were produced."
  exit 1
fi

# 1. Block modifications to CI, deployment, config, and dependency manifests.
PROTECTED_PATTERN='^(\.github/|deploy/|Dockerfile$|compose\.yaml$|package\.json$|package-lock\.json$|AGENTS\.md$|playwright\.config\.js$|vitest\.config\.js$|vite\.config\.js$)'
PROTECTED_HITS="$(printf '%s\n' "$CHANGED_FILES" | grep -E "$PROTECTED_PATTERN" || true)"
if [ -n "$PROTECTED_HITS" ]; then
  echo "::error::AI diff guard failed: protected files were modified:"
  printf '%s\n' "$PROTECTED_HITS"
  exit 1
fi

# 2. Block deleting files under tests/.
DELETED_TESTS="$(git diff --name-only --diff-filter=D "$BASE_REF" -- tests/)"
if [ -n "$DELETED_TESTS" ]; then
  echo "::error::AI diff guard failed: test files were deleted:"
  printf '%s\n' "$DELETED_TESTS"
  exit 1
fi

# 3. Block weakening tests (skip/only/fixme/xit/xdescribe/eslint-disable) in added lines under tests/.
ADDED_TEST_LINES="$(
  {
    git diff -U0 "$BASE_REF" -- tests/ | grep -E '^\+[^+]' | sed 's/^+//' || true
    while IFS= read -r untracked; do
      [ -n "$untracked" ] && cat "$untracked" || true
    done < <(git ls-files --others --exclude-standard -- tests/)
  }
)"

WEAKENED_PATTERN='\b(test|describe|it)\.(skip|only|fixme)\b|\b(xit|xdescribe|fit|fdescribe)\s*\(|eslint-disable'
WEAKENED_HITS="$(printf '%s\n' "$ADDED_TEST_LINES" | grep -E "$WEAKENED_PATTERN" || true)"
if [ -n "$WEAKENED_HITS" ]; then
  echo "::error::AI diff guard failed: forbidden test-weakening pattern detected:"
  printf '%s\n' "$WEAKENED_HITS"
  exit 1
fi

echo "AI diff guard passed."
printf 'Changed files:\n%s\n' "$CHANGED_FILES"
