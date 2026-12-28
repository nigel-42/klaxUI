# syntax=docker/dockerfile:1

FROM node:22-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/web/dist ./web/dist
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/klaxui ./cmd/klaxui

FROM alpine:3.21
RUN adduser -D -H -u 65532 klaxui
COPY --from=build /out/klaxui /usr/local/bin/klaxui
USER klaxui
EXPOSE 8083
ENV KLAXUI_LISTEN=:8083
ENV KLAXOFF_API_URL=http://127.0.0.1:8082
ENV KLAXUI_POLL_INTERVAL=2s
HEALTHCHECK --interval=10s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8083/healthz || exit 1
ENTRYPOINT ["/usr/local/bin/klaxui"]
