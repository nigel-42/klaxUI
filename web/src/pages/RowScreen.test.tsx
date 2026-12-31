import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { RowScreen } from "./RowScreen";

const kinds = [
  {
    name: "ntfy",
    label: "ntfy",
    description: "",
    directions: ["effluent"],
    row_types: ["target"],
    settings_schema: [],
    row_schemas: {
      target: [{ name: "topic", type: "string", required: true, label: "Topic" }],
    },
    actions: [],
    status: { state: "running", last_error: "" },
  },
  {
    name: "slog",
    label: "Slog",
    description: "",
    directions: ["effluent"],
    row_types: ["target"],
    settings_schema: [],
    row_schemas: {
      target: [{ name: "output", type: "string", required: true, label: "Output" }],
    },
    actions: [],
    status: { state: "idle", last_error: "" },
  },
];

const rows = [
  {
    id: 2,
    kind: "ntfy",
    name: "phone",
    enabled: true,
    created_at: "",
    updated_at: "",
    settings_version: 1,
    settings: { topic: "alerts" },
    secrets: { access_token: { set: true } },
  },
];

const apiMock = vi.hoisted(() => ({
  kinds: vi.fn(),
  rows: vi.fn(),
  createRow: vi.fn(),
  putRow: vi.fn(),
  deleteRow: vi.fn(),
}));

vi.mock("../api/client", async () => {
  const actual = await vi.importActual<typeof import("../api/client")>("../api/client");
  return { ...actual, api: apiMock };
});

describe("RowScreen", () => {
  beforeEach(() => {
    apiMock.kinds.mockResolvedValue(kinds);
    apiMock.rows.mockResolvedValue(rows);
    apiMock.createRow.mockResolvedValue(rows[0]);
    apiMock.putRow.mockResolvedValue(rows[0]);
    apiMock.deleteRow.mockResolvedValue(undefined);
  });

  it("lists rows with a kind column and filters by kind", async () => {
    render(<RowScreen table="targets" title="Targets" />);
    expect(await screen.findByText("phone")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "ntfy" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "More actions for phone" })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Kind"), "slog");
    await waitFor(() => expect(apiMock.rows).toHaveBeenCalledWith("targets", "slog"));
  });

  it("adds a row after picking a kind and edits an existing row", async () => {
    render(<RowScreen table="targets" title="Targets" />);
    await screen.findByText("phone");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await userEvent.click(screen.getByRole("button", { name: "ntfy" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Name *" }), "desk");
    await userEvent.type(screen.getByRole("textbox", { name: /Topic/ }), "desk-topic");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(apiMock.createRow).toHaveBeenCalled());

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const name = screen.getByRole("textbox", { name: "Name *" });
    await userEvent.clear(name);
    await userEvent.type(name, "pager");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(apiMock.putRow).toHaveBeenCalled());
  });

  it("shows topic, severity, and level when delete returns 409", async () => {
    apiMock.deleteRow.mockRejectedValue(
      new ApiError(409, "row is still referenced", [], [{ Topic: "ops.db.primary", Severity: "critical", Level: 0 }]),
    );
    render(<RowScreen table="targets" title="Targets" />);
    await screen.findByText("phone");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText(/ops\.db\.primary \/ critical \/ level 0/)).toBeInTheDocument();
  });
});
