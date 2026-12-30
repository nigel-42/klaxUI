import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { KindRow } from "../api/kinds";
import type { CaseDetail, CaseSummary, LiveSnapshot } from "../api/types";
import { FieldLabel } from "../components/FieldLabel";
import { Modal } from "../components/Modal";
import { SeverityBadge } from "../components/SeverityBadge";
import { scheduleHref } from "../lib/schedules";
import { elapsed, formatWhen } from "../lib/time";

export function CasesPage({ snapshot }: { snapshot: LiveSnapshot | null }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const cases = snapshot?.cases ?? [];
  const health = snapshot?.health;
  const [now, setNow] = useState(Date.now());
  const [topic, setTopic] = useState("");
  const [ackCase, setAckCase] = useState<CaseSummary | null>(null);
  const [resolveCase, setResolveCase] = useState<CaseSummary | null>(null);
  const [detail, setDetail] = useState<CaseDetail | null>(null);
  const [detailError, setDetailError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!id) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    api
      .case(Number(id))
      .then((got) => {
        if (!cancelled) {
          setDetail(got);
          setDetailError("");
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setDetail(null);
          setDetailError(err instanceof Error ? err.message : "failed to load case");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, snapshot?.fetched_at]);

  const topics = useMemo(
    () => Array.from(new Set(cases.map((item) => item.topic))).sort(),
    [cases],
  );
  const visible = topic ? cases.filter((item) => item.topic === topic) : cases;
  const queue = {
    scheduled: snapshot?.scheduled?.length ?? 0,
    held: snapshot?.held?.length ?? 0,
    outbox: snapshot?.outbox?.length ?? 0,
  };

  return (
    <div className="space-y-4">
      {notice && <p className="text-sm text-mint">{notice}</p>}
      <HealthBanner health={health} errors={snapshot?.errors} />
      <div className="grid grid-cols-3 gap-2">
        <QueueCount label="Scheduled" value={queue.scheduled} />
        <QueueCount label="Held" value={queue.held} />
        <QueueCount label="Outbox" value={queue.outbox} />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-lg font-semibold">Open cases</h1>
        <select
          className="rounded border border-line bg-raised px-3 py-2 text-sm"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        >
          <option value="">All topics</option>
          {topics.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-line bg-panel p-6 text-sm text-mute">
          No open cases.
        </div>
      ) : (
        <div className="grid gap-3">
          {visible.map((item) => (
            <article key={item.id} className="rounded-xl border border-line bg-panel p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={item.severity} />
                    <Link to={`/cases/${item.id}`} className="font-medium hover:text-mint">
                      {item.title || item.subject}
                    </Link>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-mute">
                    <span className="font-mono">#{item.id}</span>
                    <Link
                      to={scheduleHref(item.topic, item.severity)}
                      className="inline-flex min-h-11 items-center rounded border border-line px-3 py-2 font-mono text-sm text-ink hover:border-mint hover:text-mint"
                    >
                      {item.topic} · {item.severity}
                    </Link>
                    <span className="font-mono">
                      {item.source}/{item.subject}
                    </span>
                  </div>
                </div>
                <div className="text-right text-xs text-mute">
                  <div>Level {item.escalation_level}</div>
                  <div>{elapsed(item.started_at, now)}</div>
                </div>
              </div>
              {item.body && <p className="mt-2 text-sm text-mute">{item.body}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="min-h-11 rounded bg-mint px-3 py-2 text-sm font-medium text-canvas"
                  onClick={() => setAckCase(item)}
                >
                  Ack
                </button>
                <button
                  className="min-h-11 rounded border border-line px-3 py-2 text-sm"
                  onClick={() => setResolveCase(item)}
                >
                  Resolve
                </button>
                <Link
                  to={`/cases/${item.id}`}
                  className="inline-flex min-h-11 items-center rounded border border-line px-3 py-2 text-sm"
                >
                  Detail
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {id && (
        <CaseDetailPanel
          detail={detail}
          error={detailError}
          onClose={() => navigate("/")}
          onAck={() => detail && setAckCase(detail)}
          onResolve={() => detail && setResolveCase(detail)}
        />
      )}

      {ackCase && (
        <AckModal
          item={ackCase}
          error={actionError}
          onClose={() => {
            setAckCase(null);
            setActionError("");
          }}
          onSubmit={async (adapter, target, actor) => {
            try {
              await api.ackCase(ackCase.id, { adapter, target, actor: actor || undefined });
              setAckCase(null);
              setActionError("");
              setNotice(`Acked case #${ackCase.id} on ${adapter}/${target}`);
            } catch (err) {
              setActionError(err instanceof ApiError ? err.message : "ack failed");
            }
          }}
        />
      )}

      {resolveCase && (
        <ResolveModal
          item={resolveCase}
          error={actionError}
          onClose={() => {
            setResolveCase(null);
            setActionError("");
          }}
          onSubmit={async (actor) => {
            try {
              await api.resolveCase(resolveCase.id, { actor: actor || undefined });
              setResolveCase(null);
              setActionError("");
              setNotice(`Resolved case #${resolveCase.id}`);
              if (id) navigate("/");
            } catch (err) {
              setActionError(err instanceof ApiError ? err.message : "resolve failed");
            }
          }}
        />
      )}
    </div>
  );
}

function HealthBanner({
  health,
  errors,
}: {
  health: LiveSnapshot["health"] | undefined;
  errors?: Record<string, string>;
}) {
  const degraded = health?.status === "degraded" || health?.log_pruner?.dead;
  return (
    <div
      className={`rounded-xl border p-4 ${
        degraded ? "border-critical/40 bg-critical/10" : "border-line bg-panel"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">
            Server {health?.status ?? "unknown"}
          </div>
          <div className="text-xs text-mute">
            Log pruner {health?.log_pruner?.running ? "running" : "stopped"}
            {health?.log_pruner?.dead ? " · dead" : ""}
            {health?.log_pruner?.failures ? ` · ${health.log_pruner.failures} failures` : ""}
          </div>
        </div>
        <div className="text-xs text-mute">
          Last prune {health?.log_pruner?.last_run ? formatWhen(health.log_pruner.last_run) : "—"}
        </div>
      </div>
      {health?.log_pruner?.last_error && (
        <p className="mt-2 text-xs text-critical">{health.log_pruner.last_error}</p>
      )}
      {errors && Object.keys(errors).length > 0 && (
        <p className="mt-2 text-xs text-warning">Live poll errors: {Object.keys(errors).join(", ")}</p>
      )}
    </div>
  );
}

function QueueCount({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-3">
      <div className="text-xs text-mute">{label}</div>
      <div className="text-xl font-semibold">{value}</div>
    </div>
  );
}

function CaseDetailPanel({
  detail,
  error,
  onClose,
  onAck,
  onResolve,
}: {
  detail: CaseDetail | null;
  error: string;
  onClose: () => void;
  onAck: () => void;
  onResolve: () => void;
}) {
  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Case detail</h2>
        <button className="text-sm text-mute" onClick={onClose}>
          Close
        </button>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
      {detail && (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={detail.severity} />
            <span>{detail.title || detail.subject}</span>
          </div>
          <dl className="grid gap-2 text-xs text-mute sm:grid-cols-2">
            <div>
              <FieldLabel field="id" />
              <div className="font-mono text-ink">{detail.id}</div>
            </div>
            <div className="sm:col-span-2">
              <FieldLabel field="topic" />
              <Link
                to={scheduleHref(detail.topic, detail.severity)}
                className="mt-1 inline-flex min-h-11 items-center rounded border border-line px-3 py-2 font-mono text-sm text-ink hover:border-mint hover:text-mint"
              >
                {detail.topic} · {detail.severity}
              </Link>
            </div>
            <div>
              <FieldLabel field="source" />
              <div className="font-mono text-ink">{detail.source}</div>
            </div>
            <div>
              <FieldLabel field="subject" />
              <div className="font-mono text-ink">{detail.subject}</div>
            </div>
            <div>
              <FieldLabel field="started_at" />
              <div className="font-mono text-ink">{formatWhen(detail.started_at)}</div>
            </div>
            <div>
              <FieldLabel field="next_escalation_at" />
              <div className="font-mono text-ink">{formatWhen(detail.next_escalation_at)}</div>
            </div>
            <div>
              <FieldLabel field="escalation_level" />
              <div className="font-mono text-ink">{detail.escalation_level}</div>
            </div>
          </dl>
          <div>
            <div className="mb-1 text-xs uppercase tracking-wide text-mute">Active acks</div>
            {detail.acks.length === 0 ? (
              <div className="text-mute">None</div>
            ) : (
              <ul className="space-y-1">
                {detail.acks.map((ack) => (
                  <li key={`${ack.adapter}/${ack.target}`}>
                    {ack.adapter}/{ack.target} · {formatWhen(ack.acked_at)}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <div className="mb-1 text-xs uppercase tracking-wide text-mute">Scheduled</div>
              {detail.scheduled.length === 0 ? (
                <div className="text-mute">None</div>
              ) : (
                detail.scheduled.map((msg) => (
                  <div key={msg.id} className="font-mono text-xs">
                    {msg.adapter}/{msg.target} · {formatWhen(msg.due_at)}
                  </div>
                ))
              )}
            </div>
            <div>
              <div className="mb-1 text-xs uppercase tracking-wide text-mute">Held</div>
              {detail.held.length === 0 ? (
                <div className="text-mute">None</div>
              ) : (
                detail.held.map((msg) => (
                  <div key={msg.id} className="font-mono text-xs">
                    {msg.adapter}/{msg.target} · until {formatWhen(msg.window_ends_at)}
                  </div>
                ))
              )}
            </div>
          </div>
          <div className="flex gap-2">
            <button className="min-h-11 rounded bg-mint px-3 py-2 text-sm font-medium text-canvas" onClick={onAck}>
              Ack
            </button>
            <button className="min-h-11 rounded border border-line px-3 py-2 text-sm" onClick={onResolve}>
              Resolve
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function AckModal({
  item,
  error,
  onClose,
  onSubmit,
}: {
  item: CaseSummary;
  error: string;
  onClose: () => void;
  onSubmit: (adapter: string, target: string, actor: string) => Promise<void>;
}) {
  const [targets, setTargets] = useState<KindRow[]>([]);
  const [picked, setPicked] = useState("");
  const [actor, setActor] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.targets().then((list) => {
      setTargets(list);
      if (list[0]) setPicked(`${list[0].kind}/${list[0].name}`);
    });
  }, []);

  return (
    <Modal title={`Ack case #${item.id}`} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const [adapter, target] = picked.split("/");
          if (!adapter || !target) return;
          setBusy(true);
          await onSubmit(adapter, target, actor);
          setBusy(false);
        }}
      >
        <label className="block text-sm">
          Target
          <select
            className="mt-1 w-full rounded border border-line bg-raised px-3 py-2"
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
          >
            {targets.map((target) => (
              <option key={target.id} value={`${target.kind}/${target.name}`}>
                {target.kind}/{target.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Actor (optional)
          <input
            className="mt-1 w-full rounded border border-line bg-raised px-3 py-2"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
          />
        </label>
        {error && <p className="text-sm text-critical">{error}</p>}
        <button disabled={busy || !picked} className="w-full rounded bg-mint py-2 text-sm font-medium text-canvas">
          Confirm ack
        </button>
      </form>
    </Modal>
  );
}

function ResolveModal({
  item,
  error,
  onClose,
  onSubmit,
}: {
  item: CaseSummary;
  error: string;
  onClose: () => void;
  onSubmit: (actor: string) => Promise<void>;
}) {
  const [actor, setActor] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Resolve case #${item.id}`} onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await onSubmit(actor);
          setBusy(false);
        }}
      >
        <label className="block text-sm">
          Actor (optional)
          <input
            className="mt-1 w-full rounded border border-line bg-raised px-3 py-2"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
          />
        </label>
        {error && <p className="text-sm text-critical">{error}</p>}
        <button disabled={busy} className="w-full rounded bg-mint py-2 text-sm font-medium text-canvas">
          Confirm resolve
        </button>
      </form>
    </Modal>
  );
}
