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
		case "/core/kinds":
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
	if snap.Klaxoff.State != "unavailable" {
		t.Fatalf("missing version state = %s", snap.Klaxoff.State)
	}
}

func TestHubKlaxoffVersionStates(t *testing.T) {
	cases := []struct {
		name    string
		status  int
		body    string
		want    string
		version string
	}{
		{"in_range", 200, `{"version":"0.2.0","commit":"abc","build_time":"now"}`, "in_range", "0.2.0"},
		{"in_range_03", 200, `{"version":"0.3.0","commit":"abc","build_time":"now"}`, "in_range", "0.3.0"},
		{"out_of_range", 200, `{"version":"0.4.0","commit":"abc","build_time":"now"}`, "out_of_range", "0.4.0"},
		{"dev", 200, `{"version":"dev-20261229T194500Z-abc1234","commit":"abc1234","build_time":"now"}`, "dev", "dev-20261229T194500Z-abc1234"},
		{"unavailable", 404, `{"error":"not found"}`, "unavailable", ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				if r.URL.Path == "/core/version" {
					w.WriteHeader(tc.status)
					_, _ = w.Write([]byte(tc.body))
					return
				}
				if r.URL.Path == "/core/health" {
					_, _ = w.Write([]byte(`{"status":"ok"}`))
					return
				}
				_, _ = w.Write([]byte(`[]`))
			}))
			defer upstream.Close()

			h := New(upstream.URL, "", 20*time.Millisecond, nil)
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			go h.Run(ctx)

			deadline := time.Now().Add(2 * time.Second)
			for time.Now().Before(deadline) && len(h.Latest()) == 0 {
				time.Sleep(10 * time.Millisecond)
			}
			var snap Snapshot
			if err := json.Unmarshal(h.Latest(), &snap); err != nil {
				t.Fatal(err)
			}
			if snap.Klaxoff.State != tc.want {
				t.Fatalf("state = %s, want %s", snap.Klaxoff.State, tc.want)
			}
			if snap.Klaxoff.Version != tc.version {
				t.Fatalf("version = %s, want %s", snap.Klaxoff.Version, tc.version)
			}
			if snap.Klaxoff.SupportedRange != ">=0.2.0 <0.4.0" {
				t.Fatalf("range = %s", snap.Klaxoff.SupportedRange)
			}
			if snap.KlaxUI.Version == "" {
				t.Fatal("missing klaxUI version")
			}
		})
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
