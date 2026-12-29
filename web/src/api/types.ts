export type Severity = "info" | "warning" | "error" | "critical";

export interface ApiErrorBody {
  error: string;
}

export interface LogPruner {
  running: boolean;
  dead: boolean;
  failures: number;
  last_run: string;
  last_error: string;
}

export interface Health {
  status: "ok" | "degraded" | string;
  log_pruner: LogPruner;
}

export interface CaseSummary {
  id: number;
  source: string;
  subject: string;
  topic: string;
  severity: string;
  escalation_level: number;
  next_escalation_at: string;
  started_at: string;
  notice_id: string;
  time: string;
  received_at: string;
  title: string;
  body: string;
}

export interface CaseAck {
  case_id: number;
  adapter: string;
  target: string;
  acked_at: string;
}

export interface ScheduledMessage {
  id: number;
  case_id: number;
  due_at: string;
  resolution_notice: boolean;
  adapter: string;
  target: string;
  notice_id: string;
  source: string;
  subject: string;
  topic: string;
  severity: string;
  time: string;
  received_at: string;
  title: string;
  body: string;
  kind: string;
}

export interface HeldMessage {
  id: number;
  case_id: number;
  adapter: string;
  target: string;
  window_ends_at: string;
  held_at: string;
  resolution_notice: boolean;
  notice_id: string;
  source: string;
  subject: string;
  topic: string;
  severity: string;
  title: string;
  body: string;
  kind: string;
}

export interface OutboxEntry {
  id: number;
  case_id: number;
  next_attempt_at: string;
  resolution_notice: boolean;
  adapter: string;
  target: string;
  first_attempt_at: string;
  attempt_count: number;
  notice_id: string;
  source: string;
  subject: string;
  topic: string;
  severity: string;
  title: string;
  body: string;
  kind: string;
}

export interface CaseDetail extends CaseSummary {
  acks: CaseAck[];
  scheduled: ScheduledMessage[];
  held: HeldMessage[];
}

export interface AdapterStatus {
  direction: string;
  name: string;
  dead: boolean;
  failures: number;
  backoff: string;
}

export interface Target {
  adapter: string;
  name: string;
  consolidation_quantity: number | null;
  consolidation_period_seconds: number | null;
  dead: boolean;
}

export interface NamedAdapter {
  adapter: string;
  name: string;
}

export interface MuteRule {
  days?: string[];
  start?: string;
  end?: string;
  date?: string;
  from?: string;
  until?: string;
}

export interface LevelTarget {
  adapter: string;
  target: string;
  repeat_seconds: number | null;
  resolution_notice: boolean;
  consolidation_quantity: number | null;
  consolidation_period_seconds: number | null;
  mutes: MuteRule[];
}

export interface EscalationLevel {
  level: number;
  duration_seconds: number | null;
  skip_cross_topic: boolean;
  ack_timeout_seconds: number;
  ack_sources: string[];
  targets: LevelTarget[];
}

export interface Route {
  topic?: string;
  severity: string;
  one_time: boolean;
  levels: EscalationLevel[];
}

export interface TopicConfig {
  topic: string;
  routes: Route[];
}

export interface Settings {
  timezone: string;
  message_log_max_days: number;
  message_log_max_size: number;
  message_log_prune_interval_seconds: number;
  action_token_max_per_target: number | null;
  action_token_ttl: string | null;
}

export interface SettingsPatch {
  timezone?: string;
  message_log_max_days?: number;
  message_log_max_size?: number;
  message_log_prune_interval_seconds?: number;
  action_token_max_per_target?: number;
  action_token_ttl?: string;
}

export interface LaunchConfig {
  influent_plugins: string[];
  effluent_plugins: string[];
  database_path: string;
  log_level: string;
  supervision_health_poll_interval: string;
  supervision_health_failure_threshold: number;
  supervision_restart_backoff_initial: string;
  supervision_restart_backoff_max: string;
  supervision_dead_after_failures: number;
  send_concurrency_cap: number;
  api_listen: string;
  api_token_configured: boolean;
  influent_config: Record<string, unknown>;
  effluent_config: Record<string, unknown>;
}

export interface InputLogEntry {
  id: number;
  received_at: string;
  payload: string;
}

export interface OutputLogEntry {
  id: number;
  recorded_at: string;
  case_id: number;
  target: string;
  escalation_level: number;
  result: string;
  receipt: string;
}

export interface PrunePassResult {
  input_error: string;
  output_error: string;
  token_error: string;
}

export interface SlogTargetConfig {
  output: string;
  format: string;
  limit?: number;
}

export interface SlogConfig {
  backoff: string;
  backoff_max: string;
  give_up_after: string;
  dead_after_consecutive_failures: number;
  targets: Record<string, SlogTargetConfig>;
}

export interface RedactedKey {
  id: string;
  sources: string[];
}

export interface CreatedKey {
  id: string;
  key?: string;
  sources: string[];
}

export interface HTTPAdapterConfig {
  listen: string;
  keys: RedactedKey[];
}

export interface HTTPAckAdapterConfig extends HTTPAdapterConfig {
  ack_sources: Record<string, { base_url: string }>;
}

export interface VersionInfo {
  version: string;
  commit: string;
  build_time: string;
}

export interface KlaxoffVersionStatus {
  version?: string;
  commit?: string;
  build_time?: string;
  state: "in_range" | "out_of_range" | "unavailable" | "dev" | string;
  supported_range: string;
}

export interface LiveSnapshot {
  type: string;
  fetched_at: string;
  health: Health | null;
  cases: CaseSummary[] | null;
  adapters: AdapterStatus[] | null;
  scheduled: ScheduledMessage[] | null;
  held: HeldMessage[] | null;
  outbox: OutboxEntry[] | null;
  errors?: Record<string, string>;
  klaxui?: VersionInfo;
  klaxoff?: KlaxoffVersionStatus;
}

export const SEVERITIES: Severity[] = ["info", "warning", "error", "critical"];
