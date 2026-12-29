import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fieldHelp, fieldLabel } from "../lib/fieldHelp";

export function FieldLabel({
  field,
  htmlFor,
  className = "",
}: {
  field: string;
  htmlFor?: string;
  className?: string;
}) {
  const help = fieldHelp(field);
  const label = fieldLabel(field);
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-xs text-mute">
          {label}
        </label>
      ) : (
        <span className="text-xs text-mute">{label}</span>
      )}
      {help ? <FieldTooltip field={field} text={help} /> : null}
    </span>
  );
}

export function FieldTooltip({
  field,
  text,
  label,
  compact = false,
}: {
  field?: string;
  text: string;
  label?: string;
  compact?: boolean;
}) {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const [shiftLeft, setShiftLeft] = useState(false);
  const [openUp, setOpenUp] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !tip.current) {
      setShiftLeft(false);
      return;
    }
    const rect = tip.current.getBoundingClientRect();
    setShiftLeft(rect.right > window.innerWidth - 8);
    setOpenUp(rect.bottom > window.innerHeight - 8);
  }, [open]);

  return (
    <span ref={root} className="relative inline-flex">
      <button
        type="button"
        className={`inline-flex items-center justify-center rounded-full border border-line text-xs text-mute hover:text-ink ${
          compact ? "min-h-11 min-w-11 md:h-7 md:w-7 md:min-h-0 md:min-w-0" : "min-h-11 min-w-11"
        }`}
        aria-label={`Help for ${label ?? fieldLabel(field ?? "")}`}
        aria-expanded={open}
        aria-controls={tooltipId}
        aria-describedby={open ? tooltipId : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setOpen(false);
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) setOpen(true);
        }}
        onBlur={(event) => {
          if (!root.current?.contains(event.relatedTarget as Node)) setOpen(false);
        }}
        onClick={(event) => {
          event.preventDefault();
          setOpen((value) => !value);
        }}
      >
        ?
      </button>
      {open && (
        <span
          ref={tip}
          id={tooltipId}
          role="tooltip"
          className={`absolute z-30 w-56 max-w-[calc(100vw-2rem)] rounded border border-line bg-raised p-2 text-left text-xs text-ink shadow-lg ${
            openUp ? "bottom-full mb-1" : "top-full mt-1"
          } ${shiftLeft ? "right-0" : "left-0"}`}
        >
          {text}
        </span>
      )}
    </span>
  );
}

export function LabeledControl({
  field,
  children,
}: {
  field: string;
  children: (describedBy: string | undefined, id: string) => ReactNode;
}) {
  const id = useId();
  const helpId = useId();
  const help = fieldHelp(field);
  return (
    <div className="text-xs text-mute">
      <FieldLabel field={field} htmlFor={id} />
      <div className="mt-1">{children(help ? helpId : undefined, id)}</div>
      {help ? (
        <span id={helpId} className="sr-only">
          {help}
        </span>
      ) : null}
    </div>
  );
}
