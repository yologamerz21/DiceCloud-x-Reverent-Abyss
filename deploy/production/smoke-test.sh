#!/bin/sh
# Checks the running production stack. Run on the A1 from deploy/production.
set -u
cd "$(dirname "$0")"

domain="$(sed -n 's/^DOMAIN=//p' .env)"

echo "==> Containers"
docker compose ps

echo "==> Mongo replica set (with authentication)"
docker compose exec -T mongo sh -c \
  'mongosh --quiet -u root -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --eval "rs.status().members.map(m => m.name + \" \" + m.stateStr).join(\"\n\")"'

echo "==> Waiting for the app on 127.0.0.1:3000"
i=0
until code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/status)" && [ "$code" = 200 ]; do
  i=$((i + 1))
  if [ "$i" -ge 30 ]; then
    echo "FAIL /api/status returned ${code:-nothing} after 150s. Last app logs:"
    docker compose logs --tail 50 dicecloud
    exit 1
  fi
  sleep 5
done
echo "OK   app is up"

echo "==> Uploads volume is writable by the app"
docker compose exec -T dicecloud sh -c 'touch /data/files/.write-test && rm /data/files/.write-test' \
  && echo "OK   /data/files" || { echo "FAIL /data/files is not writable"; exit 1; }

echo "==> HTTPS at https://$domain"
if curl -s --max-time 20 "https://$domain/" | grep -qi "<html"; then
  echo "OK   site served over HTTPS"
else
  echo "FAIL https://$domain did not answer. Check DNS, the firewall (README.md step 3) and: docker compose logs caddy"
  exit 1
fi

echo "==> Memory use"
docker stats --no-stream --format "{{.Name}}: {{.MemUsage}} ({{.CPUPerc}} CPU)"

echo "Automated checks passed. Now do the manual checks in README.md step 8."
