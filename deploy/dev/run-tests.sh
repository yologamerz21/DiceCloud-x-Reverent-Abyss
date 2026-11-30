#!/bin/bash
# RA: run the server test suite on a committed branch.
# Expects the repo mounted read-only at /src, a work volume at /work and an output folder at /out.
# Usage (inside the dicecloud-test image): run-tests <branch> [<branch> ...]
# Each branch's full log is written to /out/test-<branch with / replaced by _>.log.
set -e
[ $# -gt 0 ] || set -- ra-main
[ -d /work/repo/.git ] || git clone -q /src /work/repo
for B in "$@"; do
  echo "== $B"
  cd /work/repo
  git fetch -q origin "$B"
  git checkout -q -f -B testrun FETCH_HEAD
  git clean -qfd -e node_modules
  cd app
  meteor npm ci --no-audit --no-fund >/dev/null 2>&1
  LOG="/out/test-${B//\//_}.log"
  TEST_CLIENT=0 meteor test --once --driver-package meteortesting:mocha --port 3100 > "$LOG" 2>&1 || true
  sed 's/\x1b\[[0-9;]*m//g' "$LOG" | grep -E "[0-9]+ (passing|failing|pending)" || echo "no summary - see $LOG"
  sed 's/\x1b\[[0-9;]*m//g' "$LOG" | sed 's/^[IW][0-9-]*:[0-9:.()]*? //' | grep -E "^  [0-9]+\) " || true
done
