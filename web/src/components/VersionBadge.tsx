import type { KlaxoffVersionStatus, VersionInfo } from "../api/types";
import { FieldTooltip } from "./FieldLabel";

export function VersionBadge({
  klaxui,
  klaxoff,
  compact = false,
}: {
  klaxui?: VersionInfo;
  klaxoff?: KlaxoffVersionStatus;
  compact?: boolean;
}) {
  const uiVersion = klaxui?.version || "…";
  const state = klaxoff?.state ?? "unavailable";
  const range = klaxoff?.supported_range || ">=0.1.0 <0.2.0";
  let klaxoffLine = "(Klaxoff unavailable)";
  let tone = "text-mute";
  let tip = "";
  if (state === "in_range" && klaxoff?.version) {
    klaxoffLine = `(Klaxoff ${klaxoff.version})`;
  } else if (state === "out_of_range" && klaxoff?.version) {
    klaxoffLine = `(Klaxoff ${klaxoff.version})`;
    tone = "text-warning";
    tip = `This Klaxoff version is outside the supported range ${range}.`;
  } else if (state === "dev" && klaxoff?.version) {
    klaxoffLine = `(Klaxoff ${klaxoff.version})`;
    tip = "Compatibility isn't checked for dev builds.";
  }

  return (
    <div className={`min-w-0 ${compact ? "text-[10px]" : "text-xs"} leading-snug`}>
      <div className="break-all text-mute">klaxUI {uiVersion}</div>
      <div className={`flex min-w-0 items-start gap-1 ${tone}`}>
        <span className="break-all">{klaxoffLine}</span>
        {tip ? <FieldTooltip compact label="Klaxoff compatibility" text={tip} /> : null}
      </div>
    </div>
  );
}
