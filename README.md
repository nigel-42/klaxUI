# klaxUI

Operator console for [Klaxoff](https://github.com/nigel-42/klaxoff). A Go BFF serves a dark-mode React SPA, reverse-proxies the Klaxoff Admin API, and streams live case, health, adapter, and queue state over WebSocket.

Design decisions, MVP goals, and architecture: [docs/design.md](docs/design.md).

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
CGO_ENABLED=0 go run ./cmd/klaxui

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

```bash
docker build -t klaxui .
docker run --rm -p 8083:8083 \
  -e KLAXOFF_API_URL=http://host.docker.internal:8082 \
  -e KLAXOFF_API_TOKEN= \
  klaxui
```

See `docker-compose.example.yml` for a compose layout wired to Klaxoff.

## Tests

```bash
cd web && npm ci && npm run build && npx tsc --noEmit && cd ..
CGO_ENABLED=0 go test ./...
go test -race ./...
```
