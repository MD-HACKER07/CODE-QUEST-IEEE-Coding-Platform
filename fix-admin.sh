#!/usr/bin/env bash
# Rebuild frontend (no cache), delete the old default admin, re-seed the new
# admin@sanjivani.com, and verify login. Run on the server from the repo root.
set -uo pipefail
cd "$HOME/CODE-QUEST-IEEE-Coding-Platform"
C=docker-compose.direct.yml

echo "== refresh source =="
rm -rf _new && mkdir _new
tar -xzf ~/cq-src.tar.gz -C _new
cp -rf _new/frontend/* frontend/
cp -rf _new/backend/* backend/

echo "== rebuild frontend (no cache) + backend =="
sudo docker compose -f "$C" build --no-cache frontend
sudo docker compose -f "$C" up -d --build frontend backend
sleep 8

echo "== remove old default admin =="
sudo docker compose -f "$C" exec -T postgres \
  psql -U codequest -d codequest -c "DELETE FROM users WHERE username='admin' OR email='admin@ieee.local';"

echo "== re-seed (creates admin@sanjivani.com) =="
sudo docker compose -f "$C" exec -T backend /app/codequest seed

echo "== verify: list admin users =="
sudo docker compose -f "$C" exec -T postgres \
  psql -U codequest -d codequest -c "SELECT username, email, role FROM users WHERE role='contest_admin';"

echo "== verify: login =="
curl -s -X POST http://localhost:8091/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"identifier":"admin@sanjivani.com","password":"qazwsxedcrfvtgbyhnujmikolp","session_id":"verify"}'
echo
echo "ADMIN_FIX_DONE"
