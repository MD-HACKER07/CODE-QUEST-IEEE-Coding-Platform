#!/usr/bin/env bash
# One-time TLS bootstrap for ieee-code.sanjivaniuniversity.com.
# Run from the repo root on the server AFTER the DNS A record points here and
# ports 80/443 are open in the Oracle NSG.
set -euo pipefail

DOMAIN="ieee-code.sanjivaniuniversity.com"
EMAIL="${CERTBOT_EMAIL:-ieee@sanjivani.edu.in}"   # change if you prefer
COMPOSE="docker-compose.deploy.yml"

cd "$(dirname "$0")/.."

echo "==> Bringing up app + nginx on HTTP (bootstrap config) to answer the ACME challenge"
# Temporarily use the HTTP-only bootstrap config.
cp deploy/nginx.bootstrap.conf deploy/_active.conf
# Point the nginx mount at the bootstrap file for this step.
sudo docker compose -f "$COMPOSE" up -d --build postgres redis backend frontend
# Run a throwaway nginx bound to :80 serving the bootstrap config + webroot.
sudo docker run -d --name cq-nginx-bootstrap \
  --network codequest_default \
  -p 80:80 \
  -v "$PWD/deploy/nginx.bootstrap.conf:/etc/nginx/conf.d/default.conf:ro" \
  -v codequest_cq_certbot_www:/var/www/certbot \
  nginx:1.27-alpine

echo "==> Requesting certificate from Let's Encrypt"
sudo docker run --rm \
  -v codequest_cq_certbot_www:/var/www/certbot \
  -v codequest_cq_letsencrypt:/etc/letsencrypt \
  certbot/certbot:latest certonly --webroot -w /var/www/certbot \
  -d "$DOMAIN" --email "$EMAIL" --agree-tos --no-eff-email --non-interactive

echo "==> Tearing down bootstrap nginx"
sudo docker rm -f cq-nginx-bootstrap

echo "==> Starting full stack with HTTPS"
sudo docker compose -f "$COMPOSE" up -d --build

echo ""
echo "Done. Visit: https://$DOMAIN"
echo "Seed the demo/admin:  sudo docker compose -f $COMPOSE exec backend /app/codequest seed"
