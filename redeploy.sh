#!/usr/bin/env bash
# Refresh source from the uploaded archive and rebuild backend + frontend with
# no cache (busts stale Next bundle), then restart. Run on the server.
set -uo pipefail
cd "$HOME/CODE-QUEST-IEEE-Coding-Platform"

echo "== refresh source =="
rm -rf _new && mkdir _new
tar -xzf ~/cq-src.tar.gz -C _new
cp -rf _new/backend/* backend/
cp -rf _new/frontend/* frontend/
cp -f _new/docker-compose.direct.yml . 2>/dev/null || true

echo "== rebuild (no cache) =="
sudo docker compose -f docker-compose.direct.yml build --no-cache backend frontend

echo "== restart =="
sudo docker compose -f docker-compose.direct.yml up -d backend frontend

sleep 6
echo "== status =="
sudo docker ps --filter name=codequest --format '{{.Names}} {{.Status}}'
echo "FRONT=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8090/)"
echo "HEALTH=$(curl -s http://localhost:8091/health)"
echo "REDEPLOY_DONE"
