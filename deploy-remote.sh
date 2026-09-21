#!/usr/bin/env bash
# CODE QUEST remote deploy (direct-port mode) — run on the Oracle VM.
# Live immediately on 8090 (web) / 8091 (api). No nginx/DNS/TLS dependency.
set -euo pipefail

APP_DIR="$HOME/CODE-QUEST-IEEE-Coding-Platform"
COMPOSE="docker-compose.direct.yml"
IP="130.210.43.50"

cd "$APP_DIR"

echo "==> [1/5] Writing .env (direct-port, IP-based origins)"
DB_PW="$(openssl rand -hex 16)"
JWT="$(openssl rand -hex 32)"
# Preserve an existing DB password/JWT if .env already exists (don't rotate live secrets).
if [ -f .env ]; then
  DB_PW="$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2- || echo "$DB_PW")"
  JWT="$(grep -E '^JWT_SECRET=' .env | cut -d= -f2- || echo "$JWT")"
fi
cat > .env <<EOF
POSTGRES_USER=codequest
POSTGRES_PASSWORD=${DB_PW}
POSTGRES_DB=codequest
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
REDIS_ADDR=redis:6379
API_PORT=8080
JWT_SECRET=${JWT}
CORS_ORIGIN=http://${IP}:8090
JUDGE_CONCURRENCY=12
JUDGE_DEFAULT_CPU_SECONDS=2
JUDGE_DEFAULT_WALL_SECONDS=6
JUDGE_DEFAULT_MEMORY_MB=256
JUDGE_DEFAULT_OUTPUT_KB=1024
JUDGE_IMAGE_PYTHON=codequest-sandbox-python:latest
JUDGE_IMAGE_CPP=codequest-sandbox-cpp:latest
JUDGE_IMAGE_JAVA=codequest-sandbox-java:latest
NEXT_PUBLIC_API_BASE=http://${IP}:8091
EOF

echo "==> [2/5] Building language sandbox images"
bash judge/sandboxes/build-images.sh

echo "==> [3/5] Building and starting the stack"
sudo docker compose -f "$COMPOSE" up -d --build

echo "==> [4/5] Waiting for API health"
for i in $(seq 1 40); do
  if curl -fsS http://localhost:8091/health >/dev/null 2>&1; then echo "    API up."; break; fi
  sleep 3
done

echo "==> [5/5] Seeding admin + demo contest"
sudo docker compose -f "$COMPOSE" exec -T backend /app/codequest seed || true

echo ""
echo "==================================================================="
echo " CODE QUEST is live (direct-port mode):"
echo "   Web : http://${IP}:8090"
echo "   API : http://${IP}:8091"
echo "   Admin: admin / admin12345   (CHANGE IT)"
echo " Ensure NSG allows 8090 + 8091. For the domain + HTTPS later, run"
echo " deploy/init-tls.sh after DNS points here and 80/443 are open."
echo "==================================================================="
sudo docker compose -f "$COMPOSE" ps
