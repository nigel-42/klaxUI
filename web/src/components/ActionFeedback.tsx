import { useEffect, useState } from "react";
import { Modal } from "./Modal";

export function ActionFeedback({
  toast,
  failure,
  rotatedKey,
  onDismissFailure,
  onCloseKey,
}: {
  toast: string;
  failure: string;
  rotatedKey: string;
  onDismissFailure: () => void;
  onCloseKey: () => void;
}) {
  const [visible, setVisible] = useState(toast);
  useEffect(() => {
    setVisible(toast);
    if (!toast) return;
    const timer = window.setTimeout(() => setVisible(""), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <>
      {visible ? (
        <div className="fixed bottom-24 right-4 z-50 rounded bg-mint px-3 py-2 text-sm text-canvas md:bottom-4" role="status">
          {visible}
        </div>
      ) : null}
      {failure ? (
        <div className="rounded border border-critical/40 bg-critical/10 p-3 text-sm text-critical" role="alert">
          <div className="flex items-start justify-between gap-3">
            <p>{failure}</p>
            <button className="text-xs" onClick={onDismissFailure}>
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
      {rotatedKey ? (
        <Modal title="New API key" onClose={onCloseKey}>
          <p className="text-sm text-warning">This key is shown once and cannot be shown again.</p>
          <code className="mt-3 block break-all rounded border border-line bg-raised p-3 text-sm">{rotatedKey}</code>
          <button
            className="mt-3 rounded bg-mint px-3 py-2 text-sm font-medium text-canvas"
            onClick={() => void navigator.clipboard?.writeText(rotatedKey)}
          >
            Copy
          </button>
        </Modal>
      ) : null}
    </>
  );
}

export const CONFIRM_ACTIONS = new Set(["rotate_key", "revoke_links", "restart", "prune_now"]);

export function confirmAction(name: string, label: string): boolean {
  if (!CONFIRM_ACTIONS.has(name)) return true;
  return window.confirm(`${label}?`);
}
