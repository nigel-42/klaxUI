import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { FieldSchema } from "../api/kinds";
import { initialSecrets, initialValues, serializeSecrets, type FormDraft } from "../lib/schemaForm";
import { SchemaForm } from "./SchemaForm";

const schema: FieldSchema[] = [
  { name: "topic", type: "string", required: true, label: "Topic" },
  { name: "access_token", type: "string", secret: true, label: "Access token" },
];

function createDraft(): FormDraft {
  return {
    name: "phone",
    enabled: true,
    kind: "ntfy",
    values: initialValues(schema, { topic: "alerts" }),
    secrets: initialSecrets(schema, "create"),
  };
}

function editDraft(): FormDraft {
  return {
    name: "phone",
    enabled: true,
    kind: "ntfy",
    values: initialValues(schema, { topic: "alerts" }),
    secrets: initialSecrets(schema, "edit", { access_token: { set: true } }),
  };
}

describe("secrets UX", () => {
  it("uses a password input with show/hide on a new row and never prefills", async () => {
    const onChange = vi.fn();
    render(<SchemaForm schema={schema} draft={createDraft()} mode="create" onChange={onChange} />);
    const input = screen.getByLabelText("Access token");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(onChange).toHaveBeenCalled();
  });

  it("shows Set or Not set on an existing row and keeps replace empty", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <SchemaForm
        schema={schema}
        draft={editDraft()}
        mode="edit"
        secretStates={{ access_token: { set: true } }}
        onChange={onChange}
      />,
    );
    expect(screen.getByText("Set")).toBeInTheDocument();
    expect(screen.queryByLabelText("Access token")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Replace" }));
    const next = onChange.mock.calls.at(-1)?.[0] as FormDraft;
    expect(next.secrets.access_token).toMatchObject({ mode: "replace", value: "" });

    rerender(
      <SchemaForm
        schema={schema}
        draft={{ ...editDraft(), secrets: { access_token: { mode: "idle", value: "", visible: false } } }}
        mode="edit"
        secretStates={{ access_token: { set: false } }}
        onChange={onChange}
      />,
    );
    expect(screen.getByText("Not set")).toBeInTheDocument();
  });

  it("serializes replace, clear, and untouched secrets", () => {
    expect(serializeSecrets(schema, { access_token: { mode: "idle", value: "", visible: false } })).toEqual({});
    expect(serializeSecrets(schema, { access_token: { mode: "replace", value: "", visible: false } })).toEqual({});
    expect(serializeSecrets(schema, { access_token: { mode: "replace", value: "new-token", visible: false } })).toEqual({
      access_token: "new-token",
    });
    expect(serializeSecrets(schema, { access_token: { mode: "clear", value: "", visible: false } })).toEqual({
      access_token: "",
    });
  });

  it("confirms before marking a secret cleared", async () => {
    const onChange = vi.fn();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(
      <SchemaForm
        schema={schema}
        draft={editDraft()}
        mode="edit"
        secretStates={{ access_token: { set: true } }}
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(window.confirm).toHaveBeenCalled();
    const next = onChange.mock.calls.at(-1)?.[0] as FormDraft;
    expect(next.secrets.access_token.mode).toBe("clear");
  });
});
