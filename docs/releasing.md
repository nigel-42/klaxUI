# Releasing klaxUI

klaxUI uses [release-please](https://github.com/googleapis/release-please) and the same pre-1.0 rules as Klaxoff. Tables for workflows, tags, bumps, and the Klaxoff range: [docs/reference/ci-and-releases.md](reference/ci-and-releases.md).

## Commit and branch names

- Squash-merge titles are conventional commits: `feat: …`, `fix: …`, `docs: …`, `chore: …`.
- A breaking change uses `feat!:` or a `BREAKING CHANGE:` footer.
- Branches are named `<type>/<kebab-summary>`, for example `feat/semver-versioning`.

Before 1.0, a breaking change bumps the minor version. `feat` and `fix` bump the patch. The first release is `0.1.0`.

## What a release does

Merging to `main` lets release-please open or update a release pull request. Merging that pull request creates the GitHub release and `vX.Y.Z` tag.

Tags created with `GITHUB_TOKEN` do not start other workflows. The release-please workflow therefore builds and pushes the semver images itself:

- `ghcr.io/nigel-42/klaxui:X.Y.Z`
- `ghcr.io/nigel-42/klaxui:X.Y`
- `ghcr.io/nigel-42/klaxui:X`

The image is stamped with version `X.Y.Z` and the OCI label `org.opencontainers.image.version`.

The same release run also attaches GoReleaser archives and `checksums.txt` for darwin, linux, windows, and android/arm64.

Pushes to `main` still publish `ghcr.io/nigel-42/klaxui:latest`, `:main`, and `sha-<short>`, stamped with `<lastRelease>+main.<commitsSince>.<shortSha>`. `latest` tracks the newest `main` build.

## Local version strings

`./scripts/version.sh` prints the version for the current checkout. `make build` injects that value into the binary. Local and dev-container builds use `dev-<UTC yyyymmddThhmmssZ>-<shortSha>[-dirty]`.
