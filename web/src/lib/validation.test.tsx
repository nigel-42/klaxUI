import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { FieldSchema } from "../api/kinds";
import { SchemaForm } from "../components/SchemaForm";
import { useUnsavedGuard } from "../hooks/useUnsavedGuard";
import { initialSecrets, initialValues, placeServerErrors, validateDraft, type FormDraft } from "./schemaForm";

const schema: FieldSchema[] = [
  { name: "topic", type: "string", required: true, pattern: "^[a-z]+$", label: "Topic" },
  { name: "server_url", type: "string", format: "url", label: "Server URL" },
  { name: "limit", type: "int", min: 1, max: 10, label: "Limit" },
];

function draft(values: Record<string, unknown>): FormDraft {
  return {
    name: "phone",
    enabled: true,
    kind: "ntfy",
    values: { ...initialValues(schema), ...values },
    secrets: initialSecrets(schema, "create"),
  };
}

function GuardProbe({ dirty }: { dirty: boolean }) {
  useUnsavedGuard(dirty);
  return <a href="/targets">Targets</a>;
}

describe("validation and errors", () => {
  it("checks required, format, min/max, and pattern", () => {
    expect(validateDraft(schema, draft({ topic: "" }), true).topic).toBe("is required");
    expect(validateDraft(schema, draft({ topic: "ABC" }), true).topic).toBe("has an invalid format");
    expect(validateDraft(schema, draft({ topic: "ok", server_url: "not-a-url" }), true).server_url).toBe("must be a URL");
    expect(validateDraft(schema, draft({ topic: "ok", limit: 0 }), true).limit).toBe("must be >= 1");
    expect(validateDraft(schema, draft({ topic: "ok", limit: 11 }), true).limit).toBe("must be <= 10");
    expect(validateDraft(schema, { ...draft({ topic: "ok" }), name: "" }, true).name).toBe("is required");
  });

  it("places settings.topic inline and unplaceable errors in the banner", () => {
    const placed = placeServerErrors(
      [
        { field: "settings.topic", message: "is required" },
        { field: "settings.mystery", message: "nope" },
      ],
      schema,
      true,
    );
    expect(placed.inline.topic).toBe("is required");
    expect(placed.banner).toEqual(["settings.mystery: nope"]);
    render(
      <SchemaForm
        schema={schema}
        draft={draft({ topic: "ok" })}
        mode="edit"
        errors={placed.inline}
        banner={placed.banner}
        onChange={() => undefined}
      />,
    );
    expect(screen.getByText("is required")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("settings.mystery: nope");
  });

  it("guards navigation while the form is dirty", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<GuardProbe dirty />);
    screen.getByText("Targets").click();
    expect(confirm).toHaveBeenCalled();
  });
});
