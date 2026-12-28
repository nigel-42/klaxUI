import type {
  AdapterStatus,
  CaseDetail,
  CaseSummary,
  CreatedKey,
  Health,
  HeldMessage,
  HTTPAckAdapterConfig,
  HTTPAdapterConfig,
  InputLogEntry,
  LaunchConfig,
  NamedAdapter,
  OutboxEntry,
  OutputLogEntry,
  PrunePassResult,
  RedactedKey,
  Route,
  ScheduledMessage,
  Settings,
  SettingsPatch,
  SlogConfig,
  SlogTargetConfig,
  Target,
  TopicConfig,
} from "./types";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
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
    const message =
      data && typeof data === "object" && "error" in data
        ? String((data as { error: string }).error)
        : `request failed (${res.status})`;
    throw new ApiError(res.status, message);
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
  targets: () => request<Target[]>("/core/targets"),
  putConsolidation: (
    adapter: string,
    target: string,
    body: { consolidation_quantity: number | null; consolidation_period_seconds: number | null },
  ) =>
    request<Target>(
      `/core/targets/${encodeURIComponent(adapter)}/${encodeURIComponent(target)}/consolidation`,
      { method: "PUT", body: JSON.stringify(body) },
    ),
  restartTarget: (adapter: string, target: string) =>
    request<{ status: string }>(
      `/core/targets/${encodeURIComponent(adapter)}/${encodeURIComponent(target)}/restart`,
      { method: "POST" },
    ),
  sources: () => request<NamedAdapter[]>("/core/sources"),
  ackSources: () => request<NamedAdapter[]>("/core/ack-sources"),
  adapters: () => request<AdapterStatus[]>("/core/adapters"),
  restartAdapter: (direction: string, name: string) =>
    request<{ status: string }>(
      `/core/adapters/${encodeURIComponent(direction)}/${encodeURIComponent(name)}/restart`,
      { method: "POST" },
    ),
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
  slogConfig: () => request<SlogConfig>("/effluent/slog/config"),
  slogTargets: () => request<Record<string, SlogTargetConfig>>("/effluent/slog/targets"),
  putSlogTarget: (name: string, body: SlogTargetConfig) =>
    request<SlogTargetConfig>(`/effluent/slog/targets/${encodeURIComponent(name)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  deleteSlogTarget: (name: string) =>
    request<void>(`/effluent/slog/targets/${encodeURIComponent(name)}`, { method: "DELETE" }),
  httpConfig: (adapter: "http" | "http-ack") =>
    request<HTTPAdapterConfig | HTTPAckAdapterConfig>(`/influent/${adapter}/config`),
  keys: (adapter: "http" | "http-ack") => request<RedactedKey[]>(`/influent/${adapter}/keys`),
  createKey: (
    adapter: "http" | "http-ack",
    body: { id?: string; key?: string; sources: string[] },
  ) =>
    request<CreatedKey>(`/influent/${adapter}/keys`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  patchKey: (
    adapter: "http" | "http-ack",
    id: string,
    body: { sources?: string[]; key?: string },
  ) =>
    request<RedactedKey>(`/influent/${adapter}/keys/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteKey: (adapter: "http" | "http-ack", id: string) =>
    request<void>(`/influent/${adapter}/keys/${encodeURIComponent(id)}`, { method: "DELETE" }),
  httpAckSources: () =>
    request<Record<string, { base_url: string }>>("/influent/http-ack/ack-sources"),
  putHttpAckSource: (name: string, body: { base_url: string }) =>
    request<Record<string, { base_url: string }>>(
      `/influent/http-ack/ack-sources/${encodeURIComponent(name)}`,
      { method: "PUT", body: JSON.stringify(body) },
    ),
  deleteHttpAckSource: (name: string) =>
    request<void>(`/influent/http-ack/ack-sources/${encodeURIComponent(name)}`, {
      method: "DELETE",
    }),
};
