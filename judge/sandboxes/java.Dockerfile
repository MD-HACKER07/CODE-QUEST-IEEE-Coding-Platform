# Minimal, offline Java sandbox image.
# Build: docker build -f java.Dockerfile -t codequest-sandbox-java:latest .
FROM eclipse-temurin:21-jdk-alpine
RUN adduser -D -u 1000 runner
WORKDIR /work
USER runner
