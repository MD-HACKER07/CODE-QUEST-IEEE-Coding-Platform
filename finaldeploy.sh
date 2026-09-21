#!/usr/bin/env bash
# Final layout: nginx is the single entry point on 80 + 8090 (+443 later).
# Frontend built with /api (same-origin). No CORS. Rebuild frontend no-cache so
# the :8091 reference is gone, recreate everything, verify via 8090.
set -uo pipefail
cd "$HOME/CODE-QUEST-IEEE-Coding-Platform"
C=docker-compose.direct.yml

echo "== refresh source =="
rm -rf _new && mkdir _new
tar -xzf ~/cq-src.tar.gz -C _new
cp -rf _new/backend/* backend/ 2>/dev/null || true
cp -rf _new/frontend/* frontend/ 2>/dev/null || true
cp -rf _new/deploy/* deploy/ 2>/dev/null || true
cp -f _new/docker-compose.direct.yml . 2>/dev/null || true

echo "== ensure /api base in .env =="
sed -i 's#^NEXT_PUBLIC_API_BASE=.*#NEXT_PUBLIC_API_BASE=/api#' .env
grep -q '^NEXT_PUBLIC_API_BASE=' .env || echo 'NEXT_PUBLIC_API_BASE=/api' >> .env

echo "== rebuild frontend (no cache) so :8091 is gone =="
sudo docker compose -f "$C" build --no-cache frontend

echo "== recreate the whole stack (nginx now owns 8090) =="
sudo docker compose -f "$C" up -d --force-recreate

sleep 10
{
  echo "== verify on 8090 (nginx) =="
  echo "HOME8090=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8090/)"
  echo "API8090=$(curl -s http://localhost:8090/api/health)"
  echo "HOME80=$(curl -s -o /dev/null -w '%{http_code}' http://localhost/)"
  echo "API80=$(curl -s http://localhost/api/health)"
  echo "bundle_has_8091:"
  curl -s http://localhost:8090/login | grep -o '/_next/static/chunks/[a-zA-Z0-9/_.-]*\.js' | head -6 | while read -r p; do
    curl -s "http://localhost:8090$p" | grep -oq 'http://130.210.43.50:8091' && echo "  STILL PRESENT in $p"
  done
  echo "  (no lines above = clean)"
  echo "PS:"
  sudo docker ps --filter name=codequest --format '{{.Names}} {{.Status}} {{.Ports}}'
} > "$HOME/fd.txt" 2>&1
echo FINALDEPLOY_DONE
