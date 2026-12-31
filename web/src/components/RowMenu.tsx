import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface RowMenuAction {
  name: string;
  label: string;
}

export function RowMenu({
  label,
  actions,
  onSelect,
}: {
  label: string;
  actions: RowMenuAction[];
  onSelect: (action: RowMenuAction) => void;
}) {
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open || !buttonRef.current || !menuRef.current) return;
    const place = () => {
      if (!buttonRef.current || !menuRef.current) return;
      const button = buttonRef.current.getBoundingClientRect();
      const menu = menuRef.current.getBoundingClientRect();
      const gap = 4;
      const pad = 8;
      const spaceBelow = window.innerHeight - button.bottom - pad;
      const openUp = spaceBelow < menu.height && button.top - pad > spaceBelow;
      let top = openUp ? button.top - gap - menu.height : button.bottom + gap;
      top = Math.max(pad, Math.min(top, window.innerHeight - pad - menu.height));
      let left = button.right - menu.width;
      left = Math.max(pad, Math.min(left, window.innerWidth - pad - menu.width));
      setCoords({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, actions.length]);

  useEffect(() => {
    if (!open) return;
    const first = menuRef.current?.querySelector<HTMLButtonElement>("[role='menuitem']");
    first?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") {
        return;
      }
      const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("[role='menuitem']") ?? []);
      if (!items.length) return;
      event.preventDefault();
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === "Home") items[0]?.focus();
      else if (event.key === "End") items[items.length - 1]?.focus();
      else if (event.key === "ArrowDown") items[(index + 1 + items.length) % items.length]?.focus();
      else items[(index - 1 + items.length) % items.length]?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (actions.length === 0) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="ml-2 rounded border border-line px-2 py-1"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        ⋯
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={label}
            className="fixed z-50 min-w-40 rounded border border-line bg-raised p-2 shadow-lg"
            style={{ top: coords.top, left: coords.left }}
          >
            {actions.map((action) => (
              <button
                key={action.name}
                type="button"
                role="menuitem"
                className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-panel"
                onClick={() => {
                  close();
                  onSelect(action);
                }}
              >
                {action.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
