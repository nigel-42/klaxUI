import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FieldLabel, FieldTooltip } from "./FieldLabel";

describe("FieldTooltip", () => {
  it("owns a text-sized help icon for every caller", () => {
    render(
      <>
        <FieldLabel field="topic" />
        <FieldTooltip label="Backoff" text="Initial retry delay" />
      </>,
    );
    const icons = screen.getAllByRole("button", { name: /Help for/ });
    expect(icons).toHaveLength(2);
    for (const icon of icons) {
      expect(icon.className).toContain("h-4");
      expect(icon.className).toContain("w-4");
      expect(icon.className).not.toContain("min-h-11");
    }
  });
});
