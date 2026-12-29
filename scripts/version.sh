#!/bin/sh
# Print klaxUI version metadata.
# Usage:
#   scripts/version.sh              # VERSION=... COMMIT=... BUILD_TIME=...
#   scripts/version.sh --ldflags    # -X flags for go build
#   scripts/version.sh --version    # version string only
set -eu

mode=env
case "${1:-}" in
  --ldflags) mode=ldflags ;;
  --version) mode=version ;;
  --commit) mode=commit ;;
  --build-time) mode=build_time ;;
  "") ;;
  *)
    echo "usage: $0 [--ldflags|--version|--commit|--build-time]" >&2
    exit 2
    ;;
esac

utc_now() {
  date -u +%Y%m%dT%H%M%SZ
}

short_sha() {
  git rev-parse --short=7 HEAD 2>/dev/null || true
}

random_hex() {
  if command -v od >/dev/null 2>&1; then
    od -An -N4 -tx1 /dev/urandom | tr -d ' \n'
  else
    echo "nogit"
  fi
}

have_git() {
  command -v git >/dev/null 2>&1 && git rev-parse --is-inside-work-tree >/dev/null 2>&1
}

strip_v() {
  printf '%s' "$1" | sed 's/^v//'
}

last_release() {
  tag=$(git describe --tags --abbrev=0 --match 'v[0-9]*' 2>/dev/null || true)
  if [ -n "$tag" ]; then
    strip_v "$tag"
  else
    echo "0.0.0"
  fi
}

commits_since() {
  base=$1
  if [ "$base" = "0.0.0" ]; then
    git rev-list --count HEAD
  else
    git rev-list --count "v${base}..HEAD" 2>/dev/null || git rev-list --count HEAD
  fi
}

compute() {
  build_time=$(utc_now)
  commit=unknown
  dirty=""

  if [ -n "${VERSION:-}" ]; then
    version=$VERSION
    if have_git; then
      commit=$(short_sha)
    fi
    if [ -n "${COMMIT:-}" ]; then commit=$COMMIT; fi
    if [ -n "${BUILD_TIME:-}" ]; then build_time=$BUILD_TIME; fi
    return
  fi

  ref=${GITHUB_REF:-}
  if [ -n "$ref" ]; then
    case "$ref" in
      refs/tags/v*)
        version=$(strip_v "${ref#refs/tags/}")
        ;;
      refs/heads/main)
        if have_git; then
          last=$(last_release)
          count=$(commits_since "$last")
          sha=$(short_sha)
          version="${last}+main.${count}.${sha}"
          commit=$sha
        else
          version="0.0.0+main.0.unknown"
        fi
        if [ -n "${BUILD_TIME:-}" ]; then build_time=$BUILD_TIME; fi
        return
        ;;
    esac
    if [ -n "${version:-}" ]; then
      if have_git; then
        commit=$(short_sha)
      fi
      if [ -n "${COMMIT:-}" ]; then commit=$COMMIT; fi
      if [ -n "${BUILD_TIME:-}" ]; then build_time=$BUILD_TIME; fi
      return
    fi
  fi

  if have_git; then
    sha=$(short_sha)
    commit=$sha
    if ! git diff --quiet --ignore-submodules HEAD 2>/dev/null || ! git diff --cached --quiet --ignore-submodules HEAD 2>/dev/null; then
      dirty="-dirty"
    fi
    version="dev-${build_time}-${sha}${dirty}"
  else
    hash=$(random_hex)
    commit=$hash
    version="dev-${build_time}-${hash}"
  fi
  if [ -n "${COMMIT:-}" ]; then commit=$COMMIT; fi
  if [ -n "${BUILD_TIME:-}" ]; then build_time=$BUILD_TIME; fi
}

compute

case "$mode" in
  version) printf '%s\n' "$version" ;;
  commit) printf '%s\n' "$commit" ;;
  build_time) printf '%s\n' "$build_time" ;;
  ldflags)
    printf '%s\n' "-X github.com/nigel-42/klaxUI/internal/version.Version=${version} -X github.com/nigel-42/klaxUI/internal/version.Commit=${commit} -X github.com/nigel-42/klaxUI/internal/version.BuildTime=${build_time}"
    ;;
  env)
    printf 'VERSION=%s\nCOMMIT=%s\nBUILD_TIME=%s\n' "$version" "$commit" "$build_time"
    ;;
esac
