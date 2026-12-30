import type { FieldSchema, SecretState } from "../api/kinds";
import { KNOWN_FIELD_TYPES } from "../api/kinds";

export type DurationUnit = "s" | "min" | "h";

export interface SecretDraft {
  mode: "new" | "idle" | "replace" | "clear";
  value: string;
  visible: boolean;
}

export interface FormDraft {
  name: string;
  enabled: boolean;
  kind: string;
  values: Record<string, unknown>;
  secrets: Record<string, SecretDraft>;
}

export function unknownFieldTypes(schema: FieldSchema[]): string[] {
  return schema.filter((field) => !KNOWN_FIELD_TYPES.has(field.type)).map((field) => field.name);
}

export function largestEvenUnit(seconds: number): { amount: number; unit: DurationUnit } {
  if (seconds !== 0 && seconds % 3600 === 0) return { amount: seconds / 3600, unit: "h" };
  if (seconds !== 0 && seconds % 60 === 0) return { amount: seconds / 60, unit: "min" };
  return { amount: seconds, unit: "s" };
}

export function toSeconds(amount: number, unit: DurationUnit): number {
  if (unit === "h") return amount * 3600;
  if (unit === "min") return amount * 60;
  return amount;
}

export function isDefaultValue(field: FieldSchema, value: unknown): boolean {
  if (value === undefined || value === null || value === "") {
    return true;
  }
  if (Array.isArray(field.default) && Array.isArray(value)) {
    return JSON.stringify(field.default) === JSON.stringify(value);
  }
  return value === field.default;
}

export function advancedShouldOpen(
  schema: FieldSchema[],
  values: Record<string, unknown>,
  errors: Record<string, string>,
): boolean {
  return schema.some((field) => {
    if (!field.advanced) return false;
    if (errors[field.name] || errors[`settings.${field.name}`]) return true;
    if (field.secret) return false;
    return !isDefaultValue(field, values[field.name]);
  });
}

export function emptyOptional(field: FieldSchema, value: unknown): boolean {
  if (field.required) return false;
  if (value === undefined || value === null || value === "") return true;
  if (Array.isArray(value) && value.length === 0 && (field.default === undefined || (Array.isArray(field.default) && field.default.length === 0))) {
    return true;
  }
  return false;
}

export function serializeSettings(schema: FieldSchema[], values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of schema) {
    if (field.secret) continue;
    const value = values[field.name];
    if (emptyOptional(field, value)) continue;
    out[field.name] = value;
  }
  return out;
}

export function initialValues(schema: FieldSchema[], stored?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of schema) {
    if (field.secret) continue;
    if (stored && stored[field.name] !== undefined) {
      out[field.name] = stored[field.name];
    } else if (field.type === "bool") {
      out[field.name] = field.default ?? false;
    } else if (field.type === "list") {
      out[field.name] = Array.isArray(stored?.[field.name]) ? stored?.[field.name] : [];
    } else {
      out[field.name] = stored?.[field.name] ?? "";
    }
  }
  return out;
}

export function initialSecrets(
  schema: FieldSchema[],
  mode: "create" | "edit",
  stored?: Record<string, SecretState>,
): Record<string, SecretDraft> {
  const out: Record<string, SecretDraft> = {};
  for (const field of schema) {
    if (!field.secret) continue;
    out[field.name] = {
      mode: mode === "create" ? "new" : "idle",
      value: "",
      visible: false,
    };
    void stored;
  }
  return out;
}

export function serializeSecrets(schema: FieldSchema[], secrets: Record<string, SecretDraft>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of schema) {
    if (!field.secret) continue;
    const draft = secrets[field.name];
    if (!draft) continue;
    if (draft.mode === "clear") {
      out[field.name] = "";
      continue;
    }
    if ((draft.mode === "new" || draft.mode === "replace") && draft.value !== "") {
      out[field.name] = draft.value;
    }
  }
  return out;
}

export function defaultPlaceholder(field: FieldSchema): string | undefined {
  if (field.placeholder) return field.placeholder;
  if (field.format === "hostport") return "host:port, for example :8080";
  if (field.default !== undefined && field.default !== "") return `Default: ${String(field.default)}`;
  return undefined;
}

export function validateDraft(schema: FieldSchema[], draft: FormDraft, rowForm: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  if (rowForm && draft.name.trim() === "") errors.name = "is required";
  for (const field of schema) {
    if (field.secret) {
      const secret = draft.secrets[field.name];
      if (field.required && secret?.mode === "new" && secret.value.trim() === "") {
        errors[field.name] = "is required";
      }
      continue;
    }
    const value = draft.values[field.name];
    const empty = value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
    if (field.required && empty) {
      errors[field.name] = "is required";
      continue;
    }
    if (empty) continue;
    if (field.type === "string" || field.type === "enum") {
      const text = String(value);
      if (field.min_length != null && text.length < field.min_length) {
        errors[field.name] = `must be at least ${field.min_length} characters`;
      }
      if (field.max_length != null && text.length > field.max_length) {
        errors[field.name] = `must be at most ${field.max_length} characters`;
      }
      if (field.pattern) {
        try {
          if (!new RegExp(field.pattern).test(text)) errors[field.name] = "has an invalid format";
        } catch {
          errors[field.name] = "has an invalid format";
        }
      }
      if (field.format === "url") {
        try {
          const parsed = new URL(text);
          if (!parsed.protocol || !parsed.host) errors[field.name] = "must be a URL";
        } catch {
          errors[field.name] = "must be a URL";
        }
      }
      if (field.format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
        errors[field.name] = "must be an email address";
      }
      if (field.format === "hostport") {
        const ok = text.startsWith(":") ? /^\d+$/.test(text.slice(1)) : /^.+:\d+$/.test(text);
        if (!ok) errors[field.name] = "must be a host:port listen address";
      }
      if (field.enum && !field.enum.some((option) => option.value === text)) {
        errors[field.name] = "is not an allowed value";
      }
    }
    if (field.type === "int" || field.type === "duration") {
      const number = Number(value);
      if (field.min != null && number < field.min) errors[field.name] = `must be >= ${field.min}`;
      if (field.max != null && number > field.max) errors[field.name] = `must be <= ${field.max}`;
    }
    if (field.type === "list" && Array.isArray(value)) {
      if (field.min_items != null && value.length < field.min_items) {
        errors[field.name] = `must have at least ${field.min_items} items`;
      }
      if (field.max_items != null && value.length > field.max_items) {
        errors[field.name] = `must have at most ${field.max_items} items`;
      }
    }
  }
  return errors;
}

export function placeServerErrors(
  errors: { field: string; message: string }[],
  schema: FieldSchema[],
  rowForm: boolean,
): { inline: Record<string, string>; banner: string[] } {
  const known = new Set(schema.map((field) => field.name));
  if (rowForm) {
    known.add("name");
    known.add("kind");
    known.add("enabled");
  }
  const inline: Record<string, string> = {};
  const banner: string[] = [];
  for (const error of errors) {
    const field = error.field.startsWith("settings.") ? error.field.slice("settings.".length) : error.field;
    if (known.has(field) || known.has(error.field)) {
      inline[field] = error.message;
      inline[error.field] = error.message;
    } else {
      banner.push(error.field ? `${error.field}: ${error.message}` : error.message);
    }
  }
  return { inline, banner };
}

export function groupFields(schema: FieldSchema[]): { group: string; fields: FieldSchema[]; advanced: boolean }[] {
  const groups: { group: string; fields: FieldSchema[]; advanced: boolean }[] = [];
  for (const field of schema) {
    const advanced = Boolean(field.advanced);
    const group = field.group || (advanced ? "Advanced" : "");
    const last = groups[groups.length - 1];
    if (last && last.group === group && last.advanced === advanced) {
      last.fields.push(field);
    } else {
      groups.push({ group, fields: [field], advanced });
    }
  }
  return groups;
}
