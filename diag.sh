#!/usr/bin/env bash
{
  echo "== which API base is baked into the served 8090 bundle =="
  curl -s http://localhost:8090/ | grep -o 'NEXT_PUBLIC_API_BASE[^,}"]*' | head -1 || true
  # Search the built JS for the api base string.
  echo "grep 8091 in served chunks:"
  curl -s http://localhost:8090/ | grep -o '/_next/static/chunks/[a-zA-Z0-9/_.-]*\.js' | head -5 | while read -r p; do
    curl -s "http://localhost:8090$p" | grep -o 'http://130.210.43.50:8091' | head -1 && echo "  ^ in $p"
  done
  echo "== CORS preflight test to :8091 =="
  curl -s -o /dev/null -w 'preflight=%{http_code}\n' -X OPTIONS http://localhost:8091/auth/login \
    -H 'Origin: http://130.210.43.50:8090' -H 'Access-Control-Request-Method: POST'
  echo "== .env on server =="
  grep -E 'NEXT_PUBLIC_API_BASE|CORS_ORIGIN' "$HOME/CODE-QUEST-IEEE-Coding-Platform/.env"
  echo "== nginx port 80 api =="
  echo "api80=$(curl -s http://localhost/api/health)"
} > "$HOME/diag.txt" 2>&1
