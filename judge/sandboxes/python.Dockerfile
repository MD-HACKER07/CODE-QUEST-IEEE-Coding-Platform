# Minimal, offline Python sandbox image.
# Build: docker build -f python.Dockerfile -t codequest-sandbox-python:latest .
FROM python:3.12-alpine
# Unprivileged user for running untrusted code.
RUN adduser -D -u 1000 runner
WORKDIR /work
USER runner
# No entrypoint: the judge invokes commands explicitly per submission.
