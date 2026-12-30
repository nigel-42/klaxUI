# Compose: Klaxoff and klaxUI

Minimal Compose project that runs published images of Klaxoff 0.2.x and klaxUI on one internal network. Klaxoff 0.2.x is currently the `main` image; `v0.2.0` is not tagged yet.

| File | Role |
| --- | --- |
| `compose.yaml` | Pulls `ghcr.io/nigel-42/klaxoff:main` and `ghcr.io/nigel-42/klaxui:main` |
| `klaxoff.yaml` | Launch config mounted at `/etc/klaxoff/klaxoff.yaml` |
| `.env.example` | Optional `KLAXOFF_API_TOKEN`, seeded `KLAXOFF_HTTP_ACK_KEY`, and optional `NTFY_ACCESS_TOKEN` |

Klaxoff's admin API listens on `8082` only on the Compose network. klaxUI is published on host port `8083` and proxies that API with `KLAXOFF_API_URL=http://klaxoff:8082`. The `http-ack` influent adapter is published on host port `8081` so notices can be sent and ack/resolve action links can be opened. SQLite lives on the named volume `klaxoff-data` at `/data`.

`ack_sources.ops.base_url` is `http://127.0.0.1:8081` because Klaxoff builds action links as `<base_url>/v1/ack/<token>` and `<base_url>/v1/resolve/<token>`, and those URLs must be reachable from the host.

Values that already have defaults are omitted from `klaxoff.yaml`. The file seeds `sources`, `ack_sources`, and `targets`, including one ntfy target whose `access_token` comes from `${NTFY_ACCESS_TOKEN}`. `${ENV}` expansion is allowed only inside `secrets`. The seeded `http-ack` key is for a local trial only; replace it before any shared use. Launch keys follow Klaxoff `main`: [server CLI and config](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/server-cli-and-config.md) and [built-in kinds](https://github.com/nigel-42/klaxoff/blob/main/docs/reference/builtin-adapters.md).

Seeding creates a row only when that kind and name are missing. Switching from the previous adapter-setup example needs `docker compose down -v` first so the new rows are seeded. Screen guide: [docs/reference/screens.md](../../reference/screens.md).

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

## Test notify, ack, and resolve

Run these commands from `docs/examples/compose`.

### Notify

```bash
curl -i -X POST http://127.0.0.1:8081/v1/notices \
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
      "body": "Testing http-ack."
    }
  }'
```

A successful request returns `202` and `{"status":"accepted"}`. Confirm the open case through klaxUI:

```bash
curl -sS http://127.0.0.1:8083/api/core/cases
```

Open the console at [http://localhost:8083](http://localhost:8083). slog text delivery lines append ` ack=<url>` and ` resolve=<url>` when the level has ack sources.

### Ack

Opening the ack URL in a browser shows an HTML confirmation page. To acknowledge from the shell:

```bash
ACK_URL=$(docker compose logs --no-log-prefix klaxoff | grep -o ' ack=[^ ]*' | tail -1 | cut -d= -f2-)
curl -i -X POST -d actor=will "$ACK_URL"
```

A successful action returns `200` and `{"status":"ok"}`. After the case closes, its action links stop working: a repeat POST returns `404` `invalid action token`, because Klaxoff deletes a case's action tokens when it closes.

The commands read the newest slog delivery line, so run them after the notify has been delivered; links from an earlier, closed case return `404`.

### Resolve via action link

```bash
RESOLVE_URL=$(docker compose logs --no-log-prefix klaxoff | grep -o ' resolve=[^ ]*' | tail -1 | cut -d= -f2-)
curl -i -X POST -d actor=will "$RESOLVE_URL"
```

Opening the resolve URL in a browser also shows the confirmation page. A successful action returns `200` and `{"status":"ok"}`. After the case closes, its action links stop working: a repeat POST returns `404` `invalid action token`, because Klaxoff deletes a case's action tokens when it closes.

### Source-side resolve

The source can close a case with `klaxoff.resolve` for the same source, subject, and topic. If the previous case was already closed through the action link, send another notify first.

```bash
curl -i -X POST http://127.0.0.1:8081/v1/notices \
  -H 'Authorization: Bearer example-api-key' \
  -H 'Content-Type: application/json' \
  -d '{
    "id": "test-2",
    "source": "example",
    "type": "klaxoff.resolve",
    "subject": "test-alert",
    "time": "'"$(date -u +%Y-%m-%dT%H:%M:%SZ)"'",
    "topic": "example"
  }'
```

A successful request returns `202` and `{"status":"accepted"}`. Resolution notices start with `resolution` in slog text output.
