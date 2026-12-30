import type {
  ActionResult,
  FieldError,
  KindInfo,
  KindRow,
  KindSettings,
  RowReference,
  RowTable,
} from "./kinds";
import type {
  CaseDetail,
  CaseSummary,
  Health,
  HeldMessage,
  InputLogEntry,
  LaunchConfig,
  OutboxEntry,
  OutputLogEntry,
  PrunePassResult,
  Route,
  ScheduledMessage,
  Settings,
  SettingsPatch,
  TopicConfig,
} from "./types";

export class ApiError extends Error {
  status: number;
  errors: FieldError[];
  references: RowReference[];
  constructor(status: number, message: string, errors: FieldError[] = [], references: RowReference[] = []) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.references = references;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`/api${path}`, { ...init, headers });
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }
  if (!res.ok) {
    const body = data && typeof data === "object" ? (data as { error?: string; errors?: FieldError[]; references?: RowReference[] }) : {};
    const message = body.error
      ? String(body.error)
      : body.errors?.[0]
        ? `${body.errors[0].field}: ${body.errors[0].message}`
        : `request failed (${res.status})`;
    throw new ApiError(res.status, message, body.errors ?? [], body.references ?? []);
  }
  return data as T;
}

function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      search.set(key, String(value));
    }
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
}

export const api = {
  health: () => request<Health>("/core/health"),
  settings: () => request<Settings>("/core/settings"),
  patchSettings: (body: SettingsPatch) =>
    request<Settings>("/core/settings", { method: "PATCH", body: JSON.stringify(body) }),
  config: () => request<LaunchConfig>("/core/config"),
  topics: (full = false) =>
    request<string[] | TopicConfig[]>(`/core/topics${full ? "?full=true" : ""}`),
  topic: (topic: string) => request<TopicConfig>(`/core/topics/${encodeURIComponent(topic)}`),
  putTopic: (topic: string, body: TopicConfig) =>
    request<TopicConfig>(`/core/topics/${encodeURIComponent(topic)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteTopic: (topic: string) =>
    request<void>(`/core/topics/${encodeURIComponent(topic)}`, { method: "DELETE" }),
  route: (topic: string, severity: string) =>
    request<Route>(
      `/core/topics/${encodeURIComponent(topic)}/routes/${encodeURIComponent(severity)}`,
    ),
  putRoute: (topic: string, severity: string, body: Route) =>
    request<Route>(
      `/core/topics/${encodeURIComponent(topic)}/routes/${encodeURIComponent(severity)}`,
      { method: "PUT", body: JSON.stringify(body) },
    ),
  deleteRoute: (topic: string, severity: string) =>
    request<void>(
      `/core/topics/${encodeURIComponent(topic)}/routes/${encodeURIComponent(severity)}`,
      { method: "DELETE" },
    ),
  kinds: () => request<KindInfo[]>("/core/kinds"),
  kind: (kind: string) => request<KindInfo>(`/core/kinds/${encodeURIComponent(kind)}`),
  kindSettings: (kind: string) => request<KindSettings>(`/core/kinds/${encodeURIComponent(kind)}/settings`),
  putKindSettings: (kind: string, body: { settings: Record<string, unknown>; secrets?: Record<string, string> }) =>
    request<KindSettings>(`/core/kinds/${encodeURIComponent(kind)}/settings`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  kindAction: (kind: string, name: string) =>
    request<ActionResult>(`/core/kinds/${encodeURIComponent(kind)}/actions/${encodeURIComponent(name)}`, {
      method: "POST",
    }),
  rows: (table: RowTable, kind?: string) =>
    request<KindRow[]>(`/core/${table}${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`),
  targets: (kind?: string) => request<KindRow[]>(`/core/targets${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`),
  sources: (kind?: string) => request<KindRow[]>(`/core/sources${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`),
  ackSources: (kind?: string) =>
    request<KindRow[]>(`/core/ack-sources${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`),
  createRow: (table: RowTable, body: Record<string, unknown>) =>
    request<KindRow>(`/core/${table}`, { method: "POST", body: JSON.stringify(body) }),
  putRow: (table: RowTable, id: number, body: Record<string, unknown>) =>
    request<KindRow>(`/core/${table}/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteRow: (table: RowTable, id: number) => request<void>(`/core/${table}/${id}`, { method: "DELETE" }),
  rowAction: (table: RowTable, id: number, name: string) =>
    request<ActionResult>(`/core/${table}/${id}/actions/${encodeURIComponent(name)}`, { method: "POST" }),
  cases: (topic?: string) => request<CaseSummary[]>(`/core/cases${qs({ topic })}`),
  case: (id: number) => request<CaseDetail>(`/core/cases/${id}`),
  ackCase: (id: number, body: { adapter: string; target: string; actor?: string }) =>
    request<{ status: string }>(`/core/cases/${id}/ack`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  resolveCase: (id: number, body: { actor?: string }) =>
    request<{ status: string }>(`/core/cases/${id}/resolve`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  scheduled: (params?: { case_id?: number; target?: string }) =>
    request<ScheduledMessage[]>(`/core/scheduled${qs(params ?? {})}`),
  held: (target?: string) => request<HeldMessage[]>(`/core/held${qs({ target })}`),
  outbox: () => request<OutboxEntry[]>("/core/outbox"),
  inputLogs: (params: { after_id?: number; limit?: number; since?: string; until?: string }) =>
    request<InputLogEntry[]>(`/core/logs/input${qs(params)}`),
  outputLogs: (params: {
    after_id?: number;
    limit?: number;
    since?: string;
    until?: string;
    case_id?: number;
    target?: string;
    result?: string;
  }) => request<OutputLogEntry[]>(`/core/logs/output${qs(params)}`),
  pruneLogs: () => request<PrunePassResult>("/core/logs/prune", { method: "POST" }),
};
