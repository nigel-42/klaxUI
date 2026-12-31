#!/bin/sh
# Check the compose example seeds Klaxoff 0.3 kinds without default-only values.
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
yaml="$root/docs/examples/compose/klaxoff.yaml"
compose="$root/docs/examples/compose/compose.yaml"

fail() {
  echo "compose example check failed: $*" >&2
  exit 1
}

grep -q 'ghcr.io/nigel-42/klaxoff:0.3.0' "$compose" || fail "compose image is not Klaxoff 0.3.0"
grep -q 'ghcr.io/nigel-42/klaxoff:main' "$compose" && fail "compose image still points at klaxoff:main"
grep -q '^sources:' "$yaml" || fail "missing sources"
grep -q '^targets:' "$yaml" || fail "missing targets"
grep -q '^ack_sources:' "$yaml" || fail "missing ack_sources"
grep -q 'kind: ntfy' "$yaml" || fail "missing ntfy target"
grep -q 'access_token: ${NTFY_ACCESS_TOKEN}' "$yaml" || fail "ntfy token must come from ENV"
grep -q 'influent_plugins\|effluent_plugins\|influent_setup\|effluent_setup' "$yaml" && fail "old adapter config is still present"
grep -q 'backoff:\|listen:\|server_url:\|format:\|limit:' "$yaml" && fail "example includes a value that already has a default"
echo "compose example ok"
