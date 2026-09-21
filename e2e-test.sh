#!/usr/bin/env bash
# End-to-end judge test + unlock diagnostics.
set -e
API=http://localhost:8091

echo "== login player (PRN identifier) =="
TOKEN=$(curl -s -X POST $API/auth/login -H 'Content-Type: application/json' \
  -d '{"identifier":"SU2024CS999","password":"player12345","session_id":"e2e"}' | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
echo "token: ${TOKEN:0:12}..."

CID=$(curl -s $API/contests/active | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
echo "contest: $CID"

echo "== GET /contests/CID (auto-join) =="
curl -s $API/contests/$CID -H "Authorization: Bearer $TOKEN" | head -c 200; echo

echo "== clock =="
curl -s $API/contests/$CID/state -H "Authorization: Bearer $TOKEN"; echo

echo "== missions (1st call triggers unlock eval) =="
curl -s $API/contests/$CID/missions -H "Authorization: Bearer $TOKEN"; echo

echo "== missions (2nd call) =="
M=$(curl -s $API/contests/$CID/missions -H "Authorization: Bearer $TOKEN")
echo "$M"
PID=$(echo "$M" | grep -o '"problem_id":"[^"]*"' | head -1 | cut -d'"' -f4)

echo "== open problem PID=$PID =="
curl -s $API/problems/$PID -H "Authorization: Bearer $TOKEN" | head -c 120; echo

echo "== submit correct python =="
SUB=$(curl -s -X POST $API/problems/$PID/submissions -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"language":"python","code":"a,b=map(int,input().split())\nprint(a+b)\n"}')
echo "$SUB"
SID=$(echo "$SUB" | grep -o '"submission_id":"[^"]*"' | cut -d'"' -f4)

echo "== poll verdict =="
for i in $(seq 1 20); do
  R=$(curl -s $API/submissions/$SID -H "Authorization: Bearer $TOKEN")
  V=$(echo "$R" | grep -o '"verdict":"[^"]*"' | cut -d'"' -f4)
  echo "  $i: $V"
  case "$V" in
    ACCEPTED|WRONG_ANSWER|TLE|MLE|RUNTIME_ERROR|COMPILATION_ERROR|SYSTEM_ERROR)
      echo "FINAL: $R"; break;;
  esac
  sleep 2
done
