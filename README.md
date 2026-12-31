# klaxUI

[![container](https://github.com/nigel-42/klaxUI/actions/workflows/container.yml/badge.svg?branch=main)](https://github.com/nigel-42/klaxUI/actions/workflows/container.yml)
[![release-please](https://github.com/nigel-42/klaxUI/actions/workflows/release-please.yml/badge.svg?branch=main)](https://github.com/nigel-42/klaxUI/actions/workflows/release-please.yml)
[![release](https://img.shields.io/github/v/release/nigel-42/klaxUI)](https://github.com/nigel-42/klaxUI/releases)
[![license](https://img.shields.io/github/license/nigel-42/klaxUI)](LICENSE)
[![Go](https://img.shields.io/github/go-mod/go-version/nigel-42/klaxUI)](go.mod)
[![Go Report Card](https://goreportcard.com/badge/github.com/nigel-42/klaxUI)](https://goreportcard.com/report/github.com/nigel-42/klaxUI)
[![pkg.go.dev](https://pkg.go.dev/badge/github.com/nigel-42/klaxUI.svg)](https://pkg.go.dev/github.com/nigel-42/klaxUI)
[![CodeQL](https://github.com/nigel-42/klaxUI/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/nigel-42/klaxUI/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/nigel-42/klaxUI/badge)](https://scorecard.dev/viewer/?uri=github.com/nigel-42/klaxUI)
[![vulnerability](https://github.com/nigel-42/klaxUI/actions/workflows/vulnerability.yml/badge.svg?branch=main)](https://github.com/nigel-42/klaxUI/actions/workflows/vulnerability.yml)

Operator console for [Klaxoff](https://github.com/nigel-42/klaxoff). A Go BFF serves a dark-mode React SPA, reverse-proxies the Klaxoff Admin API, and streams live case, health, adapter, and queue state over WebSocket.

Design decisions, MVP goals, and architecture: [docs/design.md](docs/design.md). Screens: [docs/reference/screens.md](docs/reference/screens.md). Release process: [docs/releasing.md](docs/releasing.md). CI and release tables: [docs/reference/ci-and-releases.md](docs/reference/ci-and-releases.md).

Klaxoff contracts always follow the newest docs on `main`:

- [Admin API](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/admin-api.md)
- [Built-in adapters](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/builtin-adapters.md)
- [Core knobs and topics](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/core-knobs-and-topics.md)
- [Server CLI and config](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/server-cli-and-config.md)

klaxUI has no built-in login. Put it behind a reverse proxy that already authenticates operators.

## Environment

| Variable | Default | Role |
| --- | --- | --- |
| `KLAXUI_LISTEN` | `:8083` | BFF listen address |
| `KLAXOFF_API_URL` | `http://127.0.0.1:8082` | Klaxoff Admin API base URL |
| `KLAXOFF_API_TOKEN` | empty | Optional Klaxoff API bearer token |
| `KLAXUI_POLL_INTERVAL` | `2s` | Live-state poll interval |

Matching flags: `--listen`, `--klaxoff-api-url`, `--klaxoff-api-token`, `--poll-interval`. Flags override environment variables.

## Local development

Klaxoff Admin API should already be listening (default `127.0.0.1:8082`).

```bash
# BFF
export KLAXOFF_API_URL=http://127.0.0.1:8082
# export KLAXOFF_API_TOKEN=...   # if Klaxoff api_token is set
make build && ./klaxui
# or, without stamping a version:
# CGO_ENABLED=0 go run ./cmd/klaxui

# SPA with hot reload (separate terminal). Vite proxies /api and /ws to :8083.
cd web
npm ci
npm run dev
```

Production-style run (SPA embedded in the Go binary):

```bash
cd web && npm ci && npm run build && cd ..
CGO_ENABLED=0 go build -o klaxui ./cmd/klaxui
./klaxui
```

Open `http://127.0.0.1:8083`.

## Docker

No local Go or npm is required to test, build, or run klaxUI. The Dockerfile uses `golang:1.27.5` to match `go.mod`.

Run the frontend typecheck, SPA build, and both Go test modes (`go test ./...` and `CGO_ENABLED=0 go test ./...` with the embedded `web/dist`):

```bash
make test
```

Extract a static linux binary (defaults to the builder's `TARGETARCH`; pass `--platform` for the other architecture):

```bash
docker build --target binary --output type=local,dest=./bin .
./bin/klaxui
```

Build and run the distroless runtime image (`gcr.io/distroless/static-debian13:nonroot`). The image `HEALTHCHECK` runs `klaxui healthcheck`, which GETs `/healthz` on `KLAXUI_LISTEN` and dials loopback when the listen host is empty or a wildcard:

```bash
docker build -t klaxui .
docker run --rm -p 8083:8083 \
  --add-host=host.docker.internal:host-gateway \
  -e KLAXOFF_API_URL=http://host.docker.internal:8082 \
  -e KLAXOFF_API_TOKEN= \
  klaxui
```

Published images: `ghcr.io/nigel-42/klaxui`. Tags are `latest`, `main`, and `sha-<short>` on `main`, and semver on releases. `latest` tracks the newest `main` build. See [docs/releasing.md](docs/releasing.md) and [docs/reference/ci-and-releases.md](docs/reference/ci-and-releases.md).

See [docs/examples/compose/](docs/examples/compose/) for a Compose project that runs Klaxoff and klaxUI together.

## Tests

```bash
cd web && npm ci && npm run build && npx tsc --noEmit && cd ..
CGO_ENABLED=0 go test ./...
go test -race ./...
```

## License

MIT. See [LICENSE](LICENSE).
