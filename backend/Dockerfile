FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download 2>/dev/null || true
COPY . .
RUN go build -o /app/codequest ./cmd/server

FROM alpine:3.20
RUN adduser -D -u 1000 app
WORKDIR /app
COPY --from=build /app/codequest /app/codequest
USER app
EXPOSE 8080
ENTRYPOINT ["/app/codequest"]
CMD ["serve"]
