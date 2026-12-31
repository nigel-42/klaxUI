#!/usr/bin/env python3
"""Delete old untagged and sha- GHCR versions without breaking tagged indexes."""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

OWNER = os.environ.get("GHCR_OWNER", "nigel-42")
PACKAGE = os.environ.get("GHCR_PACKAGE", "klaxui")
TOKEN = os.environ["GITHUB_TOKEN"]
DRY_RUN = os.environ.get("DRY_RUN", "true").lower() in {"1", "true", "yes"}
MAX_AGE = timedelta(days=int(os.environ.get("MAX_AGE_DAYS", "30")))
KEEP_TAGS = {"main", "latest"}
SEMVER = re.compile(r"^v?\d+\.\d+(\.\d+)?$")
SHA_TAG = re.compile(r"^sha-[0-9a-f]+$")
API = "https://api.github.com"
REGISTRY = "https://ghcr.io"


def api(method: str, url: str, data: bytes | None = None) -> tuple[int, object]:
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", f"Bearer {TOKEN}")
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    req.add_header("User-Agent", "klaxui-ghcr-cleanup")
    try:
        with urllib.request.urlopen(req) as resp:
            body = resp.read()
            return resp.status, json.loads(body) if body else None
    except urllib.error.HTTPError as err:
        body = err.read()
        parsed = json.loads(body) if body else {"message": str(err)}
        return err.code, parsed


def list_versions() -> list[dict]:
    versions: list[dict] = []
    page = 1
    while True:
        status, payload = api(
            "GET",
            f"{API}/users/{OWNER}/packages/container/{PACKAGE}/versions?per_page=100&page={page}",
        )
        if status != 200:
            raise SystemExit(f"list versions failed: {status} {payload}")
        if not payload:
            break
        versions.extend(payload)
        if len(payload) < 100:
            break
        page += 1
    return versions


def registry_token() -> str:
    req = urllib.request.Request(
        f"{REGISTRY}/token?service=ghcr.io&scope=repository:{OWNER}/{PACKAGE}:pull"
    )
    req.add_header("Authorization", f"Bearer {TOKEN}")
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())["token"]


def fetch_manifest(digest: str, token: str) -> dict | None:
    req = urllib.request.Request(f"{REGISTRY}/v2/{OWNER}/{PACKAGE}/manifests/{digest}")
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header(
        "Accept",
        ", ".join(
            [
                "application/vnd.oci.image.index.v1+json",
                "application/vnd.docker.distribution.manifest.list.v2+json",
                "application/vnd.oci.image.manifest.v1+json",
                "application/vnd.docker.distribution.manifest.v2+json",
            ]
        ),
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read())
    except urllib.error.HTTPError:
        return None


def child_digests(manifest: dict | None) -> set[str]:
    if not manifest:
        return set()
    found: set[str] = set()
    for item in manifest.get("manifests") or []:
        digest = item.get("digest")
        if digest:
            found.add(digest)
    subject = (manifest.get("subject") or {}).get("digest")
    if subject:
        found.add(subject)
    return found


def tags_of(version: dict) -> list[str]:
    return list((version.get("metadata") or {}).get("container", {}).get("tags") or [])


def keep_tag(tag: str) -> bool:
    return tag in KEEP_TAGS or bool(SEMVER.match(tag))


def parse_time(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def main() -> int:
    versions = list_versions()
    token = registry_token()
    cutoff = datetime.now(timezone.utc) - MAX_AGE
    manifests = {version.get("name") or "": fetch_manifest(version.get("name") or "", token) for version in versions}

    kept_digests: set[str] = set()
    for version in versions:
        tags = tags_of(version)
        digest = version.get("name") or ""
        created = parse_time(version["created_at"])
        sha_only = bool(tags) and all(SHA_TAG.match(tag) for tag in tags)
        untagged = len(tags) == 0
        if any(keep_tag(tag) for tag in tags) or (not untagged and not sha_only) or created > cutoff:
            kept_digests.add(digest)

    protected = set(kept_digests)
    for digest in list(kept_digests):
        protected.update(child_digests(manifests.get(digest)))
    # Attestations and other referrers point at the image they describe.
    changed = True
    while changed:
        changed = False
        for digest, manifest in manifests.items():
            subject = ((manifest or {}).get("subject") or {}).get("digest")
            if digest not in protected and subject in protected:
                protected.add(digest)
                protected.update(child_digests(manifest))
                changed = True

    deleted = 0
    kept = 0
    for version in versions:
        tags = tags_of(version)
        digest = version.get("name") or ""
        created = parse_time(version["created_at"])
        version_id = version["id"]
        if digest in protected or any(keep_tag(tag) for tag in tags):
            kept += 1
            print(f"keep protected {digest} tags={tags}")
            continue
        untagged = len(tags) == 0
        sha_only = bool(tags) and all(SHA_TAG.match(tag) for tag in tags)
        if not (untagged or sha_only):
            kept += 1
            print(f"keep other tags {digest} tags={tags}")
            continue
        if created > cutoff:
            kept += 1
            print(f"keep recent {digest} tags={tags} created={version['created_at']}")
            continue
        action = "would delete" if DRY_RUN else "delete"
        print(f"{action} {digest} id={version_id} tags={tags} created={version['created_at']}")
        if not DRY_RUN:
            status, payload = api(
                "DELETE",
                f"{API}/users/{OWNER}/packages/container/{PACKAGE}/versions/{version_id}",
            )
            if status not in {200, 204}:
                print(f"delete failed {version_id}: {status} {payload}", file=sys.stderr)
                return 1
        deleted += 1
    print(f"done dry_run={DRY_RUN} deleted={deleted} kept={kept}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
