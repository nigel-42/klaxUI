package config

import (
	"flag"
	"fmt"
	"os"
	"strings"
	"time"
)

const (
	DefaultListen       = ":8083"
	DefaultKlaxoffURL   = "http://127.0.0.1:8082"
	DefaultPollInterval = 2 * time.Second
)

// Config is the runtime configuration for the klaxUI BFF.
type Config struct {
	Listen          string
	KlaxoffAPIURL   string
	KlaxoffAPIToken string
	PollInterval    time.Duration
}

// Load reads defaults, then environment variables, then flags.
func Load(args []string, getenv func(string) string) (Config, error) {
	if getenv == nil {
		getenv = os.Getenv
	}
	cfg := Config{
		Listen:          firstNonEmpty(getenv("KLAXUI_LISTEN"), DefaultListen),
		KlaxoffAPIURL:   firstNonEmpty(getenv("KLAXOFF_API_URL"), DefaultKlaxoffURL),
		KlaxoffAPIToken: getenv("KLAXOFF_API_TOKEN"),
		PollInterval:    DefaultPollInterval,
	}
	if raw := strings.TrimSpace(getenv("KLAXUI_POLL_INTERVAL")); raw != "" {
		d, err := time.ParseDuration(raw)
		if err != nil {
			return Config{}, fmt.Errorf("KLAXUI_POLL_INTERVAL: %w", err)
		}
		cfg.PollInterval = d
	}

	fs := flag.NewFlagSet("klaxui", flag.ContinueOnError)
	listen := fs.String("listen", cfg.Listen, "BFF listen address")
	apiURL := fs.String("klaxoff-api-url", cfg.KlaxoffAPIURL, "Klaxoff Admin API base URL")
	token := fs.String("klaxoff-api-token", cfg.KlaxoffAPIToken, "optional Klaxoff API bearer token")
	poll := fs.String("poll-interval", cfg.PollInterval.String(), "live hub poll interval")
	if err := fs.Parse(args); err != nil {
		return Config{}, err
	}
	cfg.Listen = strings.TrimSpace(*listen)
	cfg.KlaxoffAPIURL = strings.TrimRight(strings.TrimSpace(*apiURL), "/")
	cfg.KlaxoffAPIToken = *token
	d, err := time.ParseDuration(strings.TrimSpace(*poll))
	if err != nil {
		return Config{}, fmt.Errorf("poll-interval: %w", err)
	}
	cfg.PollInterval = d
	if cfg.Listen == "" {
		return Config{}, fmt.Errorf("listen address is required")
	}
	if cfg.KlaxoffAPIURL == "" {
		return Config{}, fmt.Errorf("klaxoff API URL is required")
	}
	if cfg.PollInterval <= 0 {
		return Config{}, fmt.Errorf("poll interval must be positive")
	}
	return cfg, nil
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}
