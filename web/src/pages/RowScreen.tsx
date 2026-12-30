import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../api/client";
import type { KindInfo, KindRow, RowTable } from "../api/kinds";
import { Modal } from "../components/Modal";
import { SchemaForm } from "../components/SchemaForm";
import { useUnsavedGuard } from "../hooks/useUnsavedGuard";
import {
  initialSecrets,
  initialValues,
  placeServerErrors,
  serializeSecrets,
  serializeSettings,
  validateDraft,
  type FormDraft,
} from "../lib/schemaForm";

const rowTypeFor: Record<RowTable, string> = {
  targets: "target",
  sources: "source",
  "ack-sources": "ack_source",
};

export function RowScreen({ table, title }: { table: RowTable; title: string }) {
  const [kinds, setKinds] = useState<KindInfo[]>([]);
  const [rows, setRows] = useState<KindRow[]>([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<{ mode: "create" | "edit"; kind: string; row?: KindRow } | null>(null);
  const [picking, setPicking] = useState(false);

  const load = async (kind = filter) => {
    const [kindList, rowList] = await Promise.all([api.kinds(), api.rows(table, kind || undefined)]);
    setKinds(kindList);
    setRows(rowList);
  };

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "load failed"));
  }, [filter, table]);

  const eligible = kinds.filter((kind) => kind.row_types.includes(rowTypeFor[table]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold">{title}</h1>
          <p className="text-sm text-mute">Rows of any registered kind</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="text-xs text-mute">
            Kind
            <select
              className="mt-1 rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All kinds</option>
              {eligible.map((kind) => (
                <option key={kind.name} value={kind.name}>
                  {kind.label}
                </option>
              ))}
            </select>
          </label>
          <button className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas" onClick={() => setPicking(true)}>
            Add
          </button>
        </div>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
      <div className="overflow-x-auto rounded-xl border border-line bg-panel">
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs text-mute">
            <tr>
              <th className="px-3 py-2">Kind</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Enabled</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-line">
                <td className="px-3 py-2 font-mono">{row.kind}</td>
                <td className="px-3 py-2">{row.name}</td>
                <td className="px-3 py-2">{row.enabled ? "yes" : "no"}</td>
                <td className="px-3 py-2">
                  <button className="mr-2 rounded border border-line px-2 py-1" onClick={() => setEditor({ mode: "edit", kind: row.kind, row })}>
                    Edit
                  </button>
                  <button
                    className="rounded border border-line px-2 py-1"
                    onClick={async () => {
                      try {
                        await api.deleteRow(table, row.id);
                        setError("");
                        await load();
                      } catch (err) {
                        if (err instanceof ApiError && err.status === 409) {
                          const detail = err.references
                            .map((ref) => `${ref.Topic} / ${ref.Severity} / level ${ref.Level}`)
                            .join("; ");
                          setError(`Cannot delete ${row.kind}/${row.name}: still used by ${detail || err.message}`);
                        } else {
                          setError(err instanceof Error ? err.message : "delete failed");
                        }
                      }
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-4 text-sm text-mute">No rows.</p>}
      </div>

      {picking && (
        <Modal title={`Add ${title.slice(0, -1).toLowerCase()}`} onClose={() => setPicking(false)}>
          <div className="grid gap-2">
            {eligible.map((kind) => (
              <button
                key={kind.name}
                className="rounded border border-line px-3 py-2 text-left text-sm"
                onClick={() => {
                  setPicking(false);
                  setEditor({ mode: "create", kind: kind.name });
                }}
              >
                {kind.label}
              </button>
            ))}
          </div>
        </Modal>
      )}

      {editor && (
        <RowEditor
          table={table}
          kinds={kinds}
          editor={editor}
          onClose={() => setEditor(null)}
          onSaved={async () => {
            setEditor(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

function RowEditor({
  table,
  kinds,
  editor,
  onClose,
  onSaved,
}: {
  table: RowTable;
  kinds: KindInfo[];
  editor: { mode: "create" | "edit"; kind: string; row?: KindRow };
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const kind = kinds.find((item) => item.name === editor.kind);
  const schema = kind?.row_schemas[rowTypeFor[table]] ?? [];
  const [draft, setDraft] = useState<FormDraft>(() => ({
    name: editor.row?.name ?? "",
    enabled: editor.row?.enabled ?? true,
    kind: editor.kind,
    values: initialValues(schema, editor.row?.settings),
    secrets: initialSecrets(schema, editor.mode, editor.row?.secrets),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string[]>([]);
  const baseline = useMemo(() => JSON.stringify(draft), []);
  const dirty = JSON.stringify(draft) !== baseline;
  useUnsavedGuard(dirty);

  const save = async () => {
    const clientErrors = validateDraft(schema, draft, true);
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors);
      setBanner([]);
      return false;
    }
    const body = {
      kind: draft.kind,
      name: draft.name,
      enabled: draft.enabled,
      settings: serializeSettings(schema, draft.values),
      secrets: serializeSecrets(schema, draft.secrets),
    };
    try {
      if (editor.mode === "create") await api.createRow(table, body);
      else if (editor.row) await api.putRow(table, editor.row.id, body);
      await onSaved();
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.errors.length) {
        const placed = placeServerErrors(err.errors, schema, true);
        setErrors(placed.inline);
        setBanner(placed.banner);
      } else {
        setBanner([err instanceof Error ? err.message : "save failed"]);
      }
      return false;
    }
  };

  return (
    <Modal title={editor.mode === "create" ? `Add ${draft.kind}` : `Edit ${draft.kind}/${editor.row?.name}`} onClose={onClose}>
      <SchemaForm
        schema={schema}
        draft={draft}
        mode={editor.mode}
        errors={errors}
        banner={banner}
        secretStates={editor.row?.secrets}
        onChange={setDraft}
      />
      <div className="mt-4 flex gap-2">
        <button className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas" onClick={() => void save()}>
          Save
        </button>
        <button className="rounded border border-line px-3 py-2 text-sm" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Modal>
  );
}
