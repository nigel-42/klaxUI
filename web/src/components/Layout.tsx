import { useEffect, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import type { LiveSnapshot } from "../api/types";
import type { ConnectionStatus } from "../hooks/useLiveState";
import { StatusPill } from "./StatusPill";
import { VersionBadge } from "./VersionBadge";

export const NAV_LINKS = [
  { to: "/", label: "Cases", short: "Cases" },
  { to: "/schedules", label: "Schedules", short: "Routes" },
  { to: "/targets", label: "Targets", short: "Targets" },
  { to: "/sources", label: "Sources", short: "Sources" },
  { to: "/ack-sources", label: "Ack Sources", short: "Acks" },
  { to: "/kinds", label: "Kinds", short: "Kinds" },
  { to: "/config", label: "Config & Logs", short: "More" },
];

const links = NAV_LINKS;

export function Layout({
  status,
  snapshot,
  children,
}: {
  status: ConnectionStatus;
  snapshot: LiveSnapshot | null;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-panel md:flex md:flex-col ${
          collapsed ? "w-16" : "w-56"
        }`}
      >
        <div className="flex items-center justify-between px-3 py-4">
          {!collapsed && (
            <div>
              <div className="text-sm font-semibold tracking-wide">klaxUI</div>
              <div className="text-xs text-mute">Klaxoff console</div>
            </div>
          )}
          <button
            className="rounded border border-line px-2 py-1 text-xs text-mute hover:bg-raised"
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? "»" : "«"}
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-2">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) =>
                `rounded px-3 py-2 text-sm ${
                  isActive ? "bg-mint/15 text-mint" : "text-mute hover:bg-raised hover:text-ink"
                }`
              }
            >
              {collapsed ? link.short.slice(0, 1) : link.label}
            </NavLink>
          ))}
        </nav>
        {!collapsed && (
          <div className="border-t border-line px-3 py-3">
            <VersionBadge klaxui={snapshot?.klaxui} klaxoff={snapshot?.klaxoff} />
          </div>
        )}
      </aside>

      <div className={`pb-20 md:pb-0 ${collapsed ? "md:pl-16" : "md:pl-56"}`}>
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-canvas/90 px-4 py-3 backdrop-blur">
          <div className="min-w-0 md:hidden">
            <div className="text-sm font-semibold">klaxUI</div>
            <VersionBadge compact klaxui={snapshot?.klaxui} klaxoff={snapshot?.klaxoff} />
          </div>
          {collapsed && (
            <div className="hidden min-w-0 md:block">
              <VersionBadge klaxui={snapshot?.klaxui} klaxoff={snapshot?.klaxoff} />
            </div>
          )}
          {!collapsed && <div className="hidden md:block" aria-hidden="true" />}
          <StatusPill status={status} />
        </header>
        <main className="px-4 py-4">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-panel md:hidden">
        {links.slice(0, 4).map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === "/"}
            className={({ isActive }) =>
              `min-h-11 px-1 py-3 text-center text-xs ${isActive ? "text-mint" : "text-mute"}`
            }
          >
            {link.short}
          </NavLink>
        ))}
        <button className="min-h-11 px-1 py-3 text-center text-xs text-mute" onClick={() => setDrawer(true)}>
          More
        </button>
      </nav>

      {drawer && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl border border-line bg-panel p-4">
            <div className="mb-3 text-sm font-semibold">More screens</div>
            <div className="grid gap-2">
              {links.slice(4).map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onClick={() => setDrawer(false)}
                  className="rounded border border-line px-3 py-3 text-sm"
                >
                  {link.label}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
