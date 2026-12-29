# Compose: Klaxoff and klaxUI

Minimal Compose project that runs published images of [Klaxoff](https://github.com/nigel-42/klaxoff) and klaxUI on one internal network.

| File | Role |
| --- | --- |
| `compose.yaml` | Pulls `ghcr.io/nigel-42/klaxoff:main` and `ghcr.io/nigel-42/klaxui:main` |
| `klaxoff.yaml` | Launch config mounted at `/etc/klaxoff/klaxoff.yaml` |
| `.env.example` | Optional shared `KLAXOFF_API_TOKEN` |

Klaxoff's admin API listens on `8082` only on the Compose network. klaxUI is published on host port `8083` and proxies that API with `KLAXOFF_API_URL=http://klaxoff:8082`. The `http` influent adapter is published on host port `8080` so notices can be sent. SQLite lives on the named volume `klaxoff-data` at `/data`.

Values that already have defaults are omitted from `klaxoff.yaml`. Plugin lists are required. The seeded `http` key `example-api-key` is for a local trial only; replace it before any shared use. Launch keys and adapter schemas follow Klaxoff `main`: [server CLI and config](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/server-cli-and-config.md), [built-in adapters](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/builtin-adapters.md), and [examples](https://github.com/nigel-42/klaxoff/blob/main/docs/examples/README.md).

The published `ghcr.io/nigel-42/klaxoff` image already sets `KLAXOFF_CONFIG=/etc/klaxoff/klaxoff.yaml`, `KLAXOFF_DATABASE_PATH=/data/klaxoff.db`, and `KLAXOFF_API_LISTEN=0.0.0.0:8082`. See [Klaxoff container image](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/container.md).

Images are private. Authenticate to GHCR with a personal access token that has `read:packages`:

```bash
echo "$GHCR_PAT" | docker login ghcr.io -u USERNAME --password-stdin
```

## Start

From this directory:

```bash
cp .env.example .env
# optional: set KLAXOFF_API_TOKEN in .env
docker compose up -d
docker compose ps
```

When using locally built images tagged with the GHCR names, run `docker compose up -d --pull never` so Compose does not replace them with the registry copies.

klaxUI starts after Klaxoff reports healthy.

## Test notice

```bash
curl -i -X POST http://127.0.0.1:8080/v1/notices \
  -H 'Authorization: Bearer example-api-key' \
  -H 'Content-Type: application/json' \
  -d '{
    "id": "test-1",
    "source": "example",
    "type": "klaxoff.notify",
    "subject": "test-alert",
    "time": "'"$(date -u +%Y-%m-%dT%H:%M:%SZ)"'",
    "topic": "example",
    "severity": "critical",
    "data": {
      "title": "Test critical alert",
      "body": "Testing the example topic."
    }
  }'
```

A successful request returns `202` and `{"status":"accepted"}`. Confirm the open case through klaxUI:

```bash
curl -sS http://127.0.0.1:8083/api/core/cases
```

Open the console at [http://localhost:8083](http://localhost:8083).
