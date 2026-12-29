package healthcheck

import (
	"bytes"
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestURLLoopbackForWildcardHosts(t *testing.T) {
	cases := []struct {
		listen string
		want   string
	}{
		{"", "http://127.0.0.1:8083/healthz"},
		{":8083", "http://127.0.0.1:8083/healthz"},
		{"0.0.0.0:9090", "http://127.0.0.1:9090/healthz"},
		{"[::]:8083", "http://[::1]:8083/healthz"},
		{"127.0.0.1:8083", "http://127.0.0.1:8083/healthz"},
		{"[::1]:8083", "http://[::1]:8083/healthz"},
		{"localhost:8083", "http://localhost:8083/healthz"},
	}
	for _, tc := range cases {
		got, err := URL(tc.listen)
		if err != nil {
			t.Fatalf("URL(%q): %v", tc.listen, err)
		}
		if got != tc.want {
			t.Fatalf("URL(%q) = %q, want %q", tc.listen, got, tc.want)
		}
	}
}

func TestURLRejectsInvalidListen(t *testing.T) {
	if _, err := URL("8083"); err == nil {
		t.Fatal("expected error for listen without port separator")
	}
	if _, err := URL("127.0.0.1:"); err == nil {
		t.Fatal("expected error for empty port")
	}
}

func TestCheckOK(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/healthz" {
			t.Errorf("path = %s", r.URL.Path)
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	}))
	defer srv.Close()

	listen := strings.TrimPrefix(srv.URL, "http://")
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := Check(ctx, listen); err != nil {
		t.Fatal(err)
	}
}

func TestCheckNonOK(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "nope", http.StatusServiceUnavailable)
	}))
	defer srv.Close()

	listen := strings.TrimPrefix(srv.URL, "http://")
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := Check(ctx, listen); err == nil {
		t.Fatal("expected error for non-200")
	}
}

func TestCheckDialFailure(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	listen := ln.Addr().String()
	_ = ln.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if err := Check(ctx, listen); err == nil {
		t.Fatal("expected error when nothing is listening")
	}
}

func TestMainSuccessAndFailure(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()
	listen := strings.TrimPrefix(srv.URL, "http://")

	var stderr bytes.Buffer
	code := Main(nil, func(key string) string {
		if key == "KLAXUI_LISTEN" {
			return listen
		}
		return ""
	}, &stderr)
	if code != 0 {
		t.Fatalf("success exit = %d, stderr = %s", code, stderr.String())
	}

	stderr.Reset()
	code = Main(nil, func(key string) string {
		if key == "KLAXUI_LISTEN" {
			return "127.0.0.1:1"
		}
		return ""
	}, &stderr)
	if code == 0 {
		t.Fatal("expected non-zero exit when healthz is down")
	}
	if !strings.Contains(stderr.String(), "healthcheck:") {
		t.Fatalf("stderr = %q", stderr.String())
	}

	stderr.Reset()
	code = Main([]string{"extra"}, func(string) string { return listen }, &stderr)
	if code == 0 {
		t.Fatal("expected non-zero exit for extra args")
	}
}
