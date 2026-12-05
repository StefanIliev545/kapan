#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

git status --short --branch
yarn next:check-types
yarn next:lint --quiet
if command -v beads >/dev/null; then
  beads ready
elif command -v bd >/dev/null; then
  bd ready
fi
