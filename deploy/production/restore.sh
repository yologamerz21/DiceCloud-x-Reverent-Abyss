#!/bin/sh
# Restores a backup made by backup.sh, replacing the live database and uploaded
# files. Usage, from deploy/production:
#   sh restore.sh 20261116-031500
set -eu
cd "$(dirname "$0")"

stamp="${1:?usage: restore.sh <stamp>, e.g. 20261116-031500 (see ls backups)}"
db="backups/mongo-$stamp.archive.gz"
files="backups/files-$stamp.tar.gz"
for f in "$db" "$files"; do
  [ -f "$f" ] || { echo "Missing $f"; exit 1; }
done

printf 'This replaces the live database and uploads with backup %s. Type yes to continue: ' "$stamp"
read -r answer
[ "$answer" = yes ] || { echo "Cancelled"; exit 1; }

echo "==> Stopping the app"
docker compose stop dicecloud

echo "==> Restoring the database"
docker compose exec -T mongo sh -c \
  'mongorestore --quiet --archive --gzip --drop --nsInclude "dicecloud.*" -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' \
  < "$db"

echo "==> Restoring uploaded files"
docker compose run --rm --no-deps -T --entrypoint sh dicecloud \
  -c 'find /data/files -mindepth 1 -delete && tar -xzf - -C /data' \
  < "$files"

echo "==> Starting the app"
docker compose start dicecloud
echo "Restored $stamp"
