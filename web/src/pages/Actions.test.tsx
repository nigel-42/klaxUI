import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RowScreen } from "./RowScreen";

const kinds = [
  {
    name: "http-ack",
    label: "HTTP ack",
    description: "",
    directions: ["influent"],
    row_types: ["source"],
    settings_schema: [],
    row_schemas: { source: [{ name: "key", type: "string", secret: true, label: "API key" }] },
    actions: [
      { name: "restart", label: "Restart", scope: "kind" },
      { name: "rotate_key", label: "Rotate key", scope: "item" },
    ],
    status: { state: "running", last_error: "" },
  },
  {
    name: "ntfy",
    label: "ntfy",
    description: "",
    directions: ["effluent"],
    row_types: ["target"],
    settings_schema: [],
    row_schemas: { target: [{ name: "topic", type: "string", required: true, label: "Topic" }] },
    actions: [
      { name: "restart", label: "Restart", scope: "kind" },
      { name: "send_test", label: "Send test", scope: "item" },
    ],
    status: { state: "running", last_error: "" },
  },
];

const apiMock = vi.hoisted(() => ({
  kinds: vi.fn(),
  rows: vi.fn(),
  rowAction: vi.fn(),
  putRow: vi.fn(),
}));

vi.mock("../api/client", async () => {
  const actual = await vi.importActual<typeof import("../api/client")>("../api/client");
  return { ...actual, api: apiMock };
});

describe("action UX", () => {
  beforeEach(() => {
    apiMock.kinds.mockResolvedValue(kinds);
    apiMock.putRow.mockResolvedValue({});
    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  it("shows Send test as a button and other actions in the menu", async () => {
    apiMock.rows.mockResolvedValue([
      { id: 2, kind: "ntfy", name: "phone", enabled: true, created_at: "", updated_at: "", settings_version: 1, settings: { topic: "alerts" }, secrets: {} },
    ]);
    apiMock.rowAction.mockResolvedValue({ ok: true, message: "test sent" });
    render(<RowScreen table="targets" title="Targets" />);
    expect(await screen.findByRole("button", { name: "Send test" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rotate key" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "More actions for phone" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Send test" }));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(await screen.findByRole("status")).toHaveTextContent("test sent");
  });

  it("confirms rotate key, shows the key once, and keeps failures until dismissed", async () => {
    apiMock.rows.mockResolvedValue([
      { id: 3, kind: "http-ack", name: "example", enabled: true, created_at: "", updated_at: "", settings_version: 1, settings: {}, secrets: { key: { set: true } } },
    ]);
    apiMock.rowAction.mockResolvedValueOnce({ ok: true, message: "abc123key" });
    render(<RowScreen table="sources" title="Sources" />);
    await screen.findByText("example");
    await userEvent.click(screen.getByRole("button", { name: "More actions for example" }));
    expect(screen.getByRole("menu", { name: "More actions for example" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("menuitem", { name: "Rotate key" }));
    expect(window.confirm).toHaveBeenCalled();
    expect(await screen.findByText("abc123key")).toBeInTheDocument();
    expect(screen.getByText(/cannot be shown again/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();

    apiMock.rowAction.mockResolvedValueOnce({ ok: false, message: "rotate failed" });
    await userEvent.click(screen.getAllByRole("button", { name: "Close" })[1]);
    await userEvent.click(screen.getByRole("button", { name: "More actions for example" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Rotate key" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("rotate failed");
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("asks to save unsaved form changes before running an action", async () => {
    apiMock.rows.mockResolvedValue([
      { id: 2, kind: "ntfy", name: "phone", enabled: true, created_at: "", updated_at: "", settings_version: 1, settings: { topic: "alerts" }, secrets: {} },
    ]);
    apiMock.rowAction.mockResolvedValue({ ok: true, message: "test sent" });
    render(<RowScreen table="targets" title="Targets" />);
    await screen.findByText("phone");
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Name *" }), "2");
    await userEvent.click(screen.getByRole("button", { name: "Send test" }));
    expect(window.confirm).toHaveBeenCalledWith("Save unsaved changes before running this action?");
    await waitFor(() => expect(apiMock.putRow).toHaveBeenCalled());
    await waitFor(() => expect(apiMock.rowAction).toHaveBeenCalledWith("targets", 2, "send_test"));
  });
});
