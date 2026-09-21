#!/usr/bin/env bash
# Build all language sandbox images used by the judge.
set -euo pipefail
cd "$(dirname "$0")"

docker build -f python.Dockerfile -t codequest-sandbox-python:latest .
docker build -f cpp.Dockerfile    -t codequest-sandbox-cpp:latest .
docker build -f java.Dockerfile   -t codequest-sandbox-java:latest .

echo "Sandbox images built."
