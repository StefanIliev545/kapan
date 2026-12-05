#!/usr/bin/env bash
# --strict also enforces a zero-warning ESLint run and the duplication threshold.
set -euo pipefail
cd "$(dirname "$0")/.."

if (( $# > 1 )); then echo "Usage: $0 [--strict]" >&2; exit 2; fi
case "${1:-}" in
  "") lint_args=(--quiet) ;;
  --strict) lint_args=(--max-warnings 0) ;;
  *) echo "Usage: $0 [--strict]" >&2; exit 2 ;;
esac

yarn next:check-types
yarn next:lint "${lint_args[@]}"
yarn next:test --maxWorkers=2
if [[ ${1:-} == --strict ]]; then yarn quality:duplicates; fi
if [[ -n $(git status --porcelain --untracked-files=all -- '*.sol') ]]; then yarn hardhat:compile; fi
git diff --stat HEAD
