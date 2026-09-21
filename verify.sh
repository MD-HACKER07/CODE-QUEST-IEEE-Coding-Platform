#!/usr/bin/env bash
{
  echo "HOME=$(curl -s -o /dev/null -w '%{http_code}' http://localhost/)"
  echo "API=$(curl -s http://localhost/api/health)"
  SB='{"identifier":"2124UCSM2999","password":"student123","session_id":"t"}'
  echo "STUDENT_LOGIN=$(curl -s -X POST http://localhost/api/auth/login -H 'Content-Type: application/json' -d "$SB" -o /dev/null -w '%{http_code}')"
  AB='{"identifier":"admin@sanjivani.com","password":"qazwsxedcrfvtgbyhnujmikolp","session_id":"t"}'
  echo "ADMIN_LOGIN=$(curl -s -X POST http://localhost/api/auth/login -H 'Content-Type: application/json' -d "$AB" -o /dev/null -w '%{http_code}')"
  echo "PS:"
  sudo docker ps --filter name=codequest --format '{{.Names}} {{.Status}}'
} > "$HOME/vout.txt" 2>&1
