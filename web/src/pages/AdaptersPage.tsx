import { api, ApiError } from "../api/client";
import type { LiveSnapshot } from "../api/types";
import { FieldLabel } from "../components/FieldLabel";
import { useState } from "react";

export function AdaptersPage({ snapshot }: { snapshot: LiveSnapshot | null }) {
  const adapters = snapshot?.adapters ?? [];
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Adapters</h1>
        <p className="text-sm text-mute">Supervisor status from /core/adapters</p>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
      {notice && <p className="text-sm text-mint">{notice}</p>}
      {adapters.length === 0 ? (
        <div className="rounded-xl border border-line bg-panel p-6 text-sm text-mute">No adapter status yet.</div>
      ) : (
        <div className="grid gap-3">
          {adapters.map((adapter) => (
            <article
              key={`${adapter.direction}/${adapter.name}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel p-4"
            >
              <div>
                <div className="font-medium">
                  {adapter.direction}/{adapter.name}
                </div>
                <div className={`text-xs ${adapter.dead ? "text-critical" : "text-mint"}`}>
                  {adapter.dead ? "dead" : "running"}
                </div>
                <dl className="mt-2 grid gap-2 text-xs text-mute sm:grid-cols-3">
                  <div>
                    <FieldLabel field="direction" />
                    <div className="font-mono text-ink">{adapter.direction}</div>
                  </div>
                  <div>
                    <FieldLabel field="failures" />
                    <div className="font-mono text-ink">{adapter.failures}</div>
                  </div>
                  <div>
                    <FieldLabel field="backoff" />
                    <div className="font-mono text-ink">{adapter.backoff}</div>
                  </div>
                </dl>
              </div>
              <button
                className="rounded border border-line px-3 py-2 text-sm"
                onClick={async () => {
                  try {
                    await api.restartAdapter(adapter.direction, adapter.name);
                    setError("");
                    setNotice(`Restarted ${adapter.direction}/${adapter.name}`);
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : "restart failed");
                  }
                }}
              >
                Restart
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
