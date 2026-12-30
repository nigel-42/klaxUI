import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Layout, NAV_LINKS } from "./Layout";

describe("navigation", () => {
  it("lists the Klaxoff 0.2 screens in order and drops Adapters", () => {
    expect(NAV_LINKS.map((link) => link.label)).toEqual([
      "Cases",
      "Schedules",
      "Targets",
      "Sources",
      "Ack Sources",
      "Kinds",
      "Config & Logs",
    ]);
    render(
      <MemoryRouter>
        <Layout status="live" snapshot={null}>
          <div>Cases screen</div>
        </Layout>
      </MemoryRouter>,
    );
    const sidebar = screen.getAllByRole("navigation")[0];
    const labels = [...sidebar.querySelectorAll("a")].map((link) => link.textContent);
    expect(labels).toEqual(NAV_LINKS.map((link) => link.label));
    expect(screen.queryByText("Adapters")).not.toBeInTheDocument();
    expect(screen.getByText("Cases screen")).toBeInTheDocument();
  });
});
