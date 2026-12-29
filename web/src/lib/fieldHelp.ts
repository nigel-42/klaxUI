export interface FieldHelp {
  label: string;
  help?: string;
}

/** Human-readable labels and optional help, keyed by Klaxoff API field name. */
export const FIELD_HELP: Record<string, FieldHelp> = {
  topic: {
    label: "Topic",
    help: "Dotted topic name that selects which schedule handles a notice.",
  },
  severity: {
    label: "Severity",
    help: "One of info, warning, error, or critical. Each topic can have a route per severity.",
  },
  one_time: {
    label: "One-time",
    help: "Send once when the case opens or changes. Repeat intervals are ignored, and ack or resolve actions are not attached.",
  },
  level: {
    label: "Escalation level",
    help: "Level number from 0 to 255. Every route must include level 0.",
  },
  duration_seconds: {
    label: "Wait before escalating (seconds)",
    help: "How long this level stays active, counted from case open or from when the previous level ended. Leave blank for no further escalation.",
  },
  skip_cross_topic: {
    label: "Skip cross-topic consolidation",
    help: "Ignore the target's cross-topic density limit on this level and use only this schedule's own consolidation rule, if any.",
  },
  ack_timeout_seconds: {
    label: "Ack timeout (seconds)",
    help: "How long an ack silences repeats for a target on this level. 0 disables acks on this level.",
  },
  ack_sources: {
    label: "Ack sources",
    help: "Ack sources whose action links are attached to messages on this level.",
  },
  target: {
    label: "Target",
    help: "Published effluent destination, written as adapter/name.",
  },
  repeat_seconds: {
    label: "Repeat interval (seconds)",
    help: "How often this target is notified again while the case stays on this level. Required unless the route is one-time.",
  },
  resolution_notice: {
    label: "Send resolution notice",
    help: "When the case closes, also notify this target. A mute still blocks that notice; an ack does not.",
  },
  consolidate_messages: {
    label: "Consolidate messages",
    help: "Hold extra messages for this target and send a digest when the window fills or ends.",
  },
  consolidation_quantity: {
    label: "Messages per window",
    help: "Maximum messages allowed in one consolidation window before later messages are held for a digest.",
  },
  consolidation_period_seconds: {
    label: "Window length (seconds)",
    help: "Length of the consolidation window, starting with the first message under this rule.",
  },
  days: {
    label: "Mute days",
    help: "Comma-separated weekdays such as sat,sun. Leave blank for any day.",
  },
  start: {
    label: "Mute start time",
    help: "Local start time, HH:MM. A start later than the end crosses midnight.",
  },
  end: {
    label: "Mute end time",
    help: "Local end time, HH:MM. Leave blank with start for an open-ended window.",
  },
  date: {
    label: "Mute date",
    help: "Calendar date as MM-DD, for example 12-25.",
  },
  from: {
    label: "Mute from",
    help: "Start of a mute period, as a local date-time.",
  },
  until: {
    label: "Mute until",
    help: "End of a mute period, as a local date-time.",
  },
  severitydecrease: {
    label: "Severity decrease",
    help: "Incoming notice flag. When set, a lower severity can downgrade an open case. It is not a schedule field and is not delivered.",
  },
  output: {
    label: "Output",
    help: "slog destination: stdout, stderr, or a file path.",
  },
  format: {
    label: "Format",
    help: "slog record format: text or json.",
  },
  limit: {
    label: "File size limit (bytes)",
    help: "For file targets only. Oldest complete records are dropped until the file is within this size. Default is 32768.",
  },
  backoff: {
    label: "Retry backoff",
    help: "Initial wait before retrying a failed slog send. Later retries double until the maximum.",
  },
  backoff_max: {
    label: "Maximum retry backoff",
    help: "Longest wait between slog send retries.",
  },
  give_up_after: {
    label: "Give up after",
    help: "How long slog keeps retrying a delivery from the first attempt.",
  },
  dead_after_consecutive_failures: {
    label: "Dead after consecutive failures",
    help: "Mark the slog target dead after this many consecutive send failures.",
  },
  id: {
    label: "ID",
  },
  sources: {
    label: "Allowed sources",
    help: "Source names this key may submit notices for.",
  },
  name: {
    label: "Name",
  },
  base_url: {
    label: "Ack base URL",
    help: "Base URL of the http-ack source that receives ack and resolve actions.",
  },
  source: {
    label: "Source",
    help: "Influent source name that opened the case.",
  },
  subject: {
    label: "Subject",
    help: "Stable subject that identifies the case together with the source.",
  },
  started_at: {
    label: "Started",
  },
  next_escalation_at: {
    label: "Next escalation",
    help: "When this case moves to the next escalation level, if another level exists.",
  },
  escalation_level: {
    label: "Escalation level",
  },
  direction: {
    label: "Direction",
    help: "influent adapters receive notices; effluent adapters deliver them.",
  },
  dead: {
    label: "Dead",
    help: "The supervisor stopped restarting this adapter or target after repeated failures.",
  },
  failures: {
    label: "Failures",
    help: "Consecutive health or send failures counted by the supervisor.",
  },
  timezone: {
    label: "Timezone",
    help: "IANA timezone used when evaluating mute windows.",
  },
  message_log_max_days: {
    label: "Log retention (days)",
    help: "Delete input and output log rows older than this many days. 0 wipes that log on every prune.",
  },
  message_log_max_size: {
    label: "Log size limit (bytes)",
    help: "Keep each message log at or under this size. 0 wipes that log on every prune.",
  },
  message_log_prune_interval_seconds: {
    label: "Prune interval (seconds)",
    help: "How often the log pruner runs. Must be at least 1.",
  },
  action_token_max_per_target: {
    label: "Action tokens per target",
    help: "Count mode: keep at most this many ack/resolve tokens per target. 0 stores the default of 10.",
  },
  action_token_ttl: {
    label: "Action token lifetime",
    help: "TTL mode: how long an ack or resolve token stays valid, as a duration such as 1h.",
  },
  action_token_mode: {
    label: "Action token retention",
    help: "Keep tokens by count per target, or by lifetime. The two modes cannot both be set.",
  },
  influent_plugins: { label: "Influent plugins" },
  effluent_plugins: { label: "Effluent plugins" },
  database_path: { label: "Database path" },
  log_level: { label: "Log level" },
  supervision_health_poll_interval: {
    label: "Health poll interval",
    help: "How often the supervisor checks adapter health.",
  },
  supervision_health_failure_threshold: {
    label: "Health failure threshold",
    help: "Failed health checks before the supervisor treats an adapter as unhealthy.",
  },
  supervision_restart_backoff_initial: {
    label: "Restart backoff",
    help: "Initial wait before restarting a failed adapter.",
  },
  supervision_restart_backoff_max: {
    label: "Maximum restart backoff",
  },
  supervision_dead_after_failures: {
    label: "Dead after failures",
    help: "Stop restarting an adapter after this many consecutive failed runs.",
  },
  send_concurrency_cap: {
    label: "Send concurrency cap",
    help: "Maximum outbound deliveries in flight at once.",
  },
  api_listen: { label: "API listen address" },
  api_token_configured: {
    label: "API token configured",
    help: "Whether Klaxoff requires a bearer token. The token itself is never shown.",
  },
  influent_config: { label: "Influent config" },
  effluent_config: { label: "Effluent config" },
  case_id: { label: "Case" },
  due_at: { label: "Due" },
  kind: {
    label: "Kind",
    help: "Delivery kind: notice, resolution notice, or digest.",
  },
  held_at: { label: "Held at" },
  window_ends_at: {
    label: "Window ends",
    help: "When the consolidation window ends and a digest or leftover message is sent.",
  },
  next_attempt_at: { label: "Next attempt" },
  attempt_count: { label: "Attempts" },
  after_id: {
    label: "After ID",
    help: "Only include log rows with an ID greater than this value.",
  },
  since: {
    label: "Since",
    help: "Only include rows at or after this RFC3339 time.",
  },
  log_limit: {
    label: "Row limit",
    help: "Maximum log rows to load for this page. The API accepts 1 to 1000.",
  },
  log_until: {
    label: "Until",
    help: "Only include rows at or before this RFC3339 time.",
  },
  recorded_at: { label: "Recorded" },
  received_at: { label: "Received" },
  result: {
    label: "Result",
    help: "Send result, such as sent, failed, or dropped by a mute.",
  },
};

export function fieldLabel(field: string): string {
  return FIELD_HELP[field]?.label ?? field;
}

export function fieldHelp(field: string): string | undefined {
  return FIELD_HELP[field]?.help;
}
