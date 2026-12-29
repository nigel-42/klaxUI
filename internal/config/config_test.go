package config

import (
	"testing"
	"time"
)

func TestLoadDefaults(t *testing.T) {
	cfg, err := Load(nil, func(string) string { return "" })
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Listen != DefaultListen {
		t.Fatalf("listen = %q", cfg.Listen)
	}
	if cfg.KlaxoffAPIURL != DefaultKlaxoffURL {
		t.Fatalf("url = %q", cfg.KlaxoffAPIURL)
	}
	if cfg.KlaxoffAPIToken != "" {
		t.Fatalf("token = %q", cfg.KlaxoffAPIToken)
	}
	if cfg.PollInterval != DefaultPollInterval {
		t.Fatalf("poll = %s", cfg.PollInterval)
	}
}

func TestLoadEnvThenFlags(t *testing.T) {
	env := map[string]string{
		"KLAXUI_LISTEN":         ":9090",
		"KLAXOFF_API_URL":       "http://klaxoff:8082/",
		"KLAXOFF_API_TOKEN":     "env-token",
		"KLAXUI_POLL_INTERVAL":  "5s",
	}
	cfg, err := Load([]string{
		"--listen", ":8083",
		"--klaxoff-api-token", "flag-token",
		"--poll-interval", "1500ms",
	}, func(key string) string { return env[key] })
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Listen != ":8083" {
		t.Fatalf("listen = %q", cfg.Listen)
	}
	if cfg.KlaxoffAPIURL != "http://klaxoff:8082" {
		t.Fatalf("url = %q", cfg.KlaxoffAPIURL)
	}
	if cfg.KlaxoffAPIToken != "flag-token" {
		t.Fatalf("token = %q", cfg.KlaxoffAPIToken)
	}
	if cfg.PollInterval != 1500*time.Millisecond {
		t.Fatalf("poll = %s", cfg.PollInterval)
	}
}

func TestLoadRejectsBadPollInterval(t *testing.T) {
	_, err := Load(nil, func(key string) string {
		if key == "KLAXUI_POLL_INTERVAL" {
			return "nope"
		}
		return ""
	})
	if err == nil {
		t.Fatal("expected error")
	}
}
