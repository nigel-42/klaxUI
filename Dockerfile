# syntax=docker/dockerfile:1

# Web assets are built once on the builder platform and reused for every target.
FROM --platform=$BUILDPLATFORM node:26.15.1-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY web/ ./
RUN npm run build

# Cross-compile the static binary on the builder platform.
FROM --platform=$BUILDPLATFORM golang:1.27.5-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY . .
COPY --from=web /src/web/dist ./web/dist
ARG TARGETOS=linux
ARG TARGETARCH
ARG TARGETVARIANT
ARG VERSION=
ARG COMMIT=
ARG BUILD_TIME=
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    if [ -z "$VERSION" ]; then \
      eval "$(./scripts/version.sh)"; \
    else \
      COMMIT=${COMMIT:-unknown}; \
      BUILD_TIME=${BUILD_TIME:-unknown}; \
    fi && \
    GOARM= && \
    case "${TARGETARCH}/${TARGETVARIANT}" in \
      arm/v6) GOARM=6 ;; \
      arm/v7|arm/) GOARM=7 ;; \
    esac && \
    CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} GOARM=${GOARM} go build -trimpath \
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
