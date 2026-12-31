import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RowMenu } from "./RowMenu";

describe("RowMenu", () => {
  it("hides the trigger when there are no actions", () => {
    render(<RowMenu label="More actions for phone" actions={[]} onSelect={() => undefined} />);
    expect(screen.queryByRole("button", { name: "More actions for phone" })).not.toBeInTheDocument();
  });

  it("opens a portal menu, supports keyboard, and selects an action", async () => {
    const onSelect = vi.fn();
    render(
      <div style={{ overflow: "hidden", height: 40 }}>
        <RowMenu
          label="More actions for ops-log"
          actions={[
            { name: "prune_now", label: "Prune now" },
            { name: "verify_connection", label: "Verify connection" },
          ]}
          onSelect={onSelect}
        />
      </div>,
    );
    const trigger = screen.getByRole("button", { name: "More actions for ops-log" });
    await userEvent.click(trigger);
    const menu = screen.getByRole("menu", { name: "More actions for ops-log" });
    expect(menu.parentElement).toBe(document.body);
    expect(screen.getByRole("menuitem", { name: "Prune now" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Verify connection" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith({ name: "verify_connection", label: "Verify connection" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes on Escape and restores focus to the trigger", async () => {
    render(
      <RowMenu
        label="More actions for example"
        actions={[{ name: "rotate_key", label: "Rotate key" }]}
        onSelect={() => undefined}
      />,
    );
    const trigger = screen.getByRole("button", { name: "More actions for example" });
    await userEvent.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
