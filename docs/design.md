# klaxUI design

klaxUI is the operator console for [Klaxoff](https://github.com/nigel-42/klaxoff). It is a Go backend-for-frontend (BFF) that serves a React single-page app, proxies the Klaxoff Admin API, and pushes live operational state over WebSocket.

This document records the agreed MVP decisions. Klaxoff HTTP routes, methods, query parameters, and JSON field names always follow the newest Klaxoff reference on `main`:

- [Admin API](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/admin-api.md)
- [Built-in adapters](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/builtin-adapters.md)
- [Core knobs and topics](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/core-knobs-and-topics.md)
- [Server CLI and config](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/server-cli-and-config.md)

When those documents and this file disagree on a Klaxoff contract, the Klaxoff `main` references win.

## Goals

The MVP is an on-call operations UI:

- See open cases, severity, escalation, elapsed time, and active acks without refreshing.
- Ack or resolve a case in one or two taps on a phone.
- Edit topics and severity routes, including escalation levels, targets, ack sources, and mute rules.
- Inspect published targets, restart a dead target, and edit cross-topic consolidation.
- Manage `slog` effluent targets.
- Manage published sources and ack sources, plus `http` / `http-ack` keys and `http-ack` ack-source URLs.
- Watch adapter supervisor status and restart an adapter.
- Edit stored `/core/settings`, read launch `/core/config`, inspect scheduled / held / outbox queues, browse input and output logs, and run a prune pass.

Non-goals for the MVP: built-in login, multi-tenant hosting, notice submission (`POST /v1/notices` stays on influent adapters), and editing launch-only Klaxoff knobs.

## Architecture

```
browser  --HTTP/WS-->  klaxUI BFF (:8083)  --HTTP-->  Klaxoff Admin API (:8082)
                         |  /api/*  reverse proxy (strip /api, inject bearer token)
                         |  /ws     live snapshot hub
                         |  /healthz
                         |  /*      embedded SPA
```

- **Go BFF** (`CGO_ENABLED=0`). One static binary. The built SPA is compiled in with `go:embed`.
- **React + TypeScript + Vite SPA**. Talks only to the BFF (`/api` and `/ws`). The browser never holds `KLAXOFF_API_TOKEN`.
- **WebSocket live-state hub**. One shared background poller fetches `/core/health`, `/core/cases`, `/core/adapters`, `/core/scheduled`, `/core/held`, and `/core/outbox` on `KLAXUI_POLL_INTERVAL` and broadcasts a JSON snapshot to every connected client. Successful proxied mutations trigger an immediate refresh.
- **No built-in auth**. klaxUI is meant to sit behind a reverse proxy that already authenticates operators. Klaxoff `api_token`, when set, is injected by the BFF as `Authorization: Bearer <token>`.

## Runtime configuration

Flags override environment variables. Empty values fall back to the defaults below.

| Variable | Flag | Default | Role |
| --- | --- | --- | --- |
| `KLAXUI_LISTEN` | `--listen` | `:8083` | BFF bind address |
| `KLAXOFF_API_URL` | `--klaxoff-api-url` | `http://127.0.0.1:8082` | Klaxoff Admin API base URL |
| `KLAXOFF_API_TOKEN` | `--klaxoff-api-token` | empty | Optional bearer token forwarded to Klaxoff |
| `KLAXUI_POLL_INTERVAL` | `--poll-interval` | `2s` | Live hub poll interval (`time.ParseDuration`) |

## UI decisions

- **Dark mode is the default and only MVP theme.** The console is an ops surface: near-black canvas, high-contrast type, severity color that stays readable at a glance.
- **Responsive layout.** Desktop uses a collapsible sidebar. Mobile uses a bottom bar for primary screens and a drawer for the rest. Ack and Resolve stay reachable with one thumb.
- **Live Cases & Health is the home screen.** Open cases show severity badges, escalation level, elapsed time, and active acks. Server and log-pruner health sit in a banner. Queue counts come from the WebSocket snapshot.
- **Typed API client.** Request and response shapes match Klaxoff JSON exactly, including snake_case field names from the Admin API and adapter config APIs.
- **Adapter screens follow `/core/adapters`.** Key management for `http` and `http-ack` is shown only when those adapters are present. `slog` target CRUD is shown when the `slog` effluent adapter is present.

## Screens

| Screen | Klaxoff routes |
| --- | --- |
| Cases & Health | `GET /core/health`, `GET /core/cases`, `GET /core/cases/{id}`, `POST /core/cases/{id}/ack`, `POST /core/cases/{id}/resolve`, live queue counts |
| Schedules | `GET /core/topics`, `GET/PUT/DELETE /core/topics/{topic}`, `GET/PUT/DELETE /core/topics/{topic}/routes/{severity}`, pickers from `/core/targets` and `/core/ack-sources` |
| Targets | `GET /core/targets`, `PUT /core/targets/{adapter}/{target}/consolidation`, `POST /core/targets/{adapter}/{target}/restart`, `GET /effluent/slog/config`, `GET /effluent/slog/targets`, `PUT/DELETE /effluent/slog/targets/{name}` |
| Sources | `GET /core/sources`, `GET /core/ack-sources`, `GET/POST /influent/{http\|http-ack}/keys`, `PATCH/DELETE /influent/{http\|http-ack}/keys/{id}`, `GET /influent/http-ack/ack-sources`, `PUT/DELETE /influent/http-ack/ack-sources/{name}` |
| Adapters | `GET /core/adapters`, `POST /core/adapters/{direction}/{name}/restart` |
| Server Config & Logs | `GET/PATCH /core/settings`, `GET /core/config`, `GET /core/scheduled`, `GET /core/held`, `GET /core/outbox`, `GET /core/logs/input`, `GET /core/logs/output`, `POST /core/logs/prune` |

## Container image

Locked with Will on Dec 28, 2026:

- Runtime base is `gcr.io/distroless/static-debian12:nonroot`. The image has no shell, so Docker `HEALTHCHECK` runs the built-in `klaxui healthcheck` subcommand. That subcommand GETs `/healthz` on `KLAXUI_LISTEN`, dials loopback when the listen host is empty or a wildcard (`0.0.0.0`, `::`), and exits non-zero on failure.
- Build platforms are `linux/amd64` and `linux/arm64`. The published image is `ghcr.io/nigel-42/klaxui`. Packages are private; pulls need `docker login ghcr.io` with a PAT that has `read:packages`.
- Tags: `main` and `sha-<short>` on pushes to `main`; semver on `v*` tags. There is no `latest` tag before 1.0.
- The Dockerfile stages are `web` (Node SPA build), `test` (`npx tsc --noEmit`, frontend build, `go test ./...` and `CGO_ENABLED=0 go test ./...` with the embedded dist), `build` (static `CGO_ENABLED=0` binary; the Go base image matches `go.mod`), `binary` (scratch export of that binary), and `runtime`. A containerized dev build needs no local Go or npm: `docker build --target test .` and `docker build --target binary --output type=local,dest=./bin .`.
- CI (`.github/workflows/container.yml`) runs the `test` target first, then builds both platforms with Buildx and QEMU. Pushes to `main` and `v*` tags publish with `GITHUB_TOKEN` and `packages: write`. Pull requests build only.

## Compose example

`docs/examples/compose/` deploys `ghcr.io/nigel-42/klaxoff:main` and `ghcr.io/nigel-42/klaxui:main` together. Klaxoff's admin API stays on the Compose network (`KLAXOFF_API_URL=http://klaxoff:8082`) and is not published to the host. klaxUI is published on `8083`. The Klaxoff `http-ack` influent port is published so notices can be sent. An optional shared `KLAXOFF_API_TOKEN` is wired to both services through `.env`. Klaxoff SQLite uses a named volume at `/data`. Both services have healthchecks, and klaxUI uses `depends_on: condition: service_healthy`.

The compose example uses Klaxoff's `http-ack` influent adapter; ack and resolve follow the [http-ack action flow](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/builtin-adapters.md).

The published `ghcr.io/nigel-42/klaxoff` image already sets `KLAXOFF_CONFIG=/etc/klaxoff/klaxoff.yaml`, `KLAXOFF_DATABASE_PATH=/data/klaxoff.db`, and `KLAXOFF_API_LISTEN=0.0.0.0:8082`. The Compose file leaves those image defaults unset. See [Klaxoff container image](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/container.md).

## Delivery

Work lands on `feat-mvp` as scoped commits: BFF, then each UI slice, then Docker. `main` holds this design record and project overview. Review happens from those commits; this repository does not require a pull request for the MVP landing.
