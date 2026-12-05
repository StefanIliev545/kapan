#!/usr/bin/env bash
# Exit 1 for maintainability findings, 2 for a failed release check.
set -euo pipefail
cd "$(dirname "$0")/.."

lint_args=()
report=false
status=0
for arg in "$@"; do
  case "$arg" in
    --fix) lint_args+=(--fix) ;;
    --report) report=true; mkdir -p .quality ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

check() {
  local name=$1 severity=$2
  shift 2
  echo "Running $name"
  if "$report"; then
    if "$@" 2>&1 | tee ".quality/$name.txt"; then return; fi
  elif "$@"; then
    return
  fi
  echo "Failed: $name" >&2
  if (( severity > status )); then status=$severity; fi
}

check types 2 yarn next:check-types
check lint 2 yarn next:lint ${lint_args[@]+"${lint_args[@]}"}
check tests 2 yarn next:test --maxWorkers=2
check duplicates 1 yarn quality:duplicates
check circular-deps 1 yarn quality:circular
check unused-code 1 yarn quality:unused
check solidity 2 yarn hardhat:compile
exit "$status"
