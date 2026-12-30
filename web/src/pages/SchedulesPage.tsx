import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type {
  EscalationLevel,
  LevelTarget,
  MuteRule,
  Route,
  TopicConfig,
} from "../api/types";
import type { KindRow } from "../api/kinds";
import { SEVERITIES } from "../api/types";
import { FieldLabel, LabeledControl } from "../components/FieldLabel";
import { SeverityBadge } from "../components/SeverityBadge";
import { scheduleHref, scheduleRouteId } from "../lib/schedules";

type EditorTarget = LevelTarget & { consolidate_messages: boolean; row_id?: number };
type EditorLevel = Omit<EscalationLevel, "targets"> & { targets: EditorTarget[] };
type EditorRoute = Omit<Route, "levels"> & { levels: EditorLevel[] };
type EditorTopic = Omit<TopicConfig, "routes"> & { routes: EditorRoute[] };

const hasConsolidationValues = (target: LevelTarget) =>
  target.consolidation_quantity != null || target.consolidation_period_seconds != null;

const hydrateTarget = (target: LevelTarget): EditorTarget => ({
  ...target,
  consolidate_messages: hasConsolidationValues(target),
});

const hydrateTopic = (topic: TopicConfig): EditorTopic => ({
  ...topic,
  routes: topic.routes.map((route) => ({
    ...route,
    levels: route.levels.map((level) => ({
      ...level,
      targets: level.targets.map(hydrateTarget),
    })),
  })),
});

export function rowIdForTarget(rows: KindRow[], adapter: string, name: string): number | undefined {
  return rows.find((row) => row.kind === adapter && row.name === name)?.id;
}

const serializeTarget = (target: EditorTarget): LevelTarget => {
  const { consolidate_messages, row_id, ...rest } = target;
  void row_id;
  if (!consolidate_messages) {
    return { ...rest, consolidation_quantity: null, consolidation_period_seconds: null };
  }
  return rest;
};

const serializeRoute = (route: EditorRoute): Route => ({
  ...route,
  levels: route.levels.map((level) => ({
    ...level,
    targets: level.targets.map(serializeTarget),
  })),
});

const serializeTopic = (topic: EditorTopic): TopicConfig => ({
  ...topic,
  routes: topic.routes.map(serializeRoute),
});

const consolidationError = (target: EditorTarget): string | null => {
  if (!target.consolidate_messages) return null;
  if (target.consolidation_quantity == null || target.consolidation_period_seconds == null) {
    return "Enter both consolidation quantity and period.";
  }
  return null;
};

const topicConsolidationError = (topic: EditorTopic): string | null => {
  for (const route of topic.routes) {
    for (const level of route.levels) {
      for (const target of level.targets) {
        const message = consolidationError(target);
        if (message) return `${route.severity} / ${target.adapter}/${target.target}: ${message}`;
      }
    }
  }
  return null;
};

const routeConsolidationError = (route: EditorRoute): string | null => {
  for (const level of route.levels) {
    for (const target of level.targets) {
      const message = consolidationError(target);
      if (message) return `${target.adapter}/${target.target}: ${message}`;
    }
  }
  return null;
};

const emptyLevel = (): EditorLevel => ({
  level: 0,
  duration_seconds: 300,
  skip_cross_topic: false,
  ack_timeout_seconds: 0,
  ack_sources: [],
  targets: [],
});

const emptyRoute = (severity: string): EditorRoute => ({
  severity,
  one_time: false,
  levels: [emptyLevel()],
});

export function SchedulesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const topicParam = searchParams.get("topic")?.trim() ?? "";
  const severityParam = searchParams.get("severity")?.trim() ?? "";
  const [topics, setTopics] = useState<TopicConfig[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string>("");
  const [draft, setDraft] = useState<EditorTopic | null>(null);
  const [showConsolidationErrors, setShowConsolidationErrors] = useState(false);
  const [targets, setTargets] = useState<KindRow[]>([]);
  const [ackSources, setAckSources] = useState<KindRow[]>([]);
  const [error, setError] = useState("");
  const [newTopic, setNewTopic] = useState("");
  const [busy, setBusy] = useState(false);

  const writeSelection = (topic: string, severity?: string, replace = false) => {
    navigate(topic ? scheduleHref(topic, severity) : "/schedules", { replace });
  };

  const load = async (prefer?: string) => {
    const [full, published, acks] = await Promise.all([
      api.topics(true) as Promise<TopicConfig[]>,
      api.targets(),
      api.ackSources(),
    ]);
    setTopics(full);
    setTargets(published);
    setAckSources(acks);
    setLoaded(true);
    const want = prefer ?? topicParam;
    if (want) {
      const current = full.find((item) => item.topic === want);
      if (current) {
        setSelected(current.topic);
        setDraft(hydrateTopic(structuredClone(current)));
      } else {
        setSelected("");
        setDraft(null);
      }
      return full;
    }
    const current = full[0];
    if (current) {
      setSelected(current.topic);
      setDraft(hydrateTopic(structuredClone(current)));
      writeSelection(current.topic, undefined, true);
    } else {
      setSelected("");
      setDraft(null);
    }
    return full;
  };

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "load failed"));
    // Initial fetch only; later URL changes are applied from the loaded topic list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (topicParam) {
      const current = topics.find((item) => item.topic === topicParam);
      if (current) {
        setSelected(current.topic);
        setDraft((prev) => (prev?.topic === current.topic ? prev : hydrateTopic(structuredClone(current))));
      } else {
        setSelected("");
        setDraft(null);
      }
      return;
    }
    if (selected && topics.some((item) => item.topic === selected)) return;
    const current = topics[0];
    if (current) {
      setSelected(current.topic);
      setDraft(hydrateTopic(structuredClone(current)));
      writeSelection(current.topic, undefined, true);
    } else {
      setSelected("");
      setDraft(null);
    }
  }, [loaded, topicParam, topics]);

  const current = useMemo(
    () => topics.find((item) => item.topic === selected) ?? null,
    [topics, selected],
  );

  const missingTopic = loaded && topicParam !== "" && !topics.some((item) => item.topic === topicParam);
  const missingRoute =
    Boolean(current && severityParam) &&
    !current?.routes.some((route) => route.severity === severityParam);

  useEffect(() => {
    if (!severityParam || missingTopic || missingRoute || !draft) return;
    const node = document.getElementById(scheduleRouteId(severityParam));
    node?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [severityParam, missingTopic, missingRoute, draft?.topic]);

  const saveTopic = async () => {
    if (!draft) return;
    const consolidationIssue = topicConsolidationError(draft);
    if (consolidationIssue) {
      setShowConsolidationErrors(true);
      setError(consolidationIssue);
      return;
    }
    setBusy(true);
    try {
      const saved = await api.putTopic(draft.topic, serializeTopic(draft));
      setError("");
      setShowConsolidationErrors(false);
      await load(saved.topic);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "save failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold">Schedules</h1>
          <p className="text-sm text-mute">Topics and severity routes</p>
        </div>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const name = newTopic.trim();
            if (!name) return;
            setBusy(true);
            try {
              await api.putTopic(name, { topic: name, routes: [serializeRoute(emptyRoute("warning"))] });
              setNewTopic("");
              writeSelection(name);
              await load(name);
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "create failed");
            } finally {
              setBusy(false);
            }
          }}
        >
          <input
            className="rounded border border-line bg-raised px-3 py-2 text-sm"
            placeholder="New topic"
            value={newTopic}
            onChange={(e) => setNewTopic(e.target.value)}
          />
          <button disabled={busy} className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas">
            Create
          </button>
        </form>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
      {missingTopic && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
          No schedule exists for topic <span className="font-mono">{topicParam}</span>
          {severityParam ? (
            <>
              {" "}
              and severity <span className="font-mono">{severityParam}</span>
            </>
          ) : null}
          . Choose a topic from the list, or create it.
        </div>
      )}
      {missingRoute && current && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
          Topic <span className="font-mono">{current.topic}</span> has no{" "}
          <span className="font-mono">{severityParam}</span> route. Add the route below, or pick
          another severity.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <div className="rounded-xl border border-line bg-panel p-2">
          {topics.length === 0 && <div className="p-3 text-sm text-mute">No topics yet.</div>}
          {topics.map((topic) => (
            <button
              key={topic.topic}
              className={`block min-h-11 w-full rounded px-3 py-2 text-left text-sm ${
                selected === topic.topic ? "bg-mint/15 text-mint" : "hover:bg-raised"
              }`}
              onClick={() => {
                writeSelection(topic.topic);
                setSelected(topic.topic);
                setDraft(hydrateTopic(structuredClone(topic)));
                setShowConsolidationErrors(false);
              }}
            >
              {topic.topic}
            </button>
          ))}
        </div>

        {missingTopic && (
          <div className="rounded-xl border border-line bg-panel p-6 text-sm text-mute">
            The requested schedule is not available.
          </div>
        )}

        {draft && current && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-sm">{draft.topic}</h2>
              <div className="flex gap-2">
                <button
                  disabled={busy}
                  className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas"
                  onClick={saveTopic}
                >
                  Save topic
                </button>
                <button
                  className="rounded border border-critical/40 px-3 py-2 text-sm text-critical"
                  onClick={async () => {
                    if (!confirm(`Delete topic ${draft.topic}?`)) return;
                    try {
                      const remaining = topics.find((item) => item.topic !== draft.topic);
                      await api.deleteTopic(draft.topic);
                      setSelected("");
                      setDraft(null);
                      if (remaining) {
                        writeSelection(remaining.topic, undefined, true);
                        await load(remaining.topic);
                      } else {
                        writeSelection("", undefined, true);
                        await load();
                      }
                    } catch (err) {
                      setError(err instanceof ApiError ? err.message : "delete failed");
                    }
                  }}
                >
                  Delete topic
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {SEVERITIES.filter((severity) => !draft.routes.some((route) => route.severity === severity)).map(
                (severity) => (
                  <button
                    key={severity}
                    className="rounded border border-line px-3 py-1 text-xs"
                    onClick={() =>
                      setDraft({ ...draft, routes: [...draft.routes, emptyRoute(severity)] })
                    }
                  >
                    Add {severity}
                  </button>
                ),
              )}
            </div>

            {draft.routes.map((route, routeIndex) => (
              <RouteEditor
                key={route.severity}
                topic={draft.topic}
                route={route}
                highlighted={severityParam === route.severity}
                showConsolidationErrors={showConsolidationErrors}
                targets={targets}
                ackSources={ackSources}
                onChange={(next) => {
                  const routes = draft.routes.slice();
                  routes[routeIndex] = next;
                  setDraft({ ...draft, routes });
                }}
                onSaveRoute={async () => {
                  const consolidationIssue = routeConsolidationError(route);
                  if (consolidationIssue) {
                    setShowConsolidationErrors(true);
                    setError(consolidationIssue);
                    return;
                  }
                  try {
                    await api.putRoute(draft.topic, route.severity, serializeRoute(route));
                    writeSelection(draft.topic, route.severity, true);
                    await load(draft.topic);
                    setError("");
                    setShowConsolidationErrors(false);
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : "route save failed");
                  }
                }}
                onDeleteRoute={async () => {
                  try {
                    await api.deleteRoute(draft.topic, route.severity);
                    if (severityParam === route.severity) {
                      writeSelection(draft.topic, undefined, true);
                    }
                    await load(draft.topic);
                  } catch (err) {
                    setError(err instanceof ApiError ? err.message : "route delete failed");
                  }
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function RouteEditor({
  topic,
  route,
  highlighted,
  showConsolidationErrors,
  targets,
  ackSources,
  onChange,
  onSaveRoute,
  onDeleteRoute,
}: {
  topic: string;
  route: EditorRoute;
  highlighted: boolean;
  showConsolidationErrors: boolean;
  targets: KindRow[];
  ackSources: KindRow[];
  onChange: (route: EditorRoute) => void;
  onSaveRoute: () => Promise<void>;
  onDeleteRoute: () => Promise<void>;
}) {
  return (
    <section
      id={scheduleRouteId(route.severity)}
      className={`scroll-mt-24 space-y-3 rounded-xl border bg-panel p-4 ${
        highlighted ? "border-mint ring-2 ring-mint/40" : "border-line"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SeverityBadge severity={route.severity} />
          <span className="font-mono text-xs text-mute">
            {topic}/{route.severity}
          </span>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={route.one_time}
            onChange={(e) => onChange({ ...route, one_time: e.target.checked })}
          />
          <FieldLabel field="one_time" />
        </label>
      </div>

      {route.levels.map((level, index) => (
        <LevelEditor
          key={`${level.level}-${index}`}
          level={level}
          showConsolidationErrors={showConsolidationErrors}
          targets={targets}
          ackSources={ackSources}
          onChange={(next) => {
            const levels = route.levels.slice();
            levels[index] = next;
            onChange({ ...route, levels });
          }}
          onRemove={() =>
            onChange({ ...route, levels: route.levels.filter((_, i) => i !== index) })
          }
        />
      ))}

      <div className="flex flex-wrap gap-2">
        <button
          className="rounded border border-line px-3 py-2 text-sm"
          onClick={() =>
            onChange({
              ...route,
              levels: [
                ...route.levels,
                { ...emptyLevel(), level: Math.min(255, (route.levels.at(-1)?.level ?? -1) + 1) },
              ],
            })
          }
        >
          Add level
        </button>
        <button className="rounded bg-mint px-3 py-2 text-sm font-medium text-canvas" onClick={onSaveRoute}>
          Save route
        </button>
        <button className="rounded border border-line px-3 py-2 text-sm" onClick={onDeleteRoute}>
          Delete route
        </button>
      </div>
    </section>
  );
}

function LevelEditor({
  level,
  showConsolidationErrors,
  targets,
  ackSources,
  onChange,
  onRemove,
}: {
  level: EditorLevel;
  showConsolidationErrors: boolean;
  targets: KindRow[];
  ackSources: KindRow[];
  onChange: (level: EditorLevel) => void;
  onRemove: () => void;
}) {
  const ackNames = ackSources.map((item) => `${item.kind}/${item.name}`);
  return (
    <div className="space-y-3 rounded-lg border border-line bg-raised p-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <NumberField
          field="level"
          value={level.level}
          min={0}
          max={255}
          onChange={(value) => onChange({ ...level, level: value ?? 0 })}
        />
        <NumberField
          field="duration_seconds"
          value={level.duration_seconds}
          onChange={(value) => onChange({ ...level, duration_seconds: value })}
        />
        <NumberField
          field="ack_timeout_seconds"
          value={level.ack_timeout_seconds}
          onChange={(value) => onChange({ ...level, ack_timeout_seconds: value ?? 0 })}
        />
        <label className="flex min-h-11 items-end gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            checked={level.skip_cross_topic}
            onChange={(e) => onChange({ ...level, skip_cross_topic: e.target.checked })}
          />
          <FieldLabel field="skip_cross_topic" />
        </label>
      </div>

      <div>
        <div className="mb-1">
          <FieldLabel field="ack_sources" />
        </div>
        <div className="flex flex-wrap gap-2">
          {ackNames.length === 0 && <span className="text-xs text-mute">No published ack sources</span>}
          {ackNames.map((name) => {
            const checked = level.ack_sources.includes(name);
            return (
              <label key={name} className="flex items-center gap-1 rounded border border-line px-2 py-1 text-xs">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onChange({
                      ...level,
                      ack_sources: checked
                        ? level.ack_sources.filter((item) => item !== name)
                        : [...level.ack_sources, name],
                    })
                  }
                />
                {name}
              </label>
            );
          })}
        </div>
      </div>

      {level.targets.map((target, index) => (
        <TargetEditor
          key={`${target.adapter}/${target.target}-${index}`}
          target={target}
          showConsolidationErrors={showConsolidationErrors}
          published={targets}
          onChange={(next) => {
            const nextTargets = level.targets.slice();
            nextTargets[index] = next;
            onChange({ ...level, targets: nextTargets });
          }}
          onRemove={() =>
            onChange({ ...level, targets: level.targets.filter((_, i) => i !== index) })
          }
        />
      ))}

      <div className="flex gap-2">
        <button
          className="rounded border border-line px-3 py-1 text-xs"
          onClick={() =>
            onChange({
              ...level,
              targets: [
                ...level.targets,
                {
                  adapter: targets[0]?.kind ?? "slog",
                  target: targets[0]?.name ?? "",
                  repeat_seconds: 60,
                  resolution_notice: false,
                  consolidation_quantity: null,
                  consolidation_period_seconds: null,
                  consolidate_messages: false,
                  mutes: [],
                },
              ],
            })
          }
        >
          Add target
        </button>
        <button className="rounded border border-line px-3 py-1 text-xs" onClick={onRemove}>
          Remove level
        </button>
      </div>
    </div>
  );
}

function TargetEditor({
  target,
  showConsolidationErrors,
  published,
  onChange,
  onRemove,
}: {
  target: EditorTarget;
  showConsolidationErrors: boolean;
  published: KindRow[];
  onChange: (target: EditorTarget) => void;
  onRemove: () => void;
}) {
  const picked = `${target.adapter}/${target.target}`;
  const consolidationIssue = showConsolidationErrors ? consolidationError(target) : null;
  return (
    <div className="space-y-2 rounded border border-line bg-panel p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-mute">
          <FieldLabel field="target" />
          <select
            className="mt-1 w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
            value={picked}
            onChange={(e) => {
              const pickedRow = published.find((item) => `${item.kind}/${item.name}` === e.target.value);
              onChange({
                ...target,
                adapter: pickedRow?.kind ?? target.adapter,
                target: pickedRow?.name ?? target.target,
                row_id: pickedRow?.id,
              });
            }}
          >
            {published.map((item) => (
              <option key={item.id} value={`${item.kind}/${item.name}`} data-id={item.id}>
                {item.kind}/{item.name}
              </option>
            ))}
            {!published.some((item) => item.kind === target.adapter && item.name === target.target) && (
              <option value={picked}>{picked || "select target"}</option>
            )}
          </select>
        </label>
        <NumberField
          field="repeat_seconds"
          value={target.repeat_seconds}
          onChange={(value) => onChange({ ...target, repeat_seconds: value })}
        />
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={target.consolidate_messages}
          onChange={(e) => {
            const checked = e.target.checked;
            onChange({
              ...target,
              consolidate_messages: checked,
              consolidation_quantity: checked ? target.consolidation_quantity : null,
              consolidation_period_seconds: checked ? target.consolidation_period_seconds : null,
            });
          }}
        />
        <FieldLabel field="consolidate_messages" />
      </label>
      {target.consolidate_messages && (
        <div className="grid gap-2 sm:grid-cols-2">
          <NumberField
            field="consolidation_quantity"
            value={target.consolidation_quantity}
            onChange={(value) => onChange({ ...target, consolidation_quantity: value })}
          />
          <NumberField
            field="consolidation_period_seconds"
            value={target.consolidation_period_seconds}
            onChange={(value) => onChange({ ...target, consolidation_period_seconds: value })}
          />
        </div>
      )}
      {consolidationIssue && <p className="text-sm text-critical">{consolidationIssue}</p>}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={target.resolution_notice}
          onChange={(e) => onChange({ ...target, resolution_notice: e.target.checked })}
        />
        <FieldLabel field="resolution_notice" />
      </label>
      {target.mutes.map((mute, index) => (
        <MuteEditor
          key={index}
          mute={mute}
          onChange={(next) => {
            const mutes = target.mutes.slice();
            mutes[index] = next;
            onChange({ ...target, mutes });
          }}
          onRemove={() => onChange({ ...target, mutes: target.mutes.filter((_, i) => i !== index) })}
        />
      ))}
      <div className="flex gap-2">
        <button
          className="rounded border border-line px-2 py-1 text-xs"
          onClick={() => onChange({ ...target, mutes: [...target.mutes, {}] })}
        >
          Add mute
        </button>
        <button className="rounded border border-line px-2 py-1 text-xs" onClick={onRemove}>
          Remove target
        </button>
      </div>
    </div>
  );
}

function MuteEditor({
  mute,
  onChange,
  onRemove,
}: {
  mute: MuteRule;
  onChange: (mute: MuteRule) => void;
  onRemove: () => void;
}) {
  return (
    <div className="grid gap-2 rounded border border-line p-2 sm:grid-cols-3">
      <TextField field="days" value={(mute.days ?? []).join(",")} onChange={(value) => onChange({ ...mute, days: value ? value.split(",").map((item) => item.trim()) : undefined })} />
      <TextField field="start" value={mute.start ?? ""} onChange={(value) => onChange({ ...mute, start: value || undefined })} />
      <TextField field="end" value={mute.end ?? ""} onChange={(value) => onChange({ ...mute, end: value || undefined })} />
      <TextField field="date" value={mute.date ?? ""} onChange={(value) => onChange({ ...mute, date: value || undefined })} />
      <TextField field="from" value={mute.from ?? ""} onChange={(value) => onChange({ ...mute, from: value || undefined })} />
      <TextField field="until" value={mute.until ?? ""} onChange={(value) => onChange({ ...mute, until: value || undefined })} />
      <button className="self-end rounded border border-line px-2 py-2 text-xs" onClick={onRemove}>
        Remove mute
      </button>
    </div>
  );
}

function NumberField({
  field,
  value,
  min,
  max,
  onChange,
}: {
  field: string;
  value: number | null;
  min?: number;
  max?: number;
  onChange: (value: number | null) => void;
}) {
  return (
    <LabeledControl field={field}>
      {(describedBy, id) => (
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          aria-describedby={describedBy}
          className="w-full rounded border border-line bg-raised px-2 py-2 text-sm text-ink"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
        />
      )}
    </LabeledControl>
  );
}

function TextField({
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
