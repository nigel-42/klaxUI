import { useMemo, useState } from "react";
import type { FieldSchema } from "../api/kinds";
import {
  advancedShouldOpen,
  defaultPlaceholder,
  groupFields,
  largestEvenUnit,
  toSeconds,
  unknownFieldTypes,
  type DurationUnit,
  type FormDraft,
  type SecretDraft,
} from "../lib/schemaForm";
import { FieldTooltip } from "./FieldLabel";

const inputClass = "w-full rounded border border-line bg-raised px-3 py-2 text-sm text-ink";

export function SchemaForm({
  schema,
  draft,
  mode,
  errors = {},
  banner,
  secretStates = {},
  onChange,
  readOnly = false,
}: {
  schema: FieldSchema[];
  draft: FormDraft;
  mode: "create" | "edit" | "settings";
  errors?: Record<string, string>;
  banner?: string[];
  secretStates?: Record<string, { set: boolean }>;
  onChange: (draft: FormDraft) => void;
  readOnly?: boolean;
}) {
  const unknown = unknownFieldTypes(schema);
  const locked = readOnly || unknown.length > 0;
  const groups = useMemo(() => groupFields(schema.filter((field) => !field.advanced)), [schema]);
  const advancedFields = useMemo(() => schema.filter((field) => field.advanced), [schema]);
  const autoAdvanced = advancedShouldOpen(schema, draft.values, errors);
  const [advancedOpen, setAdvancedOpen] = useState(autoAdvanced);
  const showAdvanced = advancedOpen || autoAdvanced;

  const setValue = (name: string, value: unknown) => {
    onChange({ ...draft, values: { ...draft.values, [name]: value } });
  };
  const setSecret = (name: string, secret: SecretDraft) => {
    onChange({ ...draft, secrets: { ...draft.secrets, [name]: secret } });
  };

  return (
    <div className="space-y-4">
      {unknown.length > 0 && (
        <p className="rounded border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
          This schema uses a field type klaxUI does not know ({unknown.join(", ")}). Update klaxUI to edit it.
        </p>
      )}
      {banner && banner.length > 0 && (
        <div className="rounded border border-critical/40 bg-critical/10 p-3 text-sm text-critical" role="alert">
          {banner.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
      )}
      {mode !== "settings" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-mute">
            Name <span className="text-critical">*</span>
            <input
              className={`mt-1 ${inputClass}`}
              value={draft.name}
              disabled={locked}
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
            />
            {errors.name && <span className="mt-1 block text-critical">{errors.name}</span>}
          </label>
          <label className="flex min-h-11 items-end gap-2 pb-2 text-sm">
            <input
              type="checkbox"
              checked={draft.enabled}
              disabled={locked}
              onChange={(e) => onChange({ ...draft, enabled: e.target.checked })}
            />
            Enabled
          </label>
          {mode === "edit" && (
            <label className="text-xs text-mute">
              Kind
              <input className={`mt-1 ${inputClass}`} value={draft.kind} readOnly />
            </label>
          )}
        </div>
      )}
      {groups.map((group, index) => (
        <div key={`${group.group}-${index}`} className="grid gap-3">
          {group.group ? <h3 className="text-sm font-semibold">{group.group}</h3> : null}
          {group.fields.map((field) => (
            <FieldWidget
              key={field.name}
              field={field}
              value={draft.values[field.name]}
              secret={draft.secrets[field.name]}
              error={errors[field.name] || errors[`settings.${field.name}`]}
                disabled={locked}
                secretSet={secretStates[field.name]?.set}
                onValue={(value) => setValue(field.name, value)}
                onSecret={(secret) => setSecret(field.name, secret)}
              />
          ))}
        </div>
      ))}
      {advancedFields.length > 0 && (
        <details
          className="rounded border border-line p-3"
          open={showAdvanced}
          onToggle={(event) => setAdvancedOpen((event.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer text-sm font-semibold">Advanced</summary>
          <div className="mt-3 grid gap-3">
            {advancedFields.map((field) => (
              <FieldWidget
                key={field.name}
                field={field}
                value={draft.values[field.name]}
                secret={draft.secrets[field.name]}
                error={errors[field.name] || errors[`settings.${field.name}`]}
                disabled={locked}
                secretSet={secretStates[field.name]?.set}
                onValue={(value) => setValue(field.name, value)}
                onSecret={(secret) => setSecret(field.name, secret)}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function FieldWidget({
  field,
  value,
  secret,
  error,
  disabled,
  secretSet,
  onValue,
  onSecret,
}: {
  field: FieldSchema;
  value: unknown;
  secret?: SecretDraft;
  error?: string;
  disabled: boolean;
  secretSet?: boolean;
  onValue: (value: unknown) => void;
  onSecret: (secret: SecretDraft) => void;
}) {
  const id = `field-${field.name}`;
  return (
    <div>
      <div className="mb-1 inline-flex items-center gap-1 text-xs text-mute">
        <label htmlFor={id}>
          {field.label}
          {field.required ? <span className="text-critical"> *</span> : null}
        </label>
        {field.help ? <FieldTooltip text={field.help} label={field.label} compact /> : null}
      </div>
      {field.secret ? (
        <SecretWidget id={id} secret={secret} secretSet={secretSet} disabled={disabled} onSecret={onSecret} />
      ) : (
        <ValueWidget id={id} field={field} value={value} disabled={disabled} onValue={onValue} />
      )}
      {error && <p className="mt-1 text-xs text-critical">{error}</p>}
    </div>
  );
}

function ValueWidget({
  id,
  field,
  value,
  disabled,
  onValue,
}: {
  id: string;
  field: FieldSchema;
  value: unknown;
  disabled: boolean;
  onValue: (value: unknown) => void;
}) {
  if (field.type === "bool") {
    return (
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={Boolean(value)}
        disabled={disabled}
        className={`rounded px-3 py-2 text-sm ${value ? "bg-mint/20 text-mint" : "border border-line text-mute"}`}
        onClick={() => onValue(!value)}
      >
        {value ? "On" : "Off"}
      </button>
    );
  }
  if (field.type === "enum") {
    return (
      <select
        id={id}
        className={inputClass}
        disabled={disabled}
        value={String(value ?? "")}
        onChange={(e) => onValue(e.target.value)}
      >
        <option value="">Select…</option>
        {(field.enum ?? []).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  if (field.type === "duration") {
    const seconds = typeof value === "number" ? value : Number(value || 0);
    const shown = largestEvenUnit(Number.isFinite(seconds) ? seconds : 0);
    return <DurationWidget id={id} amount={shown.amount} unit={shown.unit} disabled={disabled} onValue={onValue} placeholder={defaultPlaceholder(field)} />;
  }
  if (field.type === "int") {
    return (
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          className={inputClass}
          disabled={disabled}
          placeholder={defaultPlaceholder(field)}
          value={value === "" || value === undefined ? "" : String(value)}
          onChange={(e) => onValue(e.target.value === "" ? "" : Number(e.target.value))}
        />
        {field.unit ? <span className="text-xs text-mute">{field.unit}</span> : null}
      </div>
    );
  }
  if (field.type === "list") {
    const items = Array.isArray(value) ? value.map(String) : [];
    const max = field.max_items;
    const min = field.min_items ?? 0;
    return (
      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={`${field.name}-${index}`} className="flex gap-2">
            <input
              className={inputClass}
              disabled={disabled}
              value={item}
              onChange={(e) => {
                const next = items.slice();
                next[index] = e.target.value;
                onValue(next);
              }}
            />
            <button
              type="button"
              className="rounded border border-line px-2 text-sm"
              disabled={disabled || items.length <= min}
              onClick={() => onValue(items.filter((_, i) => i !== index))}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className="rounded border border-line px-3 py-1 text-sm"
          disabled={disabled || (max != null && items.length >= max)}
          onClick={() => onValue([...items, ""])}
        >
          Add
        </button>
      </div>
    );
  }
  const inputType = field.format === "url" ? "url" : field.format === "email" ? "email" : "text";
  return (
    <input
      id={id}
      type={inputType}
      className={inputClass}
      disabled={disabled}
      placeholder={defaultPlaceholder(field)}
      value={String(value ?? "")}
      onChange={(e) => onValue(e.target.value)}
    />
  );
}

function DurationWidget({
  id,
  amount,
  unit,
  disabled,
  placeholder,
  onValue,
}: {
  id: string;
  amount: number;
  unit: DurationUnit;
  disabled: boolean;
  placeholder?: string;
  onValue: (value: unknown) => void;
}) {
  const [localUnit, setLocalUnit] = useState<DurationUnit>(unit);
  const [localAmount, setLocalAmount] = useState(String(amount));
  return (
    <div className="flex gap-2">
      <input
        id={id}
        type="number"
        className={inputClass}
        disabled={disabled}
        placeholder={placeholder}
        value={localAmount}
        onChange={(e) => {
          setLocalAmount(e.target.value);
          onValue(e.target.value === "" ? "" : toSeconds(Number(e.target.value), localUnit));
        }}
      />
      <select
        aria-label="Duration unit"
        className="rounded border border-line bg-raised px-2 text-sm"
        disabled={disabled}
        value={localUnit}
        onChange={(e) => {
          const next = e.target.value as DurationUnit;
          setLocalUnit(next);
          onValue(localAmount === "" ? "" : toSeconds(Number(localAmount), next));
        }}
      >
        <option value="s">s</option>
        <option value="min">min</option>
        <option value="h">h</option>
      </select>
    </div>
  );
}

function SecretWidget({
  id,
  secret,
  secretSet,
  disabled,
  onSecret,
}: {
  id: string;
  secret?: SecretDraft;
  secretSet?: boolean;
  disabled: boolean;
  onSecret: (secret: SecretDraft) => void;
}) {
  const draft = secret ?? { mode: "new", value: "", visible: false };
  if (draft.mode === "idle" || draft.mode === "clear") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded px-2 py-1 text-xs ${secretSet && draft.mode !== "clear" ? "bg-mint/15 text-mint" : "border border-line text-mute"}`}>
          {draft.mode === "clear" ? "Will clear" : secretSet ? "Set" : "Not set"}
        </span>
        <button
          type="button"
          className="rounded border border-line px-2 py-1 text-sm"
          disabled={disabled}
          onClick={() => onSecret({ mode: "replace", value: "", visible: false })}
        >
          Replace
        </button>
        <button
          type="button"
          className="rounded border border-line px-2 py-1 text-sm"
          disabled={disabled || !secretSet}
          onClick={() => {
            if (window.confirm("Clear this secret? The stored value will be removed on save.")) {
              onSecret({ mode: "clear", value: "", visible: false });
            }
          }}
        >
          Clear
        </button>
      </div>
    );
  }
  return (
    <div className="flex gap-2">
      <input
        id={id}
        type={draft.visible ? "text" : "password"}
        className={inputClass}
        disabled={disabled}
        value={draft.value}
        autoComplete="new-password"
        onChange={(e) => onSecret({ ...draft, value: e.target.value })}
      />
      <button type="button" className="rounded border border-line px-2 text-sm" onClick={() => onSecret({ ...draft, visible: !draft.visible })}>
        {draft.visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}
