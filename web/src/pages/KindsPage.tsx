import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { KindInfo } from "../api/kinds";
import { ActionFeedback, confirmAction } from "../components/ActionFeedback";
import { SchemaForm } from "../components/SchemaForm";
import { useUnsavedGuard } from "../hooks/useUnsavedGuard";
import {
  initialSecrets,
  initialValues,
  placeServerErrors,
  serializeSecrets,
  serializeSettings,
  validateDraft,
  type FormDraft,
} from "../lib/schemaForm";

export function KindsPage() {
  const [kinds, setKinds] = useState<KindInfo[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");

  const load = async () => {
    const list = await api.kinds();
    setKinds(list);
    setSelected((current) => current || list[0]?.name || "");
  };

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "load failed"));
  }, []);

  const kind = kinds.find((item) => item.name === selected);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Kinds</h1>
        <p className="text-sm text-mute">Status, settings, and restart for each registered kind</p>
      </div>
      {error && <p className="text-sm text-critical">{error}</p>}
      <ActionFeedback
        toast={notice}
        failure={failure}
        rotatedKey=""
        onDismissFailure={() => setFailure("")}
        onCloseKey={() => undefined}
      />
      <div className="grid gap-3">
        {kinds.map((item) => (
          <article key={item.name} className="rounded-xl border border-line bg-panel p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button className="text-left" onClick={() => setSelected(item.name)}>
                <div className="font-medium">{item.label}</div>
                <div className="text-xs text-mute">{item.description}</div>
              </button>
              <div className="text-right">
                <div className={`text-sm ${item.status.state === "failed" ? "text-critical" : "text-mint"}`}>
                  {item.status.state}
                </div>
                {item.status.last_error ? <div className="text-xs text-critical">{item.status.last_error}</div> : null}
              </div>
              <button
                className="rounded border border-line px-3 py-2 text-sm"
                onClick={async () => {
                  if (!confirmAction("restart", "Restart")) return;
                  try {
                    const result = await api.kindAction(item.name, "restart");
                    if (!result.ok) {
                      setFailure(result.message || "restart failed");
                      return;
                    }
                    setNotice(result.message);
                    setFailure("");
                    await load();
                  } catch (err) {
                    setFailure(err instanceof Error ? err.message : "restart failed");
                  }
                }}
              >
                Restart
              </button>
            </div>
          </article>
        ))}
      </div>
      {kind && <KindSettingsEditor kind={kind} onError={setError} onNotice={setNotice} />}
    </div>
  );
}

function KindSettingsEditor({
  kind,
  onError,
  onNotice,
}: {
  kind: KindInfo;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}) {
  const [draft, setDraft] = useState<FormDraft | null>(null);
  const [baseline, setBaseline] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string[]>([]);
  const [secretStates, setSecretStates] = useState<Record<string, { set: boolean }>>({});

  useEffect(() => {
    api
      .kindSettings(kind.name)
      .then((stored) => {
        const next: FormDraft = {
          name: kind.name,
          enabled: true,
          kind: kind.name,
          values: initialValues(kind.settings_schema, stored.settings),
          secrets: initialSecrets(kind.settings_schema, "edit", stored.secrets),
        };
        setDraft(next);
        setBaseline(JSON.stringify(next));
        setSecretStates(stored.secrets);
        setErrors({});
        setBanner([]);
      })
      .catch((err: unknown) => onError(err instanceof Error ? err.message : "settings load failed"));
  }, [kind, onError]);

  useUnsavedGuard(Boolean(draft && JSON.stringify(draft) !== baseline));

  if (!draft) return <p className="text-sm text-mute">Loading settings…</p>;

  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <h2 className="mb-3 font-semibold">{kind.label} settings</h2>
      <SchemaForm
        schema={kind.settings_schema}
        draft={draft}
        mode="settings"
        errors={errors}
        banner={banner}
        secretStates={secretStates}
        onChange={setDraft}
      />
      <button
        className="mt-4 rounded bg-mint px-3 py-2 text-sm font-medium text-canvas"
        onClick={async () => {
          const clientErrors = validateDraft(kind.settings_schema, draft, false);
          if (Object.keys(clientErrors).length) {
            setErrors(clientErrors);
            return;
          }
          try {
            const saved = await api.putKindSettings(kind.name, {
              settings: serializeSettings(kind.settings_schema, draft.values),
              secrets: serializeSecrets(kind.settings_schema, draft.secrets),
            });
            const next: FormDraft = {
              ...draft,
              values: initialValues(kind.settings_schema, saved.settings),
              secrets: initialSecrets(kind.settings_schema, "edit", saved.secrets),
            };
            setDraft(next);
            setBaseline(JSON.stringify(next));
            setSecretStates(saved.secrets);
            onNotice("Kind settings saved");
            onError("");
          } catch (err) {
            if (err instanceof ApiError && err.errors.length) {
              const placed = placeServerErrors(err.errors, kind.settings_schema, false);
              setErrors(placed.inline);
              setBanner(placed.banner);
            } else {
              onError(err instanceof Error ? err.message : "save failed");
            }
          }
        }}
      >
        Save settings
      </button>
    </section>
  );
}
