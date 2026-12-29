import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { AdapterStatus, SlogConfig, SlogTargetConfig, Target } from "../api/types";
import { FieldLabel, LabeledControl } from "../components/FieldLabel";

export function TargetsPage() {
  const [targets, setTargets] = useState<Target[]>([]);
  const [adapters, setAdapters] = useState<AdapterStatus[]>([]);
  const [slog, setSlog] = useState<SlogConfig | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts, setDrafts] = useState<Record<string, { quantity: string; period: string }>>({});

  const load = async () => {
    const [published, status] = await Promise.all([api.targets(), api.adapters()]);
    setTargets(published);
    setAdapters(status);
    const next: Record<string, { quantity: string; period: string }> = {};
    for (const target of published) {
      next[`${target.adapter}/${target.name}`] = {
        quantity: target.consolidation_quantity?.toString() ?? "",
        period: target.consolidation_period_seconds?.toString() ?? "",
      };
    }
    setDrafts(next);
    if (status.some((item) => item.direction === "effluent" && item.name === "slog") || published.some((item) => item.adapter === "slog")) {
      try {
        setSlog(await api.slogConfig());
      } catch {
        setSlog(null);
      }
    } else {
      setSlog(null);
    }
  };

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "load failed"));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Targets</h1>
        <p className="text-sm text-mute">Published effluent targets and slog runtime config</p>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
      {notice && <p className="text-sm text-mint">{notice}</p>}

      <div className="grid gap-3">
        {targets.length === 0 && (
          <div className="rounded-xl border border-line bg-panel p-6 text-sm text-mute">No published targets.</div>
        )}
        {targets.map((target) => {
          const key = `${target.adapter}/${target.name}`;
          const draft = drafts[key] ?? { quantity: "", period: "" };
          return (
            <article key={key} className="rounded-xl border border-line bg-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium">
                    {target.adapter}/{target.name}
                  </div>
                  <div className={`text-xs ${target.dead ? "text-critical" : "text-mint"}`}>
                    {target.dead ? "dead" : "healthy"}
                  </div>
                </div>
                <button
                  className="rounded border border-line px-3 py-2 text-sm"
                  onClick={async () => {
                    try {
                      await api.restartTarget(target.adapter, target.name);
                      setNotice(`Restarted ${target.adapter}/${target.name}`);
                      await load();
                    } catch (err) {
                      setError(err instanceof ApiError ? err.message : "restart failed");
                    }
                  }}
                >
                  Restart
                </button>
              </div>
              <form
                className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api.putConsolidation(target.adapter, target.name, {
                      consolidation_quantity: draft.quantity === "" ? null : Number(draft.quantity),
                      consolidation_period_seconds: draft.period === "" ? null : Number(draft.period),
                    });
                    setNotice(`Saved consolidation for ${target.adapter}/${target.name}`);
                    await load();
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : "consolidation failed");
                  }
                }}
              >
                <LabeledControl field="consolidation_quantity">
                  {(describedBy, id) => (
                    <input
                      id={id}
                      aria-describedby={describedBy}
                      className="w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
                      value={draft.quantity}
                      onChange={(e) =>
                        setDrafts({ ...drafts, [key]: { ...draft, quantity: e.target.value } })
                      }
                    />
                  )}
                </LabeledControl>
                <LabeledControl field="consolidation_period_seconds">
                  {(describedBy, id) => (
                    <input
                      id={id}
                      aria-describedby={describedBy}
                      className="w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
                      value={draft.period}
                      onChange={(e) =>
                        setDrafts({ ...drafts, [key]: { ...draft, period: e.target.value } })
                      }
                    />
                  )}
                </LabeledControl>
                <button className="self-end rounded bg-mint px-3 py-2 text-sm font-medium text-canvas">
                  Save consolidation
                </button>
              </form>
            </article>
          );
        })}
      </div>

      {slog && <SlogEditor config={slog} onReload={load} onError={setError} />}
      {!slog && adapters.length > 0 && (
        <p className="text-sm text-mute">slog effluent config is unavailable.</p>
      )}
    </div>
  );
}

function SlogEditor({
  config,
  onReload,
  onError,
}: {
  config: SlogConfig;
  onReload: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [name, setName] = useState("");
  const [output, setOutput] = useState("stderr");
  const [format, setFormat] = useState("text");
  const [limit, setLimit] = useState("32768");

  return (
    <section className="space-y-3 rounded-xl border border-line bg-panel p-4">
      <h2 className="font-semibold">slog targets</h2>
      <dl className="grid gap-2 text-xs text-mute sm:grid-cols-2">
        <div>
          <FieldLabel field="backoff" />
          <div className="font-mono text-ink">{config.backoff}</div>
        </div>
        <div>
          <FieldLabel field="backoff_max" />
          <div className="font-mono text-ink">{config.backoff_max}</div>
        </div>
        <div>
          <FieldLabel field="give_up_after" />
          <div className="font-mono text-ink">{config.give_up_after}</div>
        </div>
        <div>
          <FieldLabel field="dead_after_consecutive_failures" />
          <div className="font-mono text-ink">{config.dead_after_consecutive_failures}</div>
        </div>
      </dl>
      <div className="grid gap-2">
        {Object.entries(config.targets).map(([targetName, target]) => (
          <SlogTargetRow
            key={targetName}
            name={targetName}
            target={target}
            onReload={onReload}
            onError={onError}
          />
        ))}
      </div>
      <form
        className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const body: SlogTargetConfig = { output, format };
          if (output !== "stdout" && output !== "stderr" && limit) {
            body.limit = Number(limit);
          }
          try {
            await api.putSlogTarget(name.trim(), body);
            setName("");
            await onReload();
          } catch (err) {
            onError(err instanceof ApiError ? err.message : "save slog target failed");
          }
        }}
      >
        <LabeledControl field="name">
          {(describedBy, id) => (
            <input id={id} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" placeholder="ops-log" value={name} onChange={(e) => setName(e.target.value)} />
          )}
        </LabeledControl>
        <LabeledControl field="output">
          {(describedBy, id) => (
            <input id={id} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" value={output} onChange={(e) => setOutput(e.target.value)} />
          )}
        </LabeledControl>
        <LabeledControl field="format">
          {(describedBy, id) => (
            <select id={id} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" value={format} onChange={(e) => setFormat(e.target.value)}>
              <option value="text">text</option>
              <option value="json">json</option>
            </select>
          )}
        </LabeledControl>
        <LabeledControl field="limit">
          {(describedBy, id) => (
            <input id={id} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" value={limit} onChange={(e) => setLimit(e.target.value)} />
          )}
        </LabeledControl>
        <button className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas">Add / replace</button>
      </form>
    </section>
  );
}

function SlogTargetRow({
  name,
  target,
  onReload,
  onError,
}: {
  name: string;
  target: SlogTargetConfig;
  onReload: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [output, setOutput] = useState(target.output);
  const [format, setFormat] = useState(target.format);
  const [limit, setLimit] = useState(target.limit?.toString() ?? (target.output === "stdout" || target.output === "stderr" ? "" : "32768"));
  return (
    <form
      className="grid gap-2 rounded border border-line p-3 sm:grid-cols-2 lg:grid-cols-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const body: SlogTargetConfig = { output, format };
        if (limit) body.limit = Number(limit);
        try {
          await api.putSlogTarget(name, body);
          await onReload();
        } catch (err) {
          onError(err instanceof ApiError ? err.message : "update failed");
        }
      }}
    >
      <div className="self-center font-mono text-sm">{name}</div>
      <LabeledControl field="output">
        {(describedBy, id) => (
          <input id={id} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" value={output} onChange={(e) => setOutput(e.target.value)} />
        )}
      </LabeledControl>
      <LabeledControl field="format">
        {(describedBy, id) => (
          <select id={id} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="text">text</option>
            <option value="json">json</option>
          </select>
        )}
      </LabeledControl>
      <LabeledControl field="limit">
        {(describedBy, id) => (
          <input id={id} aria-describedby={describedBy} className="w-full rounded border border-line bg-raised px-2 py-2 text-sm" value={limit} onChange={(e) => setLimit(e.target.value)} />
        )}
      </LabeledControl>
      <div className="flex gap-2">
        <button className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas">Save</button>
        <button
          type="button"
          className="rounded border border-line px-3 py-2 text-sm"
          onClick={async () => {
            try {
              await api.deleteSlogTarget(name);
              await onReload();
            } catch (err) {
              onError(err instanceof ApiError ? err.message : "delete failed");
            }
          }}
        >
          Delete
        </button>
      </div>
    </form>
  );
}
