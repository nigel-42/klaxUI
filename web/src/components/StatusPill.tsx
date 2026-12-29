import type { ConnectionStatus } from "../hooks/useLiveState";

const labels: Record<ConnectionStatus, string> = {
  connecting: "Connecting",
  live: "Live",
  reconnecting: "Reconnecting",
  offline: "Offline",
};

const colors: Record<ConnectionStatus, string> = {
  connecting: "bg-warning",
  live: "bg-mint",
  reconnecting: "bg-warning",
  offline: "bg-critical",
};

export function StatusPill({ status }: { status: ConnectionStatus }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-raised px-2.5 py-1 text-xs text-mute">
      <span className={`h-2 w-2 rounded-full ${colors[status]}`} />
      {labels[status]}
    </span>
  );
}
