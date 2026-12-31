import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KindsPage } from "./KindsPage";

const kinds = [
  {
    name: "http-ack",
    label: "HTTP ack",
    description: "Accept notices",
    directions: ["influent"],
    row_types: ["source"],
    settings_schema: [{ name: "listen", type: "string", format: "hostport", label: "Listen address" }],
    row_schemas: {},
    actions: [{ name: "restart", label: "Restart", scope: "kind" }],
    status: { state: "failed", last_error: "bind failed" },
  },
  {
    name: "ntfy",
    label: "ntfy",
    description: "Publish",
    directions: ["effluent"],
    row_types: ["target"],
    settings_schema: [{ name: "backoff", type: "duration", default: 1, label: "Backoff" }],
    row_schemas: {},
    actions: [{ name: "restart", label: "Restart", scope: "kind" }],
    status: { state: "running", last_error: "" },
  },
  {
    name: "discord",
    label: "Discord",
    description: "Post deliveries to a Discord webhook",
    directions: ["effluent"],
    row_types: ["target"],
    settings_schema: [],
    row_schemas: {},
    actions: [{ name: "restart", label: "Restart", scope: "kind" }],
    status: { state: "idle", last_error: "" },
  },
];

const apiMock = vi.hoisted(() => ({
  kinds: vi.fn(),
  kindSettings: vi.fn(),
  putKindSettings: vi.fn(),
  kindAction: vi.fn(),
}));

vi.mock("../api/client", async () => {
  const actual = await vi.importActual<typeof import("../api/client")>("../api/client");
  return { ...actual, api: apiMock };
});

describe("KindsPage", () => {
  beforeEach(() => {
    apiMock.kinds.mockResolvedValue(kinds);
    apiMock.kindSettings.mockResolvedValue({
      kind: "http-ack",
      settings_version: 1,
      settings: { listen: ":8081" },
      secrets: {},
    });
    apiMock.putKindSettings.mockResolvedValue({
      kind: "http-ack",
      settings_version: 1,
      settings: { listen: ":8081" },
      secrets: {},
    });
    apiMock.kindAction.mockResolvedValue({ ok: true, message: "restarted" });
  });

  it("shows status and last error, saves settings, and restarts", async () => {
    render(<KindsPage />);
    expect(await screen.findByText("failed")).toBeInTheDocument();
    expect(screen.getByText("bind failed")).toBeInTheDocument();
    expect(screen.getByText("running")).toBeInTheDocument();
    const statuses = ["http-ack", "ntfy", "discord"].map((name) => document.querySelector(`[data-kind-status="${name}"]`));
    expect(statuses.every((node) => node?.className.includes("w-[6.5rem]"))).toBe(true);
    expect(screen.getByText("bind failed").closest("button")).toBeTruthy();
    expect(await screen.findByDisplayValue(":8081")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(apiMock.putKindSettings).toHaveBeenCalled());
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.click(screen.getAllByRole("button", { name: "Restart" })[0]);
    await waitFor(() => expect(apiMock.kindAction).toHaveBeenCalledWith("http-ack", "restart"));
  });
});
