package healthcheck

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/nigel-42/klaxUI/internal/config"
)

const probeTimeout = 2 * time.Second

// URL returns the /healthz URL for a KLAXUI_LISTEN address.
// Wildcard and empty hosts are rewritten to loopback so the probe
// stays inside the container.
func URL(listen string) (string, error) {
	listen = strings.TrimSpace(listen)
	if listen == "" {
		listen = config.DefaultListen
	}
	host, port, err := net.SplitHostPort(listen)
	if err != nil {
		return "", fmt.Errorf("listen address %q: %w", listen, err)
	}
	if port == "" {
		return "", fmt.Errorf("listen address %q: missing port", listen)
	}
	switch host {
	case "", "0.0.0.0":
		host = "127.0.0.1"
	case "::", "[::]":
		host = "::1"
	}
	return "http://" + net.JoinHostPort(host, port) + "/healthz", nil
}

// Check GETs /healthz on listen and returns an error unless the status is 200.
func Check(ctx context.Context, listen string) error {
	target, err := URL(listen)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return err
	}
	client := &http.Client{Timeout: probeTimeout}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("healthz %s: status %d", target, resp.StatusCode)
	}
	return nil
}

// Main runs the healthcheck subcommand and returns a process exit code.
func Main(args []string, getenv func(string) string, stderr io.Writer) int {
	if getenv == nil {
		getenv = os.Getenv
	}
	if stderr == nil {
		stderr = os.Stderr
	}
	if len(args) > 0 {
		fmt.Fprintln(stderr, "usage: klaxui healthcheck")
		return 1
	}
	ctx, cancel := context.WithTimeout(context.Background(), probeTimeout)
	defer cancel()
	if err := Check(ctx, getenv("KLAXUI_LISTEN")); err != nil {
		fmt.Fprintf(stderr, "healthcheck: %v\n", err)
		return 1
	}
	return 0
}
