# CI and releases

At-a-glance operator reference for klaxUI workflows, image tags, version strings, and cutting a release. The short narrative is in [docs/releasing.md](../releasing.md).

## Workflows

| Workflow | File | Triggers | Produces |
| --- | --- | --- | --- |
| `container` | [`.github/workflows/container.yml`](../../.github/workflows/container.yml) | Push to `main`, push of a `v*` tag, pull request | `test` job: `docker build --target test .` (frontend typecheck, SPA build, `go test ./...`, `CGO_ENABLED=0 go test ./...`, `scripts/version_test.sh`). `image` job (after `test`): multi-arch `linux/amd64` and `linux/arm64` runtime image. Pushes to GHCR on `main` and `v*` tags. Pull requests build the image and do not push. |
| `release-please` | [`.github/workflows/release-please.yml`](../../.github/workflows/release-please.yml) | Push to `main` | Opens or updates the release pull request. When that pull request is merged, creates the GitHub release and `vX.Y.Z` tag, then builds and pushes the semver images. |

There is no separate tests-only workflow. Tests run in the `test` job of `container`.

Tags created by release-please use `GITHUB_TOKEN`, so they do not start `container`. The `image` job in `release-please` publishes the release tags itself.

## Image tags and baked version strings

Image: `ghcr.io/nigel-42/klaxui`. There is no `latest` tag. Packages are private.

| Build | Image tags | Baked version string |
| --- | --- | --- |
| Local `make build`, local `docker build`, or a checkout that is not `main` or a `v*` tag | none (local image only) | `dev-<UTC yyyymmddThhmmssZ>-<shortSha>[-dirty]`. No git metadata: a random hex hash replaces `<shortSha>`. Unstamped `go run` / `go build` leave the binary at `dev`. |
| Pull request (`container`) | built as `pr-<number>`, not pushed | `dev-<UTC yyyymmddThhmmssZ>-<shortSha>[-dirty]` (`GITHUB_REF` is `refs/pull/<n>/merge`) |
| Push to `main` (`container`) | `main`, `sha-<short>` | `<lastRelease>+main.<commitsSince>.<shortSha>`. Before the first release, `lastRelease` is `0.0.0` (example: `0.0.0+main.10.7c79f33`). |
| Release (`release-please` `image` job, or a manually pushed `v*` tag via `container`) | `X.Y.Z`, `X.Y`, `X` | `X.Y.Z` |

Every published image also sets the OCI label `org.opencontainers.image.version` to the baked version string. The process logs `version`, `commit`, and `build_time` at startup. The menu shows `klaxUI <version>`.

## Version bumps

release-please reads squash-merge titles as conventional commits. Config: [`release-please-config.json`](../../release-please-config.json) (`bump-minor-pre-major`, `bump-patch-for-minor-pre-major`, first release `0.1.0`).

| Title | Before 1.0 (from `0.1.0`) | After 1.0 (from `1.2.3`) |
| --- | --- | --- |
| `fix: …` | patch → `0.1.1` | patch → `1.2.4` |
| `feat: …` | patch → `0.1.1` | minor → `1.3.0` |
| `feat!: …` or a `BREAKING CHANGE:` footer | minor → `0.2.0` | major → `2.0.0` |
| `docs: …`, `chore: …`, `ci: …`, `test: …`, `refactor: …`, `style: …`, `build: …` | no bump | no bump |
| `perf: …` | patch → `0.1.1` | patch → `1.2.4` |

A hidden type with `!` (for example `chore!:`) is a breaking change and follows the breaking-change row. The highest bump among commits since the last release wins. Commits that do not bump still appear in the changelog when a release is cut.

## Cut a release

1. Land conventional-commit squash merges on `main`. `release-please` opens or updates a release pull request titled like `chore(main): release 0.1.0`.
2. Review that pull request (changelog and version). Merge it.
3. Merging creates the GitHub release and the `vX.Y.Z` tag. The same `release-please` run then checks out the tag and pushes `ghcr.io/nigel-42/klaxui:X.Y.Z`, `:X.Y`, and `:X`, stamped with version `X.Y.Z`.
4. Confirm the image:

```bash
docker pull ghcr.io/nigel-42/klaxui:X.Y.Z
docker inspect --format '{{ index .Config.Labels "org.opencontainers.image.version" }}' \
  ghcr.io/nigel-42/klaxui:X.Y.Z
```

The inspect output should be `X.Y.Z`. Starting the container should log the same version. `docker login ghcr.io` needs a PAT with `read:packages`.

### Force a version with `Release-As`

Put a `Release-As` footer on a commit that lands on `main` (include it in the squash-merge message):

```
chore: prepare 1.0.0

Release-As: 1.0.0
```

The next release-please pull request uses that version. Merge it as usual.

## Supported Klaxoff range

The BFF constant is `compat.SupportedRange` in [`internal/compat/compat.go`](../../internal/compat/compat.go):

```
>=0.1.0 <0.2.0
```

klaxUI polls Klaxoff `GET /core/version` and classifies the result as `in_range`, `out_of_range`, `unavailable`, or `dev`. Build metadata after `+` is ignored. Versions that start with `dev-` skip the range check.

| Change | When to bump `SupportedRange` |
| --- | --- |
| klaxUI now requires a newer Klaxoff 0.1.x API | Raise the lower bound, for example `>=0.1.3 <0.2.0` |
| Klaxoff ships `0.2.0` and klaxUI is updated for it | Move the window, for example `>=0.2.0 <0.3.0` |
| klaxUI-only change that still speaks the same Klaxoff range | Leave the constant unchanged |

## Titles and branches

| Item | Convention | Example |
| --- | --- | --- |
| Squash-merge title | Conventional commit: `type: summary`, or `type!: summary` for a breaking change | `feat: show Klaxoff version in the menu` |
| Breaking footer | `BREAKING CHANGE:` on its own line in the commit body | `BREAKING CHANGE: drop Klaxoff 0.1` |
| Branch | `<type>/<kebab-summary>` | `feat/semver-versioning` |
