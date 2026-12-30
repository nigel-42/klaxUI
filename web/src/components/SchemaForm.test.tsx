import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { FieldSchema } from "../api/kinds";
import { initialSecrets, initialValues, type FormDraft } from "../lib/schemaForm";
import { SchemaForm } from "./SchemaForm";

const schema: FieldSchema[] = [
  { name: "server_url", type: "string", format: "url", default: "https://ntfy.sh", label: "Server URL", help: "ntfy root" },
  { name: "listen", type: "string", format: "hostport", label: "Listen address" },
  { name: "email", type: "string", format: "email", label: "Email" },
  { name: "topic", type: "string", required: true, label: "Topic" },
  { name: "limit", type: "int", unit: "bytes", default: 32768, label: "File size limit", advanced: true },
  { name: "enabled_flag", type: "bool", label: "Flag" },
  { name: "backoff", type: "duration", default: 1, label: "Backoff" },
  {
    name: "format",
    type: "enum",
    label: "Format",
    enum: [
      { value: "text", label: "Text" },
      { value: "json", label: "JSON" },
    ],
  },
  { name: "tags", type: "list", min_items: 1, max_items: 2, label: "Tags", group: "Delivery" },
  { name: "click_url", type: "string", format: "url", label: "Click URL", advanced: true },
];

function draft(values: Record<string, unknown> = {}): FormDraft {
  return {
    name: "phone",
    enabled: true,
    kind: "ntfy",
    values: { ...initialValues(schema), backoff: 120, ...values },
    secrets: initialSecrets(schema, "create"),
  };
}

describe("SchemaForm", () => {
  it("renders every widget, groups, and create fields", () => {
    render(<SchemaForm schema={schema} draft={draft()} mode="create" onChange={() => undefined} />);
    expect(screen.getByRole("textbox", { name: "Name *" })).toHaveValue("phone");
    expect(screen.getByLabelText("Enabled")).toBeChecked();
    expect(screen.queryByLabelText("Kind")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Server URL" })).toHaveAttribute("type", "url");
    expect(screen.getByRole("textbox", { name: "Listen address" })).toHaveAttribute("placeholder", "host:port, for example :8080");
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveAttribute("type", "email");
    expect(screen.getByRole("textbox", { name: /Topic/ })).toHaveAttribute("type", "text");
    expect(screen.getByText("bytes")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Flag" })).toHaveTextContent("Off");
    expect(screen.getByLabelText("Duration unit")).toHaveValue("min");
    expect(screen.getByRole("spinbutton", { name: "Backoff" })).toHaveValue(2);
    expect(screen.getByRole("option", { name: "JSON" })).toBeInTheDocument();
    expect(screen.getByText("Delivery")).toBeInTheDocument();
    expect(screen.getByText("Advanced", { selector: "summary" }).closest("details")).not.toHaveAttribute("open");
    expect(screen.getByPlaceholderText("Default: https://ntfy.sh")).toBeInTheDocument();
    expect(screen.getByLabelText("Help for Server URL")).toBeInTheDocument();
    expect(screen.getAllByText("*").length).toBeGreaterThan(0);
  });

  it("keeps kind read-only on edit and allows rename", async () => {
    const onChange = vi.fn();
    render(<SchemaForm schema={schema} draft={draft()} mode="edit" onChange={onChange} />);
    expect(screen.getByRole("textbox", { name: "Kind" })).toHaveAttribute("readOnly");
    await userEvent.clear(screen.getByRole("textbox", { name: "Name *" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Name *" }), "desk");
    expect(onChange).toHaveBeenCalled();
  });

  it("opens advanced for a non-default value and honors list min/max", async () => {
    const onChange = vi.fn();
    render(
      <SchemaForm
        schema={schema}
        draft={draft({ limit: 100, tags: ["a"] })}
        mode="create"
        onChange={onChange}
      />,
    );
    expect(screen.getByText("Advanced", { selector: "summary" }).closest("details")).toHaveAttribute("open");
    expect(screen.getByRole("button", { name: "Add" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(onChange).toHaveBeenCalled();
  });

  it("makes the form read-only for an unknown field type", () => {
    render(
      <SchemaForm
        schema={[...schema, { name: "blob", type: "object", label: "Blob" }]}
        draft={draft()}
        mode="create"
        onChange={() => undefined}
      />,
    );
    expect(screen.getByText(/Update klaxUI/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Name *" })).toBeDisabled();
  });
});
