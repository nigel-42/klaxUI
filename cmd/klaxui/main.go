package main

import (
	"context"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/nigel-42/klaxUI/internal/config"
	"github.com/nigel-42/klaxUI/internal/healthcheck"
	"github.com/nigel-42/klaxUI/internal/hub"
	"github.com/nigel-42/klaxUI/internal/proxy"
	"github.com/nigel-42/klaxUI/internal/server"
	"github.com/nigel-42/klaxUI/internal/version"
	"github.com/nigel-42/klaxUI/web"
)

func main() {
	if len(os.Args) > 1 && os.Args[1] == "healthcheck" {
		os.Exit(healthcheck.Main(os.Args[2:], os.Getenv, os.Stderr))
	}
	if len(os.Args) > 1 && os.Args[1] == "version" {
		info := version.Current()
		_, _ = fmt.Fprintf(os.Stdout, "%s %s %s\n", info.Version, info.Commit, info.BuildTime)
		return
	}

	logger := slog.New(slog.NewTextHandler(os.Stderr, nil))
	info := version.Current()
	logger.Info("klaxUI starting", "version", info.Version, "commit", info.Commit, "build_time", info.BuildTime)
	cfg, err := config.Load(os.Args[1:], os.Getenv)
	if err != nil {
		logger.Error("config", "err", err)
		os.Exit(1)
	}

	live := hub.New(cfg.KlaxoffAPIURL, cfg.KlaxoffAPIToken, cfg.PollInterval, logger)
	apiProxy, err := proxy.New(cfg.KlaxoffAPIURL, cfg.KlaxoffAPIToken, live.Refresh)
	if err != nil {
		logger.Error("proxy", "err", err)
		os.Exit(1)
	}

	static, err := fs.Sub(web.Dist, "dist")
	if err != nil {
		logger.Error("embed", "err", err)
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go live.Run(ctx)

	httpServer := &http.Server{
		Addr:              cfg.Listen,
		Handler:           server.New(server.Options{Proxy: apiProxy, Hub: live, Static: static, Logger: logger}),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		logger.Info("klaxUI listening", "addr", cfg.Listen, "klaxoff", cfg.KlaxoffAPIURL)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Error("listen", "err", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = httpServer.Shutdown(shutdownCtx)
}
