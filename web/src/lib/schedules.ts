/** Percent-encode a query value, including dots in hierarchical topic names. */
function encodeQueryValue(value: string): string {
  return encodeURIComponent(value).replace(/\./g, "%2E");
}

/** Build a Schedules URL. Query values are encoded, including dotted topic names. */
export function scheduleHref(topic: string, severity?: string): string {
  const parts = [`topic=${encodeQueryValue(topic)}`];
  if (severity) {
    parts.push(`severity=${encodeQueryValue(severity)}`);
  }
  return `/schedules?${parts.join("&")}`;
}

export function scheduleRouteId(severity: string): string {
  return `schedule-route-${severity}`;
}
