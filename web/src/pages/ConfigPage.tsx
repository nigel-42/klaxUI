import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type {
  HeldMessage,
  InputLogEntry,
  LaunchConfig,
  LiveSnapshot,
  OutboxEntry,
  OutputLogEntry,
  ScheduledMessage,
  Settings,
} from "../api/types";
import { formatWhen } from "../lib/time";

type Tab = "settings" | "queues" | "logs";

export function ConfigPage({ snapshot }: { snapshot: LiveSnapshot | null }) {
  const [tab, setTab] = useState<Tab>("settings");
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Server Config & Logs</h1>
        <p className="text-sm text-mute">Stored settings, launch config, queues, and message logs</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {(["settings", "queues", "logs"] as Tab[]).map((item) => (
          <button
            key={item}
            className={`rounded px-3 py-2 text-sm ${tab === item ? "bg-mint/15 text-mint" : "border border-line"}`}
            onClick={() => setTab(item)}
          >
            {item}
          </button>
        ))}
      </div>
      {tab === "settings" && <SettingsPanel />}
      {tab === "queues" && <QueuesPanel snapshot={snapshot} />}
      {tab === "logs" && <LogsPanel />}
    </div>
  );
}

function SettingsPanel() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [config, setConfig] = useState<LaunchConfig | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tokenMode, setTokenMode] = useState<"count" | "ttl">("count");

  const load = async () => {
    const [stored, launch] = await Promise.all([api.settings(), api.config()]);
    setSettings(stored);
    setConfig(launch);
    setTokenMode(stored.action_token_ttl ? "ttl" : "count");
  };

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "load failed"));
  }, []);

  if (!settings) {
    return <p className="text-sm text-mute">{error || "Loading settings…"}</p>;
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-critical">{error}</p>}
      {notice && <p className="text-sm text-mint">{notice}</p>}
      <form
        className="grid gap-3 rounded-xl border border-line bg-panel p-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const saved = await api.patchSettings({
              timezone: settings.timezone,
              message_log_max_days: settings.message_log_max_days,
              message_log_max_size: settings.message_log_max_size,
              message_log_prune_interval_seconds: settings.message_log_prune_interval_seconds,
              ...(tokenMode === "count"
                ? { action_token_max_per_target: settings.action_token_max_per_target ?? 10 }
                : { action_token_ttl: settings.action_token_ttl ?? "1h" }),
            });
            setSettings(saved);
            setError("");
            setNotice("Settings saved");
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "save failed");
          }
        }}
      >
        <Field label="timezone" value={settings.timezone} onChange={(value) => setSettings({ ...settings, timezone: value })} />
        <NumberField
          label="message_log_max_days"
          value={settings.message_log_max_days}
          onChange={(value) => setSettings({ ...settings, message_log_max_days: value })}
        />
        <NumberField
          label="message_log_max_size"
          value={settings.message_log_max_size}
          onChange={(value) => setSettings({ ...settings, message_log_max_size: value })}
        />
        <NumberField
          label="message_log_prune_interval_seconds"
          value={settings.message_log_prune_interval_seconds}
          onChange={(value) => setSettings({ ...settings, message_log_prune_interval_seconds: value })}
        />
        <label className="text-xs text-mute">
          action-token mode
          <select
            className="mt-1 w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
            value={tokenMode}
            onChange={(e) => setTokenMode(e.target.value as "count" | "ttl")}
          >
            <option value="count">count (action_token_max_per_target)</option>
            <option value="ttl">ttl (action_token_ttl)</option>
          </select>
        </label>
        {tokenMode === "count" ? (
          <NumberField
            label="action_token_max_per_target"
            value={settings.action_token_max_per_target ?? 10}
            onChange={(value) => setSettings({ ...settings, action_token_max_per_target: value })}
          />
        ) : (
          <Field
            label="action_token_ttl"
            value={settings.action_token_ttl ?? ""}
            onChange={(value) => setSettings({ ...settings, action_token_ttl: value })}
          />
        )}
        <button className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas sm:col-span-2">Save settings</button>
      </form>

      {config && (
        <section className="rounded-xl border border-line bg-panel p-4">
          <h2 className="mb-2 font-semibold">Launch config</h2>
          <pre className="overflow-x-auto font-mono text-xs text-mute">{JSON.stringify(config, null, 2)}</pre>
        </section>
      )}
    </div>
  );
}

function QueuesPanel({ snapshot }: { snapshot: LiveSnapshot | null }) {
  const [queue, setQueue] = useState<"scheduled" | "held" | "outbox">("scheduled");
  const scheduled = snapshot?.scheduled ?? [];
  const held = snapshot?.held ?? [];
  const outbox = snapshot?.outbox ?? [];
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {(["scheduled", "held", "outbox"] as const).map((item) => (
          <button
            key={item}
            className={`rounded px-3 py-2 text-sm ${queue === item ? "bg-mint/15 text-mint" : "border border-line"}`}
            onClick={() => setQueue(item)}
          >
            {item}
          </button>
        ))}
      </div>
      {queue === "scheduled" && <ScheduledTable rows={scheduled} />}
      {queue === "held" && <HeldTable rows={held} />}
      {queue === "outbox" && <OutboxTable rows={outbox} />}
    </div>
  );
}

function ScheduledTable({ rows }: { rows: ScheduledMessage[] }) {
  return (
    <QueueTable
      empty="No scheduled messages."
      headers={["id", "case_id", "due_at", "target", "kind"]}
      rows={rows.map((row) => [row.id, row.case_id, formatWhen(row.due_at), `${row.adapter}/${row.target}`, row.kind])}
    />
  );
}

function HeldTable({ rows }: { rows: HeldMessage[] }) {
  return (
    <QueueTable
      empty="No held messages."
      headers={["id", "case_id", "held_at", "window_ends_at", "target"]}
      rows={rows.map((row) => [row.id, row.case_id, formatWhen(row.held_at), formatWhen(row.window_ends_at), `${row.adapter}/${row.target}`])}
    />
  );
}

function OutboxTable({ rows }: { rows: OutboxEntry[] }) {
  return (
    <QueueTable
      empty="Outbox is empty."
      headers={["id", "case_id", "next_attempt_at", "attempts", "target"]}
      rows={rows.map((row) => [row.id, row.case_id, formatWhen(row.next_attempt_at), row.attempt_count, `${row.adapter}/${row.target}`])}
    />
  );
}

function QueueTable({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: Array<Array<string | number>>;
  empty: string;
}) {
  if (rows.length === 0) {
    return <div className="rounded-xl border border-line bg-panel p-6 text-sm text-mute">{empty}</div>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-panel">
      <table className="min-w-full text-left text-sm">
        <thead className="text-xs uppercase text-mute">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-3 py-2 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-line">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2 font-mono text-xs">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LogsPanel() {
  const [kind, setKind] = useState<"input" | "output">("input");
  const [limit, setLimit] = useState(100);
  const [afterID, setAfterID] = useState("");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [caseID, setCaseID] = useState("");
  const [target, setTarget] = useState("");
  const [result, setResult] = useState("");
  const [input, setInput] = useState<InputLogEntry[]>([]);
  const [output, setOutput] = useState<OutputLogEntry[]>([]);
  const [error, setError] = useState("");
  const [prune, setPrune] = useState("");

  const load = async (nextAfter?: string) => {
    const after = nextAfter ?? afterID;
    try {
      if (kind === "input") {
        setInput(
          await api.inputLogs({
            after_id: after ? Number(after) : undefined,
            limit,
            since: since || undefined,
            until: until || undefined,
          }),
        );
      } else {
        setOutput(
          await api.outputLogs({
            after_id: after ? Number(after) : undefined,
            limit,
            since: since || undefined,
            until: until || undefined,
            case_id: caseID ? Number(caseID) : undefined,
            target: target || undefined,
            result: result || undefined,
          }),
        );
      }
      setError("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "log query failed");
    }
  };

  useEffect(() => {
    load().catch(() => undefined);
  }, [kind]);

  const lastID = kind === "input" ? input.at(-1)?.id : output.at(-1)?.id;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className={`rounded px-3 py-2 text-sm ${kind === "input" ? "bg-mint/15 text-mint" : "border border-line"}`} onClick={() => { setKind("input"); setPrune(""); }}>
          input
        </button>
        <button className={`rounded px-3 py-2 text-sm ${kind === "output" ? "bg-mint/15 text-mint" : "border border-line"}`} onClick={() => { setKind("output"); setPrune(""); }}>
          output
        </button>
        <button
          className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas"
          onClick={async () => {
            try {
              const resultPass = await api.pruneLogs();
              setPrune(
                [resultPass.input_error, resultPass.output_error, resultPass.token_error].filter(Boolean).join(" · ") ||
                  "Prune pass completed",
              );
              await load();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "prune failed");
            }
          }}
        >
          Prune Now
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="after_id" value={afterID} onChange={setAfterID} />
        <Field label="limit" value={String(limit)} onChange={(value) => setLimit(Number(value) || 100)} />
        <Field label="since" value={since} onChange={setSince} />
        <Field label="until" value={until} onChange={setUntil} />
        {kind === "output" && (
          <>
            <Field label="case_id" value={caseID} onChange={setCaseID} />
            <Field label="target" value={target} onChange={setTarget} />
            <Field label="result" value={result} onChange={setResult} />
          </>
        )}
      </div>
      <div className="flex gap-2">
        <button className="rounded border border-line px-3 py-2 text-sm" onClick={() => load()}>
          Apply filters
        </button>
        <button
          className="rounded border border-line px-3 py-2 text-sm"
          disabled={!lastID}
          onClick={() => {
            if (!lastID) return;
            setAfterID(String(lastID));
            load(String(lastID));
          }}
        >
          Next page
        </button>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
      {prune && <p className="text-sm text-mute">{prune}</p>}
      {kind === "input" ? (
        <div className="space-y-2">
          {input.map((entry) => (
            <article key={entry.id} className="rounded-xl border border-line bg-panel p-3">
              <div className="font-mono text-xs text-mute">
                #{entry.id} · {formatWhen(entry.received_at)}
              </div>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap font-mono text-xs">{entry.payload}</pre>
            </article>
          ))}
        </div>
      ) : (
        <QueueTable
          empty="No output log rows."
          headers={["id", "recorded_at", "case_id", "target", "level", "result"]}
          rows={output.map((entry) => [
            entry.id,
            formatWhen(entry.recorded_at),
            entry.case_id,
            entry.target,
            entry.escalation_level,
            entry.result,
          ])}
        />
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="text-xs text-mute">
      {label}
      <input
        className="mt-1 w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="text-xs text-mute">
      {label}
      <input
        type="number"
        className="mt-1 w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
