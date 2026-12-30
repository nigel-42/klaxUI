VERSION ?= $(shell ./scripts/version.sh --version)
COMMIT ?= $(shell ./scripts/version.sh --commit)
BUILD_TIME ?= $(shell ./scripts/version.sh --build-time)
LDFLAGS = -s -w -X github.com/nigel-42/klaxUI/internal/version.Version=$(VERSION) -X github.com/nigel-42/klaxUI/internal/version.Commit=$(COMMIT) -X github.com/nigel-42/klaxUI/internal/version.BuildTime=$(BUILD_TIME)

.PHONY: version test build web

version:
	@./scripts/version.sh

web:
	cd web && npm ci && npm run build

build: web
	CGO_ENABLED=0 go build -trimpath -ldflags="$(LDFLAGS)" -o klaxui ./cmd/klaxui

test:
	cd web && npm ci && npx tsc --noEmit && npm test && npm run build
	go test -race ./...
	CGO_ENABLED=0 go test ./...
	sh ./scripts/version_test.sh
	sh ./scripts/check_compose_example.sh
