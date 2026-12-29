#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
script="$root/scripts/version.sh"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# Explicit VERSION wins.
out=$(VERSION=1.2.3 COMMIT=abc1234 BUILD_TIME=20260101T000000Z "$script")
echo "$out" | grep -q '^VERSION=1.2.3$' || fail "explicit version"
echo "$out" | grep -q '^COMMIT=abc1234$' || fail "explicit commit"
echo "$out" | grep -q '^BUILD_TIME=20260101T000000Z$' || fail "explicit build time"

# Tag ref produces X.Y.Z.
out=$(GITHUB_REF=refs/tags/v0.1.0 VERSION= COMMIT= BUILD_TIME= "$script" --version)
[ "$out" = "0.1.0" ] || fail "tag version got $out"

# Local git checkout produces a dev- version.
if git -C "$root" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  out=$(GITHUB_REF= VERSION= "$script" --version)
  echo "$out" | grep -Eq '^dev-[0-9]{8}T[0-9]{6}Z-[0-9a-f]+(-dirty)?$' || fail "dev version got $out"
fi

# No git: random hex hash.
tmpdir=$(mktemp -d)
trap 'rm -rf "$tmpdir"' EXIT
cp "$script" "$tmpdir/version.sh"
out=$(CDPATH= cd "$tmpdir" && GITHUB_REF= VERSION= sh ./version.sh --version)
echo "$out" | grep -Eq '^dev-[0-9]{8}T[0-9]{6}Z-[0-9a-f]+$' || fail "nogit version got $out"

echo "version.sh tests passed"
