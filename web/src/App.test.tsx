import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "./App";

vi.mock("./hooks/useLiveState", () => ({
  useLiveState: () => ({
    status: "live",
    snapshot: {
      type: "snapshot",
      fetched_at: "",
      health: { status: "ok", log_pruner: { running: true, dead: false, failures: 0, last_run: "", last_error: "" } },
      cases: [],
      kinds: [],
      scheduled: [],
      held: [],
      outbox: [],
    },
  }),
}));

vi.mock("./api/client", () => ({
  api: {
    targets: async () => [],
    sources: async () => [],
    ackSources: async () => [],
    kinds: async () => [],
    rows: async () => [],
    topics: async () => [],
    settings: async () => ({
      timezone: "UTC",
      message_log_max_days: 30,
      message_log_max_size: 1,
      message_log_prune_interval_seconds: 3600,
      action_token_max_per_target: 10,
      action_token_ttl: null,
    }),
    config: async () => ({
      database_path: "/data/klaxoff.db",
      log_level: "error",
      supervision_health_poll_interval: "1s",
      supervision_health_failure_threshold: 3,
      supervision_restart_backoff_initial: "200ms",
      supervision_restart_backoff_max: "5s",
      supervision_dead_after_failures: 10,
      send_concurrency_cap: 10,
      api_listen: "127.0.0.1:8082",
      api_token_configured: false,
    }),
    scheduled: async () => [],
    held: async () => [],
    outbox: async () => [],
    inputLogs: async () => [],
    outputLogs: async () => [],
  },
  ApiError: class ApiError extends Error {},
}));

describe("routes", () => {
  it("keeps Cases, Config, Queues, and Logs reachable and sends /adapters to Kinds", async () => {
    const cases = render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Server ok")).toBeInTheDocument();
    cases.unmount();

    const config = render(
      <MemoryRouter initialEntries={["/config"]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Server Config & Logs")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "queues" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "logs" })).toBeInTheDocument();
    config.unmount();

    render(
      <MemoryRouter initialEntries={["/adapters"]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "Kinds" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Adapters" })).not.toBeInTheDocument();
  });
});
