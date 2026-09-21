# Minimal, offline C++ sandbox image.
# Build: docker build -f cpp.Dockerfile -t codequest-sandbox-cpp:latest .
FROM alpine:3.20
RUN apk add --no-cache g++ libstdc++ \
    && adduser -D -u 1000 runner
WORKDIR /work
USER runner
