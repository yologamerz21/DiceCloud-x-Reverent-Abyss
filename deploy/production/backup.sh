#!/bin/sh
# Backs up the database and uploaded files into ./backups, keeping the newest
# 14 of each. Run from deploy/production, by hand or from cron (README.md).
# Copy the backups off the instance too: they don't survive losing it.
set -eu
cd "$(dirname "$0")"

stamp="$(date +%Y%m%d-%H%M%S)"
mkdir -p backups

echo "==> Database"
# The root password is read inside the container, so it never goes on this
# host's command line
docker compose exec -T mongo sh -c \
  'mongodump --quiet --archive --gzip --db dicecloud -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' \
  > "backups/mongo-$stamp.archive.gz"

echo "==> Uploaded files"
docker compose exec -T dicecloud tar -czf - -C /data files > "backups/files-$stamp.tar.gz"

# Keep the newest 14 of each
ls -1t backups/mongo-*.archive.gz | tail -n +15 | xargs -r rm --
ls -1t backups/files-*.tar.gz | tail -n +15 | xargs -r rm --

ls -l "backups/mongo-$stamp.archive.gz" "backups/files-$stamp.tar.gz"
echo "Backup $stamp done"
