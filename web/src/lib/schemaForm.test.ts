import { describe, expect, it } from "vitest";
import type { FieldSchema } from "../api/kinds";
import {
  advancedShouldOpen,
  largestEvenUnit,
  serializeSettings,
  unknownFieldTypes,
} from "./schemaForm";

const schema: FieldSchema[] = [
  { name: "topic", type: "string", required: true, label: "Topic" },
  { name: "actor", type: "string", label: "Actor", default: "ops" },
  { name: "click_url", type: "string", label: "Click URL", advanced: true },
  { name: "limit", type: "int", label: "Limit", default: 10, advanced: true },
];

describe("schema form helpers", () => {
  it("shows durations in the largest even unit", () => {
    expect(largestEvenUnit(3600)).toEqual({ amount: 1, unit: "h" });
    expect(largestEvenUnit(120)).toEqual({ amount: 2, unit: "min" });
    expect(largestEvenUnit(90)).toEqual({ amount: 90, unit: "s" });
  });

  it("omits empty optional fields and keeps required ones", () => {
    expect(serializeSettings(schema, { topic: "alerts", actor: "", click_url: "" })).toEqual({ topic: "alerts" });
  });

  it("opens advanced when a value is non-default or has an error", () => {
    expect(advancedShouldOpen(schema, { limit: 10 }, {})).toBe(false);
    expect(advancedShouldOpen(schema, { limit: 20 }, {})).toBe(true);
    expect(advancedShouldOpen(schema, { limit: 10 }, { click_url: "must be a URL" })).toBe(true);
  });

  it("detects unknown field types", () => {
    expect(unknownFieldTypes([{ name: "blob", type: "object", label: "Blob" }])).toEqual(["blob"]);
  });
});
