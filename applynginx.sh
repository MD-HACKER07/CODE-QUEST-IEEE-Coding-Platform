#!/usr/bin/env bash
# Apply the updated nginx config (dynamic DNS resolution + /api rewrite) and
# restart nginx so it picks up recreated backend/frontend IPs.
set -uo pipefail
cd "$HOME/CODE-QUEST-IEEE-Coding-Platform"

rm -rf _new && mkdir _new
tar -xzf ~/cq-src.tar.gz -C _new
cp -rf _new/deploy/* deploy/

sudo docker compose -f docker-compose.direct.yml restart nginx
sleep 3
{
  echo "API=$(curl -s http://localhost/api/health)"
  SB='{"identifier":"2124UCSM2999","password":"student123","session_id":"t"}'
  echo "STUDENT_LOGIN=$(curl -s -X POST http://localhost/api/auth/login -H 'Content-Type: application/json' -d "$SB" -o /dev/null -w '%{http_code}')"
} > "$HOME/vout2.txt" 2>&1
