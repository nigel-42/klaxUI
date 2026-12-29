# syntax=docker/dockerfile:1

FROM node:22-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM golang:1.22.2-alpine AS test
RUN apk add --no-cache libstdc++
COPY --from=node:22-alpine /usr/local /usr/local
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY web/package.json web/package-lock.json ./web/
RUN cd web && npm ci
COPY . .
RUN cd web && npx tsc --noEmit && npm run build
RUN go test ./...
RUN CGO_ENABLED=0 go test ./...

FROM golang:1.22.2-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/web/dist ./web/dist
ARG TARGETOS=linux
ARG TARGETARCH
RUN CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} go build -trimpath -ldflags="-s -w" -o /out/klaxui ./cmd/klaxui

FROM scratch AS binary
COPY --from=build /out/klaxui /klaxui

FROM gcr.io/distroless/static-debian12:nonroot AS runtime
COPY --from=build /out/klaxui /klaxui
EXPOSE 8083
ENV KLAXUI_LISTEN=:8083
ENV KLAXOFF_API_URL=http://127.0.0.1:8082
ENV KLAXUI_POLL_INTERVAL=2s
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 CMD ["/klaxui", "healthcheck"]
ENTRYPOINT ["/klaxui"]
