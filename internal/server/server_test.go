package server

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func TestVersionEndpointWithoutHub(t *testing.T) {
	h := New(Options{})
	req := httptest.NewRequest(http.MethodGet, "/version", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `"unavailable"`) {
		t.Fatalf("body = %s", rec.Body.String())
	}
}

func TestHealthz(t *testing.T) {
	h := New(Options{})
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `"status":"ok"`) {
		t.Fatalf("body = %s", rec.Body.String())
	}
}

func TestSPAFallbackServesIndexForClientRoutes(t *testing.T) {
	static := fstest.MapFS{
		"index.html":    {Data: []byte("<html>app</html>")},
		"assets/app.js": {Data: []byte("console.log(1)")},
	}
	h := New(Options{Static: static})

	req := httptest.NewRequest(http.MethodGet, "/cases/12", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	body, _ := io.ReadAll(rec.Body)
	if string(body) != "<html>app</html>" {
		t.Fatalf("body = %s", body)
	}

	req = httptest.NewRequest(http.MethodGet, "/assets/app.js", nil)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("asset status = %d", rec.Code)
	}
	if rec.Body.String() != "console.log(1)" {
		t.Fatalf("asset = %s", rec.Body.String())
	}

	req = httptest.NewRequest(http.MethodGet, "/schedules?topic=ops.db.primary&severity=critical", nil)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("schedules deep link status = %d", rec.Code)
	}
	body, _ = io.ReadAll(rec.Body)
	if string(body) != "<html>app</html>" {
		t.Fatalf("schedules deep link body = %s", body)
	}

	req = httptest.NewRequest(http.MethodGet, "/schedules?topic=ops%2Edb%2Eprimary&severity=warning", nil)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("encoded schedules deep link status = %d", rec.Code)
	}
	body, _ = io.ReadAll(rec.Body)
	if string(body) != "<html>app</html>" {
		t.Fatalf("encoded schedules deep link body = %s", body)
	}
}

func TestSPADevFallbackWhenDistEmpty(t *testing.T) {
	h := New(Options{Static: fstest.MapFS{}})
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "frontend is not built") {
		t.Fatalf("body = %s", rec.Body.String())
	}
}
