#!/usr/bin/env bash
# CODE QUEST remote deploy script — run on the Oracle VM (opc@130.210.43.50).
# Idempotent: safe to re-run. Uses ports 8090/8091 (3000/8080 belong to CyberRange).
set -euo pipefail

REPO_URL="https://github.com/MD-HACKER07/CODE-QUEST-IEEE-Coding-Platform.git"
APP_DIR="$HOME/CODE-QUEST-IEEE-Coding-Platform"
COMPOSE="docker-compose.deploy.yml"

echo "==> [1/6] Fetching source"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch --all --quiet
  git -C "$APP_DIR" reset --hard origin/main
else
  git clone --quiet "$REPO_URL" "$APP_DIR"
fi
cd "$APP_DIR"

echo "==> [2/6] Writing .env (generating secrets if missing)"
if [ ! -f .env ]; then
  DB_PW="$(openssl rand -hex 16)"
  JWT="$(openssl rand -hex 32)"
  sed \
    -e "s|CHANGE_ME_STRONG_DB_PASSWORD|${DB_PW}|" \
    -e "s|CHANGE_ME_TO_A_LONG_RANDOM_SECRET_AT_LEAST_32_BYTES|${JWT}|" \
    .env.deploy > .env
  echo "    .env created with fresh secrets."
else
  echo "    .env already exists — leaving it untouched."
fi

echo "==> [3/6] Building language sandbox images (arm64)"
bash judge/sandboxes/build-images.sh

echo "==> [4/6] Building and starting the stack"
sudo docker compose -f "$COMPOSE" up -d --build

echo "==> [5/6] Waiting for the API to become healthy"
for i in $(seq 1 30); do
  if curl -fsS http://localhost:8091/health >/dev/null 2>&1; then
    echo "    API is up."
    break
  fi
  sleep 3
done

echo "==> [6/6] Seeding admin + demo contest (safe to re-run)"
sudo docker compose -f "$COMPOSE" exec -T backend /app/codequest seed || true

echo ""
echo "==================================================================="
echo " CODE QUEST deployed."
echo "   Web : http://130.210.43.50:8090"
echo "   API : http://130.210.43.50:8091"
echo "   Admin login: admin / admin12345  (CHANGE IT)"
echo " If the pages are unreachable, open ports 8090 & 8091 in the"
echo " Oracle NSG 'ig-quick-action-NSG' (ingress, 0.0.0.0/0, TCP)."
echo "==================================================================="
sudo docker compose -f "$COMPOSE" ps
