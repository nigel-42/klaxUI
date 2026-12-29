package hub

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/gorilla/websocket"

	"github.com/nigel-42/klaxUI/internal/compat"
	"github.com/nigel-42/klaxUI/internal/version"
)

var livePaths = []string{
	"/core/health",
	"/core/cases",
	"/core/adapters",
	"/core/scheduled",
	"/core/held",
	"/core/outbox",
}

// Snapshot is the live JSON payload pushed to WebSocket clients.
type Snapshot struct {
	Type      string                     `json:"type"`
	FetchedAt string                     `json:"fetched_at"`
	Health    json.RawMessage            `json:"health"`
	Cases     json.RawMessage            `json:"cases"`
	Adapters  json.RawMessage            `json:"adapters"`
	Scheduled json.RawMessage            `json:"scheduled"`
	Held      json.RawMessage            `json:"held"`
	Outbox    json.RawMessage            `json:"outbox"`
	Errors    map[string]string          `json:"errors,omitempty"`
	KlaxUI    version.Info               `json:"klaxui"`
	Klaxoff   compat.Status              `json:"klaxoff"`
}

// Hub polls Klaxoff and broadcasts snapshots to connected clients.
type Hub struct {
	baseURL  string
	token    string
	interval time.Duration
	client   *http.Client
	logger   *slog.Logger
	upgrader websocket.Upgrader

	mu       sync.Mutex
	clients  map[*client]struct{}
	latest   []byte
	refresh  chan struct{}
}

type client struct {
	conn *websocket.Conn
	send chan []byte
}

// New returns a hub. Call Run to start polling.
func New(baseURL, token string, interval time.Duration, logger *slog.Logger) *Hub {
	if logger == nil {
		logger = slog.Default()
	}
	if interval <= 0 {
		interval = 2 * time.Second
	}
	return &Hub{
		baseURL:  baseURL,
		token:    token,
		interval: interval,
		client:   &http.Client{Timeout: 10 * time.Second},
		logger:   logger,
		upgrader: websocket.Upgrader{CheckOrigin: func(r *http.Request) bool { return true }},
		clients:  map[*client]struct{}{},
		refresh:  make(chan struct{}, 1),
	}
}

// Refresh asks the poller to fetch immediately.
func (h *Hub) Refresh() {
	select {
	case h.refresh <- struct{}{}:
	default:
	}
}

// Run polls until ctx is cancelled.
func (h *Hub) Run(ctx context.Context) {
	h.pollAndBroadcast(ctx)
	ticker := time.NewTicker(h.interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			h.closeAll()
			return
		case <-ticker.C:
			h.pollAndBroadcast(ctx)
		case <-h.refresh:
			h.pollAndBroadcast(ctx)
		}
	}
}

// ServeWS upgrades the request and streams snapshots.
func (h *Hub) ServeWS(w http.ResponseWriter, r *http.Request) {
	conn, err := h.upgrader.Upgrade(w, r, nil)
	if err != nil {
		h.logger.Error("websocket upgrade failed", "err", err)
		return
	}
	c := &client{conn: conn, send: make(chan []byte, 4)}
	h.mu.Lock()
	h.clients[c] = struct{}{}
	latest := append([]byte(nil), h.latest...)
	h.mu.Unlock()

	if len(latest) > 0 {
		c.send <- latest
	}

	go h.writeLoop(c)
	h.readLoop(c)
}

// Latest returns the last encoded snapshot, if any.
func (h *Hub) Latest() []byte {
	h.mu.Lock()
	defer h.mu.Unlock()
	return append([]byte(nil), h.latest...)
}

// ClientCount is used by tests.
func (h *Hub) ClientCount() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.clients)
}

func (h *Hub) pollAndBroadcast(ctx context.Context) {
	snap := h.fetch(ctx)
	raw, err := json.Marshal(snap)
	if err != nil {
		h.logger.Error("encode snapshot failed", "err", err)
		return
	}
	h.mu.Lock()
	h.latest = raw
	clients := make([]*client, 0, len(h.clients))
	for c := range h.clients {
		clients = append(clients, c)
	}
	h.mu.Unlock()
	for _, c := range clients {
		func() {
			defer func() { _ = recover() }()
			select {
			case c.send <- raw:
			default:
			}
		}()
	}
}

func (h *Hub) fetch(ctx context.Context) Snapshot {
	snap := Snapshot{
		Type:      "snapshot",
		FetchedAt: time.Now().UTC().Format(time.RFC3339Nano),
		Errors:    map[string]string{},
	}
	assign := map[string]*json.RawMessage{
		"/core/health":    &snap.Health,
		"/core/cases":     &snap.Cases,
		"/core/adapters":  &snap.Adapters,
		"/core/scheduled": &snap.Scheduled,
		"/core/held":      &snap.Held,
		"/core/outbox":    &snap.Outbox,
	}
	for _, path := range livePaths {
		raw, err := h.get(ctx, path)
		if err != nil {
			snap.Errors[path] = err.Error()
			*assign[path] = json.RawMessage("null")
			continue
		}
		*assign[path] = raw
	}
	if len(snap.Errors) == 0 {
		snap.Errors = nil
	}
	snap.KlaxUI = version.Current()
	snap.Klaxoff = h.fetchKlaxoffVersion(ctx)
	return snap
}

func (h *Hub) fetchKlaxoffVersion(ctx context.Context) compat.Status {
	raw, err := h.get(ctx, "/core/version")
	if err != nil {
		return compat.Unavailable()
	}
	var payload struct {
		Version   string `json:"version"`
		Commit    string `json:"commit"`
		BuildTime string `json:"build_time"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil || payload.Version == "" {
		return compat.Unavailable()
	}
	return compat.FromVersion(payload.Version, payload.Commit, payload.BuildTime)
}

// VersionStatus returns the latest klaxUI and Klaxoff version payload.
func (h *Hub) VersionStatus() map[string]any {
	h.mu.Lock()
	latest := append([]byte(nil), h.latest...)
	h.mu.Unlock()
	out := map[string]any{
		"klaxui":  version.Current(),
		"klaxoff": compat.Unavailable(),
	}
	if len(latest) == 0 {
		return out
	}
	var snap Snapshot
	if err := json.Unmarshal(latest, &snap); err != nil {
		return out
	}
	out["klaxui"] = snap.KlaxUI
	out["klaxoff"] = snap.Klaxoff
	return out
}

func (h *Hub) get(ctx context.Context, path string) (json.RawMessage, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, h.baseURL+path, nil)
	if err != nil {
		return nil, err
	}
	if h.token != "" {
		req.Header.Set("Authorization", "Bearer "+h.token)
	}
	resp, err := h.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("status %d: %s", resp.StatusCode, string(body))
	}
	if !json.Valid(body) {
		return nil, fmt.Errorf("invalid json from %s", path)
	}
	return json.RawMessage(body), nil
}

func (h *Hub) writeLoop(c *client) {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case msg, ok := <-c.send:
			if !ok {
				_ = c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			_ = c.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := c.conn.WriteMessage(websocket.TextMessage, msg); err != nil {
				return
			}
		case <-ticker.C:
			_ = c.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

func (h *Hub) readLoop(c *client) {
	defer h.remove(c)
	c.conn.SetReadLimit(1024)
	_ = c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.conn.SetPongHandler(func(string) error {
		_ = c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})
	for {
		if _, _, err := c.conn.ReadMessage(); err != nil {
			return
		}
	}
}

func (h *Hub) remove(c *client) {
	h.mu.Lock()
	if _, ok := h.clients[c]; ok {
		delete(h.clients, c)
		close(c.send)
	}
	h.mu.Unlock()
	_ = c.conn.Close()
}

func (h *Hub) closeAll() {
	h.mu.Lock()
	clients := make([]*client, 0, len(h.clients))
	for c := range h.clients {
		clients = append(clients, c)
	}
	h.mu.Unlock()
	for _, c := range clients {
		h.remove(c)
	}
}
