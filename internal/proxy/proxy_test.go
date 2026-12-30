package proxy

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

func TestProxyStripsAPIPrefixAndForwardsJSON(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/core/health" {
			t.Errorf("path = %s", r.URL.Path)
		}
		if r.URL.Query().Get("topic") != "disk" {
			t.Errorf("query = %s", r.URL.RawQuery)
		}
		if got := r.Header.Get("Authorization"); got != "" {
			t.Errorf("unexpected auth %q", got)
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	}))
	defer upstream.Close()

	p, err := New(upstream.URL, "", nil)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/core/health?topic=disk", nil)
	rec := httptest.NewRecorder()
	p.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if rec.Body.String() != `{"status":"ok"}` {
		t.Fatalf("body = %s", rec.Body.String())
	}
}

func TestProxyInjectsBearerToken(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if got := r.Header.Get("Authorization"); got != "Bearer secret" {
			t.Errorf("auth = %q", got)
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))
	defer upstream.Close()

	p, err := New(upstream.URL, "secret", nil)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/core/settings", nil)
	req.Header.Set("Authorization", "Bearer browser")
	rec := httptest.NewRecorder()
	p.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
}

func TestProxyForwardsErrorStatusAndBody(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"error":"unauthorized"}`))
	}))
	defer upstream.Close()

	p, err := New(upstream.URL, "", nil)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/core/cases", nil)
	rec := httptest.NewRecorder()
	p.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d", rec.Code)
	}
	body, _ := io.ReadAll(rec.Body)
	if string(body) != `{"error":"unauthorized"}` {
		t.Fatalf("body = %s", body)
	}
}

func TestProxyKlaxoff02RoutesAndKindFilter(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/core/kinds":
			_, _ = w.Write([]byte(`[{"name":"ntfy"}]`))
		case r.Method == http.MethodGet && r.URL.Path == "/core/kinds/ntfy":
			_, _ = w.Write([]byte(`{"name":"ntfy"}`))
		case r.Method == http.MethodGet && r.URL.Path == "/core/kinds/ntfy/settings":
			_, _ = w.Write([]byte(`{"kind":"ntfy","settings":{"backoff":1},"secrets":{}}`))
		case r.Method == http.MethodPut && r.URL.Path == "/core/kinds/ntfy/settings":
			_, _ = w.Write([]byte(`{"kind":"ntfy"}`))
		case r.Method == http.MethodGet && r.URL.Path == "/core/targets":
			if r.URL.Query().Get("kind") != "ntfy" {
				t.Errorf("kind filter = %q", r.URL.Query().Get("kind"))
			}
			_, _ = w.Write([]byte(`[{"id":1,"kind":"ntfy"}]`))
		case r.Method == http.MethodPost && r.URL.Path == "/core/targets":
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{"id":2}`))
		case r.Method == http.MethodPut && r.URL.Path == "/core/targets/1":
			_, _ = w.Write([]byte(`{"id":1}`))
		case r.Method == http.MethodGet && r.URL.Path == "/core/sources" && r.URL.Query().Get("kind") == "http":
			_, _ = w.Write([]byte(`[]`))
		case r.Method == http.MethodGet && r.URL.Path == "/core/ack-sources" && r.URL.Query().Get("kind") == "http-ack":
			_, _ = w.Write([]byte(`[]`))
		case r.Method == http.MethodPost && r.URL.Path == "/core/kinds/ntfy/actions/restart":
			_, _ = w.Write([]byte(`{"ok":true,"message":"restarted"}`))
		case r.Method == http.MethodPost && r.URL.Path == "/core/targets/1/actions/send_test":
			_, _ = w.Write([]byte(`{"ok":true,"message":"test sent"}`))
		default:
			t.Errorf("unexpected %s %s", r.Method, r.URL.String())
			http.NotFound(w, r)
		}
	}))
	defer upstream.Close()

	p, err := New(upstream.URL, "", nil)
	if err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		method string
		path   string
		body   string
		status int
		want   string
	}{
		{http.MethodGet, "/api/core/kinds", "", 200, `"name":"ntfy"`},
		{http.MethodGet, "/api/core/kinds/ntfy", "", 200, `"name":"ntfy"`},
		{http.MethodGet, "/api/core/kinds/ntfy/settings", "", 200, `"backoff":1`},
		{http.MethodPut, "/api/core/kinds/ntfy/settings", `{"settings":{"backoff":1}}`, 200, `"kind":"ntfy"`},
		{http.MethodGet, "/api/core/targets?kind=ntfy", "", 200, `"id":1`},
		{http.MethodPost, "/api/core/targets", `{"kind":"ntfy","name":"phone"}`, 201, `"id":2`},
		{http.MethodPut, "/api/core/targets/1", `{"kind":"ntfy","name":"phone"}`, 200, `"id":1`},
		{http.MethodGet, "/api/core/sources?kind=http", "", 200, `[]`},
		{http.MethodGet, "/api/core/ack-sources?kind=http-ack", "", 200, `[]`},
		{http.MethodPost, "/api/core/kinds/ntfy/actions/restart", "", 200, `"ok":true`},
		{http.MethodPost, "/api/core/targets/1/actions/send_test", "", 200, `"test sent"`},
	}
	for _, tc := range cases {
		var body *strings.Reader
		if tc.body != "" {
			body = strings.NewReader(tc.body)
		} else {
			body = strings.NewReader("")
		}
		req := httptest.NewRequest(tc.method, tc.path, body)
		rec := httptest.NewRecorder()
		p.ServeHTTP(rec, req)
		if rec.Code != tc.status {
			t.Fatalf("%s %s status = %d body = %s", tc.method, tc.path, rec.Code, rec.Body.String())
		}
		if !strings.Contains(rec.Body.String(), tc.want) {
			t.Fatalf("%s %s body = %s", tc.method, tc.path, rec.Body.String())
		}
	}
}

func TestProxyPassesThroughFieldErrorsAndInUseConflict(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method == http.MethodPut {
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"errors":[{"field":"settings.topic","message":"is required"}]}`))
			return
		}
		w.WriteHeader(http.StatusConflict)
		_, _ = w.Write([]byte(`{"error":"row is still referenced","references":[{"Topic":"ops","Severity":"critical","Level":0}]}`))
	}))
	defer upstream.Close()

	p, err := New(upstream.URL, "", nil)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPut, "/api/core/targets/1", strings.NewReader(`{}`))
	rec := httptest.NewRecorder()
	p.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), `"settings.topic"`) {
		t.Fatalf("field error status=%d body=%s", rec.Code, rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodDelete, "/api/core/targets/1", nil)
	rec = httptest.NewRecorder()
	p.ServeHTTP(rec, req)
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), `"Topic":"ops"`) {
		t.Fatalf("conflict status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestProxyRemovesOldAdapterRoutes(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t.Errorf("old route reached upstream: %s %s", r.Method, r.URL.Path)
		w.WriteHeader(http.StatusOK)
	}))
	defer upstream.Close()

	p, err := New(upstream.URL, "", nil)
	if err != nil {
		t.Fatal(err)
	}
	paths := []string{
		"/api/core/adapters",
		"/api/core/adapters/effluent/slog/restart",
		"/api/effluent/slog/targets",
		"/api/influent/http-ack/keys",
		"/api/core/targets/slog/pager/restart",
		"/api/core/targets/slog/pager/consolidation",
	}
	for _, path := range paths {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		p.ServeHTTP(rec, req)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("%s status = %d", path, rec.Code)
		}
	}
}

func TestProxyMutationTriggersRefresh(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		if !strings.Contains(string(raw), `"adapter"`) {
			t.Errorf("body = %s", raw)
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	}))
	defer upstream.Close()

	var calls atomic.Int32
	p, err := New(upstream.URL, "", func() { calls.Add(1) })
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/core/cases/1/ack", strings.NewReader(`{"adapter":"slog","target":"ops"}`))
	rec := httptest.NewRecorder()
	p.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if calls.Load() != 1 {
		t.Fatalf("refresh calls = %d", calls.Load())
	}
}
