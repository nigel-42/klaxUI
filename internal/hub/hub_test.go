package hub

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func TestHubPollsLiveRoutesAndBroadcasts(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if got := r.Header.Get("Authorization"); got != "Bearer tok" {
			t.Errorf("auth = %q", got)
		}
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/core/health":
			_, _ = w.Write([]byte(`{"status":"ok","log_pruner":{"running":true,"dead":false,"failures":0,"last_run":"","last_error":""}}`))
		case "/core/cases":
			_, _ = w.Write([]byte(`[{"id":1,"severity":"critical"}]`))
		case "/core/adapters":
			_, _ = w.Write([]byte(`[]`))
		case "/core/scheduled":
			_, _ = w.Write([]byte(`[]`))
		case "/core/held":
			_, _ = w.Write([]byte(`[]`))
		case "/core/outbox":
			_, _ = w.Write([]byte(`[]`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer upstream.Close()

	h := New(upstream.URL, "tok", 50*time.Millisecond, nil)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go h.Run(ctx)

	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) && len(h.Latest()) == 0 {
		time.Sleep(10 * time.Millisecond)
	}
	if len(h.Latest()) == 0 {
		t.Fatal("no snapshot")
	}

	srv := httptest.NewServer(http.HandlerFunc(h.ServeWS))
	defer srv.Close()
	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http")
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()

	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	_, msg, err := conn.ReadMessage()
	if err != nil {
		t.Fatal(err)
	}
	var snap Snapshot
	if err := json.Unmarshal(msg, &snap); err != nil {
		t.Fatal(err)
	}
	if snap.Type != "snapshot" {
		t.Fatalf("type = %s", snap.Type)
	}
	if !strings.Contains(string(snap.Cases), `"id":1`) {
		t.Fatalf("cases = %s", snap.Cases)
	}
	if h.ClientCount() != 1 {
		t.Fatalf("clients = %d", h.ClientCount())
	}
}

func TestHubRefreshFetchesImmediately(t *testing.T) {
	var hits atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/core/health" {
			_, _ = w.Write([]byte(`{"status":"ok"}`))
			return
		}
		_, _ = w.Write([]byte(`[]`))
	}))
	defer upstream.Close()

	h := New(upstream.URL, "", time.Hour, nil)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go h.Run(ctx)

	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) && len(h.Latest()) == 0 {
		time.Sleep(10 * time.Millisecond)
	}
	before := hits.Load()
	h.Refresh()
	deadline = time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) && hits.Load() <= before {
		time.Sleep(10 * time.Millisecond)
	}
	if hits.Load() <= before {
		t.Fatal("refresh did not poll")
	}
}
