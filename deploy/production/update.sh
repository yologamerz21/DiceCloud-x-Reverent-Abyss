#!/bin/sh
# Updates the running app to the latest ra-main, in one command, on the A1.
#
#   sh update.sh                  # normal update
#   sh update.sh --force-build    # build a fresh bundle even if one exists
#   sh update.sh --refresh-docs   # also reload the in-app docs (README.md step 11)
#
# Needs: this kit running from a git clone of the repo, and the GitHub CLI
# signed in (gh auth login) with access to the repo's Actions.
#
# What it does:
#  1. git pull the branch (default ra-main; override with BRANCH=...)
#  2. find a successful "Build server bundle" run for that exact commit whose
#     artifact hasn't expired (GitHub keeps them 7 days); if there isn't one,
#     start the workflow (the same manual trigger as the Actions tab) and wait
#  3. download app.tar.gz straight into dist/
#  4. back up, rebuild only the app container, run the smoke test
set -eu
cd "$(dirname "$0")"

BRANCH="${BRANCH:-ra-main}"
WORKFLOW=build-bundle.yml
ARTIFACT=app-bundle
FORCE_BUILD=no
REFRESH_DOCS=no
for arg in "$@"; do
  case "$arg" in
    --force-build) FORCE_BUILD=yes ;;
    --refresh-docs) REFRESH_DOCS=yes ;;
    -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)"; exit 2 ;;
  esac
done

fail() { echo "FAIL $*"; exit 1; }

command -v gh >/dev/null 2>&1 || fail "the GitHub CLI (gh) is not installed"
gh auth status >/dev/null 2>&1 || fail "gh is not signed in; run: gh auth login"
git rev-parse --show-toplevel >/dev/null 2>&1 \
  || fail "this folder is not a git clone; clone the repo and run update.sh from its deploy/production folder"
[ -f .env ] || fail ".env is missing here; copy it from your old kit folder (README.md step 5)"
[ -f mongo-keyfile ] || fail "mongo-keyfile is missing here; copy it from your old kit folder (README.md step 5)"

echo "==> Updating the code to origin/$BRANCH"
git fetch --quiet --tags origin "$BRANCH"
current="$(git rev-parse --abbrev-ref HEAD)"
[ "$current" = "$BRANCH" ] || git checkout --quiet "$BRANCH"
git merge --quiet --ff-only "origin/$BRANCH" \
  || fail "the clone has local commits on $BRANCH that aren't on GitHub; sort that out first"
sha="$(git rev-parse HEAD)"
echo "     at $(git log -1 --format='%h %s')"

# The TAC version shown in the app (README.md "Version numbers")
CONTAINER_VERSION="$(git describe --tags --match 'tac-v*' --long --always)"
CONTAINER_BRANCH="$BRANCH"
export CONTAINER_VERSION CONTAINER_BRANCH
if tag="$(git describe --tags --match 'tac-v*' --exact-match 2>/dev/null)"; then
  echo "     version ${tag#tac-}"
else
  echo "WARN this commit has no tac-v tag, so the app will show a +N version or \"dev\"."
  echo "     To release it as a numbered version, tag it first (e.g. git tag tac-v1.1.0 && git push origin tac-v1.1.0)."
fi

repo="$(gh repo view --json nameWithOwner -q .nameWithOwner)"

# A run for this exact commit whose bundle can still be downloaded, or nothing
find_reusable_run() {
  for id in $(gh run list --workflow "$WORKFLOW" --branch "$BRANCH" --status success \
      --limit 20 --json databaseId,headSha \
      -q "map(select(.headSha == \"$sha\")) | .[].databaseId"); do
    live="$(gh api "repos/$repo/actions/runs/$id/artifacts" \
      -q "[.artifacts[] | select(.name == \"$ARTIFACT\" and .expired == false)] | length")"
    if [ "$live" -gt 0 ]; then echo "$id"; return; fi
  done
}

run_id=""
if [ "$FORCE_BUILD" = no ]; then
  run_id="$(find_reusable_run)"
fi

if [ -n "$run_id" ]; then
  echo "==> Reusing the bundle already built for this commit (run $run_id)"
else
  echo "==> Starting the \"Build server bundle\" workflow on $BRANCH (20-45 minutes)"
  started="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  gh workflow run "$WORKFLOW" --ref "$BRANCH"
  # The new run takes a few seconds to appear
  i=0
  while [ -z "$run_id" ]; do
    i=$((i + 1))
    [ "$i" -le 30 ] || fail "the workflow run didn't appear; check the Actions tab on GitHub"
    sleep 4
    run_id="$(gh run list --workflow "$WORKFLOW" --branch "$BRANCH" --event workflow_dispatch \
      --limit 10 --json databaseId,headSha,createdAt \
      -q "map(select(.headSha == \"$sha\" and .createdAt >= \"$started\")) | .[0].databaseId // empty")"
  done
  echo "     run $run_id: https://github.com/$repo/actions/runs/$run_id"
  gh run watch "$run_id" --exit-status --interval 30 \
    || fail "the bundle build failed; see https://github.com/$repo/actions/runs/$run_id"
fi

echo "==> Downloading app.tar.gz"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
gh run download "$run_id" --name "$ARTIFACT" --dir "$tmp"
[ -f "$tmp/app.tar.gz" ] || fail "the downloaded artifact has no app.tar.gz"
mkdir -p dist
mv "$tmp/app.tar.gz" dist/app.tar.gz
ls -l dist/app.tar.gz

echo "==> Backing up"
sh backup.sh

echo "==> Rebuilding the app (the database and uploads are kept)"
docker compose up -d --build dicecloud

if [ "$REFRESH_DOCS" = yes ]; then
  echo "==> Reloading the in-app docs"
  docker compose exec -T mongo sh -c \
    'mongosh --quiet -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin dicecloud --eval "db.docs.deleteMany({})"'
  docker compose restart dicecloud
fi

echo "==> Checking"
sh smoke-test.sh
echo "Updated to $(git log -1 --format='%h %s')"
