#!/usr/bin/env bash
# Clear conflicting seed users, then re-seed so admin@sanjivani.com and the
# demo student (2124UCSM2999 / student123) are created cleanly.
set -uo pipefail
cd "$HOME/CODE-QUEST-IEEE-Coding-Platform"
C=docker-compose.direct.yml
PSQL="sudo docker compose -f $C exec -T postgres psql -U codequest -d codequest -c"

# Remove any pre-existing seed identities (by username OR email) that would
# collide with the seed's INSERTs.
$PSQL "DELETE FROM users WHERE username IN ('admin','admin@sanjivani.com','2124UCSM2999','player') OR email IN ('admin@ieee.local','admin@sanjivani.com','player@sanjivani.edu.in');" > ~/rs.txt 2>&1

# Roster rows reference users; clear the demo roster entries too so seed can re-add.
$PSQL "DELETE FROM roster WHERE prn IN ('2124UCSM2999','2124UCSM2001');" >> ~/rs.txt 2>&1

echo "== seed ==" >> ~/rs.txt
sudo docker compose -f "$C" exec -T backend /app/codequest seed >> ~/rs.txt 2>&1

echo "== verify logins ==" >> ~/rs.txt
SB='{"identifier":"2124UCSM2999","password":"student123","session_id":"t"}'
echo "STUDENT=$(curl -s -X POST http://localhost/api/auth/login -H 'Content-Type: application/json' -d "$SB" -o /dev/null -w '%{http_code}')" >> ~/rs.txt
AB='{"identifier":"admin@sanjivani.com","password":"qazwsxedcrfvtgbyhnujmikolp","session_id":"t"}'
echo "ADMIN=$(curl -s -X POST http://localhost/api/auth/login -H 'Content-Type: application/json' -d "$AB" -o /dev/null -w '%{http_code}')" >> ~/rs.txt
