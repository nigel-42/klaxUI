package server

import (
	"encoding/json"
	"io/fs"
	"log/slog"
	"net/http"
	"strings"

	"github.com/nigel-42/klaxUI/internal/hub"
	"github.com/nigel-42/klaxUI/internal/proxy"
)

// Options wires the BFF HTTP server.
type Options struct {
	Proxy  *proxy.Proxy
	Hub    *hub.Hub
	Static fs.FS
	Logger *slog.Logger
}

// New returns the klaxUI handler: /healthz, /api/*, /ws, and the SPA.
func New(opts Options) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /version", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if opts.Hub == nil {
			_ = json.NewEncoder(w).Encode(map[string]any{"klaxoff": map[string]string{"state": "unavailable"}})
			return
		}
		_ = json.NewEncoder(w).Encode(opts.Hub.VersionStatus())
	})
	if opts.Proxy != nil {
		mux.Handle("/api/", opts.Proxy)
	}
	if opts.Hub != nil {
		mux.HandleFunc("/ws", opts.Hub.ServeWS)
	}
	mux.Handle("/", spaHandler(opts.Static))
	return mux
}

func spaHandler(static fs.FS) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api" || strings.HasPrefix(r.URL.Path, "/api/") || r.URL.Path == "/ws" || r.URL.Path == "/healthz" || r.URL.Path == "/version" {
			http.NotFound(w, r)
			return
		}
		if static == nil {
			writeDevFallback(w)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, "/")
		if name == "" {
			name = "index.html"
		}
		if file, err := static.Open(name); err == nil {
			_ = file.Close()
			http.FileServer(http.FS(static)).ServeHTTP(w, r)
			return
		}
		if index, err := fs.ReadFile(static, "index.html"); err == nil {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = w.Write(index)
			return
		}
		writeDevFallback(w)
	})
}

func writeDevFallback(w http.ResponseWriter) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`<!DOCTYPE html><html><body><p>klaxUI frontend is not built. Run <code>npm run build</code> in <code>web/</code>, or use the Vite dev server.</p></body></html>`))
}
