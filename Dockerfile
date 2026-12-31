# syntax=docker/dockerfile:1

FROM node:26.15.1-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM golang:1.27.5-alpine AS test
RUN apk add --no-cache libstdc++ git
COPY --from=node:26.15.1-alpine /usr/local /usr/local
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY web/package.json web/package-lock.json ./web/
RUN cd web && npm ci
COPY . .
RUN cd web && npx tsc --noEmit && npm test && npm run build
RUN go test ./...
RUN CGO_ENABLED=0 go test ./...
RUN sh ./scripts/version_test.sh
RUN sh ./scripts/check_compose_example.sh

FROM golang:1.27.5-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/web/dist ./web/dist
ARG TARGETOS=linux
ARG TARGETARCH
ARG VERSION=
ARG COMMIT=
ARG BUILD_TIME=
RUN if [ -z "$VERSION" ]; then \
      eval "$(./scripts/version.sh)"; \
    else \
      COMMIT=${COMMIT:-unknown}; \
      BUILD_TIME=${BUILD_TIME:-unknown}; \
    fi && \
    CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} go build -trimpath \
      -ldflags="-s -w -X github.com/nigel-42/klaxUI/internal/version.Version=${VERSION} -X github.com/nigel-42/klaxUI/internal/version.Commit=${COMMIT} -X github.com/nigel-42/klaxUI/internal/version.BuildTime=${BUILD_TIME}" \
      -o /out/klaxui ./cmd/klaxui

FROM scratch AS binary
COPY --from=build /out/klaxui /klaxui

FROM gcr.io/distroless/static-debian13:nonroot AS runtime
COPY --from=build /out/klaxui /klaxui
EXPOSE 8083
ENV KLAXUI_LISTEN=:8083
ENV KLAXOFF_API_URL=http://127.0.0.1:8082
ENV KLAXUI_POLL_INTERVAL=2s
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 CMD ["/klaxui", "healthcheck"]
ENTRYPOINT ["/klaxui"]
