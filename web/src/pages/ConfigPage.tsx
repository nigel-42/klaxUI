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
import { FieldLabel, LabeledControl } from "../components/FieldLabel";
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
        <Field field="timezone" value={settings.timezone} onChange={(value) => setSettings({ ...settings, timezone: value })} />
        <NumberField
          field="message_log_max_days"
          value={settings.message_log_max_days}
          onChange={(value) => setSettings({ ...settings, message_log_max_days: value })}
        />
        <NumberField
          field="message_log_max_size"
          value={settings.message_log_max_size}
          onChange={(value) => setSettings({ ...settings, message_log_max_size: value })}
        />
        <NumberField
          field="message_log_prune_interval_seconds"
          value={settings.message_log_prune_interval_seconds}
          onChange={(value) => setSettings({ ...settings, message_log_prune_interval_seconds: value })}
        />
        <LabeledControl field="action_token_mode">
          {(describedBy, id) => (
            <select
              id={id}
              aria-describedby={describedBy}
              className="w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
              value={tokenMode}
              onChange={(e) => setTokenMode(e.target.value as "count" | "ttl")}
            >
              <option value="count">Count per target</option>
              <option value="ttl">Lifetime</option>
            </select>
          )}
        </LabeledControl>
        {tokenMode === "count" ? (
          <NumberField
            field="action_token_max_per_target"
            value={settings.action_token_max_per_target ?? 10}
            onChange={(value) => setSettings({ ...settings, action_token_max_per_target: value })}
          />
        ) : (
          <Field
            field="action_token_ttl"
            value={settings.action_token_ttl ?? ""}
            onChange={(value) => setSettings({ ...settings, action_token_ttl: value })}
          />
        )}
        <button className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas sm:col-span-2">Save settings</button>
      </form>

      {config && (
        <section className="rounded-xl border border-line bg-panel p-4">
          <h2 className="mb-2 font-semibold">Launch config</h2>
          <dl className="grid gap-2 text-xs text-mute sm:grid-cols-2">
            {(
              [
                ["influent_plugins", (config.influent_plugins ?? []).join(", ") || "—"],
                ["effluent_plugins", (config.effluent_plugins ?? []).join(", ") || "—"],
                ["database_path", config.database_path],
                ["log_level", config.log_level],
                ["supervision_health_poll_interval", config.supervision_health_poll_interval],
                ["supervision_health_failure_threshold", String(config.supervision_health_failure_threshold)],
                ["supervision_restart_backoff_initial", config.supervision_restart_backoff_initial],
                ["supervision_restart_backoff_max", config.supervision_restart_backoff_max],
                ["supervision_dead_after_failures", String(config.supervision_dead_after_failures)],
                ["send_concurrency_cap", String(config.send_concurrency_cap)],
                ["api_listen", config.api_listen],
                ["api_token_configured", config.api_token_configured ? "yes" : "no"],
              ] as const
            ).map(([field, value]) => (
              <div key={field}>
                <FieldLabel field={field} />
                <div className="font-mono text-ink">{value}</div>
              </div>
            ))}
            <div className="sm:col-span-2">
              <FieldLabel field="influent_config" />
              <pre className="overflow-x-auto font-mono text-xs text-mute">{JSON.stringify(config.influent_config ?? {}, null, 2)}</pre>
            </div>
            <div className="sm:col-span-2">
              <FieldLabel field="effluent_config" />
              <pre className="overflow-x-auto font-mono text-xs text-mute">{JSON.stringify(config.effluent_config ?? {}, null, 2)}</pre>
            </div>
          </dl>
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
              <th key={header} className="px-3 py-2 font-medium normal-case">
                <FieldLabel field={header} />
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

const LOG_FETCH_PAGE = 1000;

// Klaxoff GET /core/logs/input and /core/logs/output only accept after_id
// (rows with id greater than the cursor), ORDER BY id ascending, limit, since,
// and until. There is no newest-first order and no before_id cursor. The
// console walks those oldest-first pages, sorts by id descending, and
// paginates locally so page 1 is the most recent matching events.
async function fetchAllInputLogs(filters: {
  after_id?: number;
  since?: string;
  until?: string;
}): Promise<InputLogEntry[]> {
  const all: InputLogEntry[] = [];
  let after = filters.after_id;
  for (;;) {
    const page = await api.inputLogs({
      after_id: after,
      limit: LOG_FETCH_PAGE,
      since: filters.since,
      until: filters.until,
    });
    all.push(...page);
    if (page.length < LOG_FETCH_PAGE) break;
    after = page[page.length - 1]?.id;
    if (after === undefined) break;
  }
  return all.sort((a, b) => b.id - a.id);
}

async function fetchAllOutputLogs(filters: {
  after_id?: number;
  since?: string;
  until?: string;
  case_id?: number;
  target?: string;
  result?: string;
}): Promise<OutputLogEntry[]> {
  const all: OutputLogEntry[] = [];
  let after = filters.after_id;
  for (;;) {
    const page = await api.outputLogs({
      after_id: after,
      limit: LOG_FETCH_PAGE,
      since: filters.since,
      until: filters.until,
      case_id: filters.case_id,
      target: filters.target,
      result: filters.result,
    });
    all.push(...page);
    if (page.length < LOG_FETCH_PAGE) break;
    after = page[page.length - 1]?.id;
    if (after === undefined) break;
  }
  return all.sort((a, b) => b.id - a.id);
}

function pageSizeOf(limit: number): number {
  if (!Number.isFinite(limit) || limit < 1) return 100;
  return Math.min(1000, Math.floor(limit));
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
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [prune, setPrune] = useState("");

  const load = async (nextPage = 0) => {
    try {
      if (kind === "input") {
        setInput(
          await fetchAllInputLogs({
            after_id: afterID ? Number(afterID) : undefined,
            since: since || undefined,
            until: until || undefined,
          }),
        );
      } else {
        setOutput(
          await fetchAllOutputLogs({
            after_id: afterID ? Number(afterID) : undefined,
            since: since || undefined,
            until: until || undefined,
            case_id: caseID ? Number(caseID) : undefined,
            target: target || undefined,
            result: result || undefined,
          }),
        );
      }
      setPage(nextPage);
      setError("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "log query failed");
    }
  };

  useEffect(() => {
    load(0).catch(() => undefined);
  }, [kind]);

  const pageSize = pageSizeOf(limit);
  const rows = kind === "input" ? input : output;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize) || 1);
  const safePage = Math.min(page, pageCount - 1);
  const visibleInput = input.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const visibleOutput = output.slice(safePage * pageSize, safePage * pageSize + pageSize);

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
              await load(0);
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "prune failed");
            }
          }}
        >
          Prune Now
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Field field="after_id" value={afterID} onChange={setAfterID} />
        <Field field="log_limit" value={String(limit)} onChange={(value) => setLimit(Number(value) || 100)} />
        <Field field="since" value={since} onChange={setSince} />
        <Field field="log_until" value={until} onChange={setUntil} />
        {kind === "output" && (
          <>
            <Field field="case_id" value={caseID} onChange={setCaseID} />
            <Field field="target" value={target} onChange={setTarget} />
            <Field field="result" value={result} onChange={setResult} />
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="rounded border border-line px-3 py-2 text-sm" onClick={() => load(0)}>
          Apply filters
        </button>
        <button
          className="rounded border border-line px-3 py-2 text-sm"
          disabled={safePage <= 0}
          onClick={() => setPage((current) => Math.max(0, current - 1))}
        >
          Previous page
        </button>
        <button
          className="rounded border border-line px-3 py-2 text-sm"
          disabled={safePage >= pageCount - 1 || rows.length === 0}
          onClick={() => setPage((current) => current + 1)}
        >
          Next page
        </button>
        <span className="self-center text-xs text-mute">
          Newest first · page {safePage + 1} of {pageCount}
        </span>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
      {prune && <p className="text-sm text-mute">{prune}</p>}
      {kind === "input" ? (
        visibleInput.length === 0 ? (
          <div className="rounded-xl border border-line bg-panel p-6 text-sm text-mute">No input log rows.</div>
        ) : (
          <div className="space-y-2">
            {visibleInput.map((entry) => (
              <article key={entry.id} className="rounded-xl border border-line bg-panel p-3">
                <div className="font-mono text-xs text-mute">
                  #{entry.id} · {formatWhen(entry.received_at)}
                </div>
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap font-mono text-xs">{entry.payload}</pre>
              </article>
            ))}
          </div>
        )
      ) : (
        <QueueTable
          empty="No output log rows."
          headers={["id", "recorded_at", "case_id", "target", "escalation_level", "result"]}
          rows={visibleOutput.map((entry) => [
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
  field,
  value,
  onChange,
}: {
  field: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <LabeledControl field={field}>
      {(describedBy, id) => (
        <input
          id={id}
          aria-describedby={describedBy}
          className="w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </LabeledControl>
  );
}

function NumberField({
  field,
  value,
  onChange,
}: {
  field: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <LabeledControl field={field}>
      {(describedBy, id) => (
        <input
          id={id}
          type="number"
          aria-describedby={describedBy}
          className="w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      )}
    </LabeledControl>
  );
}
