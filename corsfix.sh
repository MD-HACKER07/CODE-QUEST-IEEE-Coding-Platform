#!/usr/bin/env bash
# Make the app reachable cleanly via nginx (port 80) on both the domain and the
# IP, with no CORS problems (frontend calls same-origin /api). Rebuild backend
# (multi-origin CORS) + frontend (/api base), restart everything incl nginx.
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

echo "== env: /api base + allow domain and IP:80 origins =="
sed -i 's#^NEXT_PUBLIC_API_BASE=.*#NEXT_PUBLIC_API_BASE=/api#' .env
grep -q '^NEXT_PUBLIC_API_BASE=' .env || echo 'NEXT_PUBLIC_API_BASE=/api' >> .env
sed -i 's#^CORS_ORIGIN=.*#CORS_ORIGIN=http://ieee-code.sanjivaniuniversity.com,https://ieee-code.sanjivaniuniversity.com,http://130.210.43.50#' .env
grep -q '^CORS_ORIGIN=' .env || echo 'CORS_ORIGIN=http://130.210.43.50' >> .env

echo "== rebuild backend + frontend (no cache) =="
sudo docker compose -f "$COMPOSE" build --no-cache backend frontend

echo "== restart all (incl nginx on :80) =="
sudo docker compose -f "$COMPOSE" up -d

sleep 8
echo "== ensure admin + student =="
sudo docker compose -f "$COMPOSE" exec -T postgres psql -U codequest -d codequest -c "DELETE FROM users WHERE username='admin' OR email='admin@ieee.local';" || true
sudo docker compose -f "$COMPOSE" exec -T backend /app/codequest seed || true

echo "== verify via nginx (port 80, IP host) =="
echo "HOME=$(curl -s -o /dev/null -w '%{http_code}' http://localhost/)"
echo "APIHEALTH=$(curl -s http://localhost/api/health)"
LOGINBODY='{"identifier":"2124UCSM2999","password":"student123","session_id":"t"}'
echo "LOGIN=$(curl -s -X POST http://localhost/api/auth/login -H 'Content-Type: application/json' -d "$LOGINBODY" -o /dev/null -w '%{http_code}')"
echo "CORSFIX_DONE"
