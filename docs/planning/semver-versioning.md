# Semver versioning

Parent issue: #22. Branch: `feat/semver-versioning`.

These decisions are shared with Klaxoff, which is adding the same release and version-string rules in parallel.

## Releases

- Releases use [release-please](https://github.com/googleapis/release-please).
- Before 1.0, a breaking change bumps the minor version, and `feat` / `fix` bump the patch (`bump-minor-pre-major`, `bump-patch-for-minor-pre-major`).
- The first release is `0.1.0` (`v0.1.0` tag).
- Squash-merge titles are conventional commits. Branches are named `<type>/<kebab-summary>`.

## Version strings

| Build | Version string |
| --- | --- |
| Tag / release | `X.Y.Z` |
| GitHub `main` | `<lastRelease>+main.<commitsSince>.<shortSha>` |
| Local and dev container | `dev-<UTC yyyymmddThhmmssZ>-<shortSha>[-dirty]` |

Before any release, `lastRelease` is `0.0.0`. A local build with no git metadata uses a random hex hash in place of `<shortSha>`.

The version, commit, and build time are injected with `-ldflags -X`. klaxUI logs them at startup.

## Klaxoff compatibility

Klaxoff will expose token-protected `GET /core/version` returning `{"version","commit","build_time"}`.

klaxUI supports Klaxoff `>=0.2.0 <0.3.0`. Build metadata after `+` is ignored when comparing. The BFF classifies the Klaxoff version as:

| State | Meaning |
| --- | --- |
| `in_range` | Parsed version is inside the supported range |
| `out_of_range` | Parsed version is outside the supported range |
| `unavailable` | Unreachable, 404, or any other error |
| `dev` | Version starts with `dev-`; compatibility is not checked |

The menu shows `klaxUI <version>` on every page, with the Klaxoff version on the next line. Out-of-range versions are amber and show the supported range in a tooltip. Unavailable shows `(Klaxoff unavailable)`. Dev builds show the dev version with a neutral note that compatibility is not checked.

## Steps

1. **22.1** Planning doc (this file).
2. **22.2** Version package, POSIX version script, Dockerfile/Makefile/dev-container wiring, startup log.
3. **22.3** BFF fetches Klaxoff `/core/version`, checks the supported range, and publishes the result on the WebSocket snapshot and a BFF endpoint.
4. **22.4** Menu version display for every compatibility state.
5. **22.5** GHCR version stamping, release-please, and a releasing doc.
