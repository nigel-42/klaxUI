import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { AdapterStatus, NamedAdapter, RedactedKey } from "../api/types";
import { FieldLabel, LabeledControl } from "../components/FieldLabel";
import { Modal } from "../components/Modal";

export function SourcesPage() {
  const [sources, setSources] = useState<NamedAdapter[]>([]);
  const [ackSources, setAckSources] = useState<NamedAdapter[]>([]);
  const [adapters, setAdapters] = useState<AdapterStatus[]>([]);
  const [error, setError] = useState("");

  const load = async () => {
    const [published, acks, status] = await Promise.all([
      api.sources(),
      api.ackSources(),
      api.adapters(),
    ]);
    setSources(published);
    setAckSources(acks);
    setAdapters(status);
  };

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "load failed"));
  }, []);

  const hasHTTP = adapters.some((item) => item.direction === "influent" && item.name === "http");
  const hasHTTPAck = adapters.some((item) => item.direction === "influent" && item.name === "http-ack");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Sources</h1>
        <p className="text-sm text-mute">Published sources, ack sources, and influent keys</p>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}

      <section className="grid gap-3 md:grid-cols-2">
        <ListCard title="Published sources" items={sources} />
        <ListCard title="Published ack sources" items={ackSources} />
      </section>

      {hasHTTP && <KeyManager adapter="http" onError={setError} />}
      {hasHTTPAck && <KeyManager adapter="http-ack" onError={setError} />}
      {hasHTTPAck && <AckSourceManager onError={setError} onChanged={load} />}
      {!hasHTTP && !hasHTTPAck && (
        <p className="text-sm text-mute">No http or http-ack influent adapters are running.</p>
      )}
    </div>
  );
}

function ListCard({ title, items }: { title: string; items: NamedAdapter[] }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <h2 className="mb-2 font-semibold">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-mute">None</p>
      ) : (
        <ul className="space-y-1 font-mono text-sm">
          {items.map((item) => (
            <li key={`${item.adapter}/${item.name}`}>
              {item.adapter}/{item.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function KeyManager({
  adapter,
  onError,
}: {
  adapter: "http" | "http-ack";
  onError: (message: string) => void;
}) {
  const [keys, setKeys] = useState<RedactedKey[]>([]);
  const [sources, setSources] = useState("");
  const [id, setId] = useState("");
  const [revealed, setRevealed] = useState<{ id: string; key: string } | null>(null);
  const [editing, setEditing] = useState<RedactedKey | null>(null);

  const load = async () => setKeys(await api.keys(adapter));

  useEffect(() => {
    load().catch((err: unknown) => onError(err instanceof Error ? err.message : "keys failed"));
  }, [adapter]);

  return (
    <section className="space-y-3 rounded-xl border border-line bg-panel p-4">
      <h2 className="font-semibold">{adapter} keys</h2>
      <div className="grid gap-2">
        {keys.map((key) => (
          <div key={key.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line p-3">
            <div>
              <div className="font-mono text-sm">{key.id}</div>
              <div className="text-xs text-mute">
                <FieldLabel field="sources" /> {key.sources.join(", ")}
              </div>
            </div>
            <div className="flex gap-2">
              <button className="rounded border border-line px-3 py-1 text-sm" onClick={() => setEditing(key)}>
                Edit
              </button>
              <button
                className="rounded border border-line px-3 py-1 text-sm"
                onClick={async () => {
                  try {
                    await api.deleteKey(adapter, key.id);
                    await load();
                  } catch (err) {
                    onError(err instanceof ApiError ? err.message : "revoke failed");
                  }
                }}
              >
                Revoke
              </button>
            </div>
          </div>
        ))}
      </div>
      <form
        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          const allowed = sources.split(",").map((item) => item.trim()).filter(Boolean);
          try {
            const created = await api.createKey(adapter, { id: id.trim() || undefined, sources: allowed });
            if (created.key) setRevealed({ id: created.id, key: created.key });
            setId("");
            setSources("");
            await load();
          } catch (err) {
            onError(err instanceof ApiError ? err.message : "create key failed");
          }
        }}
      >
        <LabeledControl field="id">
          {(describedBy, fieldId) => (
            <input id={fieldId} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" placeholder="optional" value={id} onChange={(e) => setId(e.target.value)} />
          )}
        </LabeledControl>
        <LabeledControl field="sources">
          {(describedBy, fieldId) => (
            <input id={fieldId} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" placeholder="comma separated" value={sources} onChange={(e) => setSources(e.target.value)} />
          )}
        </LabeledControl>
        <button className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas">Create key</button>
      </form>

      {revealed && (
        <Modal title="Copy this key now" onClose={() => setRevealed(null)}>
          <p className="mb-2 text-sm text-mute">Plaintext is shown once for {revealed.id}.</p>
          <div className="break-all rounded border border-line bg-raised p-3 font-mono text-sm">{revealed.key}</div>
          <button
            className="mt-3 w-full rounded bg-mint py-2 text-sm font-medium text-canvas"
            onClick={() => navigator.clipboard.writeText(revealed.key)}
          >
            Copy
          </button>
        </Modal>
      )}

      {editing && (
        <EditKeyModal
          adapter={adapter}
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={async (plaintext) => {
            setEditing(null);
            if (plaintext) setRevealed(plaintext);
            await load();
          }}
          onError={onError}
        />
      )}
    </section>
  );
}

function EditKeyModal({
  adapter,
  item,
  onClose,
  onSaved,
  onError,
}: {
  adapter: "http" | "http-ack";
  item: RedactedKey;
  onClose: () => void;
  onSaved: (revealed: { id: string; key: string } | null) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [sources, setSources] = useState(item.sources.join(", "));
  const [rotate, setRotate] = useState(false);
  return (
    <Modal title={`Edit key ${item.id}`} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const body: { sources: string[]; key?: string } = {
              sources: sources.split(",").map((value) => value.trim()).filter(Boolean),
            };
            await api.patchKey(adapter, item.id, body);
            if (rotate) {
              const plaintext = randomKey();
              await api.patchKey(adapter, item.id, { key: plaintext });
              await onSaved({ id: item.id, key: plaintext });
              return;
            }
            await onSaved(null);
          } catch (err) {
            onError(err instanceof ApiError ? err.message : "update failed");
          }
        }}
      >
        <LabeledControl field="sources">
          {(describedBy, fieldId) => (
            <input id={fieldId} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-3 py-2" value={sources} onChange={(e) => setSources(e.target.value)} />
          )}
        </LabeledControl>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={rotate} onChange={(e) => setRotate(e.target.checked)} />
          rotate key material
        </label>
        <button className="w-full rounded bg-mint py-2 text-sm font-medium text-canvas">Save</button>
      </form>
    </Modal>
  );
}

function randomKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function AckSourceManager({
  onError,
  onChanged,
}: {
  onError: (message: string) => void;
  onChanged: () => Promise<void>;
}) {
  const [items, setItems] = useState<Record<string, { base_url: string }>>({});
  const [name, setName] = useState("");
  const [baseURL, setBaseURL] = useState("");

  const load = async () => setItems(await api.httpAckSources());

  useEffect(() => {
    load().catch((err: unknown) => onError(err instanceof Error ? err.message : "ack sources failed"));
  }, []);

  return (
    <section className="space-y-3 rounded-xl border border-line bg-panel p-4">
      <h2 className="font-semibold">http-ack ack sources</h2>
      {Object.entries(items).map(([sourceName, value]) => (
        <AckSourceRow
          key={sourceName}
          name={sourceName}
          baseURL={value.base_url}
          onReload={async () => {
            await load();
            await onChanged();
          }}
          onError={onError}
        />
      ))}
      <form
        className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api.putHttpAckSource(name.trim(), { base_url: baseURL.trim() });
            setName("");
            setBaseURL("");
            await load();
            await onChanged();
          } catch (err) {
            onError(err instanceof ApiError ? err.message : "save ack source failed");
          }
        }}
      >
        <LabeledControl field="name">
          {(describedBy, fieldId) => (
            <input id={fieldId} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" value={name} onChange={(e) => setName(e.target.value)} />
          )}
        </LabeledControl>
        <LabeledControl field="base_url">
          {(describedBy, fieldId) => (
            <input id={fieldId} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" value={baseURL} onChange={(e) => setBaseURL(e.target.value)} />
          )}
        </LabeledControl>
        <button className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas">Save</button>
      </form>
    </section>
  );
}

function AckSourceRow({
  name,
  baseURL,
  onReload,
  onError,
}: {
  name: string;
  baseURL: string;
  onReload: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [value, setValue] = useState(baseURL);
  return (
    <form
      className="grid gap-2 sm:grid-cols-[1fr_2fr_auto_auto]"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api.putHttpAckSource(name, { base_url: value });
          await onReload();
        } catch (err) {
          onError(err instanceof ApiError ? err.message : "update failed");
        }
      }}
    >
      <div className="self-center font-mono text-sm">{name}</div>
      <LabeledControl field="base_url">
        {(describedBy, fieldId) => (
          <input id={fieldId} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" value={value} onChange={(e) => setValue(e.target.value)} />
        )}
      </LabeledControl>
      <button className="rounded border border-line px-3 py-2 text-sm">Save</button>
      <button
        type="button"
        className="rounded border border-line px-3 py-2 text-sm"
        onClick={async () => {
          try {
            await api.deleteHttpAckSource(name);
            await onReload();
          } catch (err) {
            onError(err instanceof ApiError ? err.message : "delete failed");
          }
        }}
      >
        Delete
      </button>
    </form>
  );
}
