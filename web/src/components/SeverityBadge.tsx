const styles: Record<string, string> = {
  info: "bg-info/15 text-info border-info/30",
  warning: "bg-warning/15 text-warning border-warning/30",
  error: "bg-danger/15 text-danger border-danger/30",
  critical: "bg-critical/15 text-critical border-critical/30",
};

export function SeverityBadge({ severity }: { severity: string }) {
  const cls = styles[severity] ?? "bg-raised text-mute border-line";
  return (
    <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium uppercase tracking-wide ${cls}`}>
      {severity}
    </span>
  );
}
