export type FieldType = "string" | "int" | "bool" | "duration" | "enum" | "list" | string;

export interface EnumOption {
  value: string;
  label: string;
}

export interface FieldSchema {
  name: string;
  type: FieldType;
  required?: boolean;
  default?: unknown;
  secret?: boolean;
  format?: string;
  pattern?: string;
  min?: number;
  max?: number;
  min_length?: number;
  max_length?: number;
  min_items?: number;
  max_items?: number;
  enum?: EnumOption[];
  unit?: string;
  label: string;
  help?: string;
  placeholder?: string;
  group?: string;
  advanced?: boolean;
}

export interface KindAction {
  name: string;
  label: string;
  help?: string;
  scope: "item" | "kind" | string;
  inputs?: FieldSchema[];
}

export interface KindStatus {
  state: "idle" | "starting" | "running" | "failed" | string;
  last_error: string;
}

export interface KindInfo {
  name: string;
  label: string;
  description: string;
  directions: string[];
  row_types: string[];
  settings_schema: FieldSchema[];
  row_schemas: Record<string, FieldSchema[]>;
  actions: KindAction[];
  status: KindStatus;
}

export interface SecretState {
  set: boolean;
}

export interface KindRow {
  id: number;
  kind: string;
  name: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
  settings_version: number;
  settings: Record<string, unknown>;
  secrets: Record<string, SecretState>;
}

export interface KindSettings {
  kind: string;
  settings_version: number;
  settings: Record<string, unknown>;
  secrets: Record<string, SecretState>;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}

export interface RowReference {
  Topic: string;
  Severity: string;
  Level: number;
}

export type RowTable = "targets" | "sources" | "ack-sources";

export const KNOWN_FIELD_TYPES = new Set(["string", "int", "bool", "duration", "enum", "list"]);
