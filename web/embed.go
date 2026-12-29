package web

import "embed"

// Dist holds the built SPA. A placeholder .gitkeep is enough for `go test`
// before the frontend is built; the server then serves a development fallback.
//
//go:embed all:dist
var Dist embed.FS
