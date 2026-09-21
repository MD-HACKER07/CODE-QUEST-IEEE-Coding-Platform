FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download 2>/dev/null || true
COPY . .
RUN go build -o /app/judge ./cmd/judge

FROM alpine:3.20
# docker CLI so the judge can spawn disposable sandbox containers via the socket.
RUN apk add --no-cache docker-cli
WORKDIR /app
COPY --from=build /app/judge /app/judge
ENTRYPOINT ["/app/judge"]
