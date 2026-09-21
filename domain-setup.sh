#!/usr/bin/env bash
# Make the domain work: put nginx on port 80 (HTTP now, HTTPS after certbot),
# rebuild the frontend to call the API same-origin at /api, start nginx,
# and ensure admin + a demo student exist. Run on the server from repo root.
set -uo pipefail
cd "$HOME/CODE-QUEST-IEEE-Coding-Platform"
COMPOSE=docker-compose.direct.yml

echo "== refresh source =="
rm -rf _new && mkdir _new
tar -xzf ~/cq-src.tar.gz -C _new
cp -rf _new/backend/* backend/
cp -rf _new/frontend/* frontend/
cp -rf _new/deploy/* deploy/ 2>/dev/null || true
cp -f _new/docker-compose.direct.yml . 2>/dev/null || true

echo "== point frontend API at same-origin /api, CORS at domain =="
# Update .env in place.
sed -i 's#^NEXT_PUBLIC_API_BASE=.*#NEXT_PUBLIC_API_BASE=/api#' .env
sed -i 's#^CORS_ORIGIN=.*#CORS_ORIGIN=http://ieee-code.sanjivaniuniversity.com#' .env
grep -q '^NEXT_PUBLIC_API_BASE=' .env || echo 'NEXT_PUBLIC_API_BASE=/api' >> .env

echo "== rebuild frontend (no cache) so /api base is baked in =="
sudo docker compose -f "$COMPOSE" build --no-cache frontend

echo "== start everything incl nginx on :80 =="
sudo docker compose -f "$COMPOSE" up -d

sleep 8
echo "== ensure admin + demo student exist =="
sudo docker compose -f "$COMPOSE" exec -T postgres \
  psql -U codequest -d codequest -c "DELETE FROM users WHERE username='admin' OR email='admin@ieee.local';" || true
sudo docker compose -f "$COMPOSE" exec -T backend /app/codequest seed || true

echo "== status =="
sudo docker ps --filter name=codequest --format '{{.Names}} {{.Status}} {{.Ports}}'
echo "LOCAL_DOMAIN_TEST=$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: ieee-code.sanjivaniuniversity.com' http://localhost/)"
echo "DOMAIN_SETUP_DONE"
