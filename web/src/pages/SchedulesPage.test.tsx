import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SchedulesPage, rowIdForTarget } from "./SchedulesPage";

const apiMock = vi.hoisted(() => ({
  topics: vi.fn(),
  targets: vi.fn(),
  ackSources: vi.fn(),
  putRoute: vi.fn(),
}));

vi.mock("../api/client", async () => {
  const actual = await vi.importActual<typeof import("../api/client")>("../api/client");
  return { ...actual, api: apiMock };
});

const targets = [
  { id: 2, kind: "ntfy", name: "phone", enabled: true, created_at: "", updated_at: "", settings_version: 1, settings: {}, secrets: {} },
];
const acks = [
  { id: 4, kind: "http-ack", name: "ops", enabled: true, created_at: "", updated_at: "", settings_version: 1, settings: {}, secrets: {} },
];

describe("schedule pickers", () => {
  beforeEach(() => {
    apiMock.topics.mockResolvedValue([
      {
        topic: "ops",
        routes: [
          {
            severity: "critical",
            one_time: false,
            levels: [
              {
                level: 0,
                duration_seconds: null,
                skip_cross_topic: false,
                ack_timeout_seconds: 0,
                ack_sources: ["http-ack/ops"],
                targets: [
                  {
                    adapter: "ntfy",
                    target: "phone",
                    repeat_seconds: 30,
                    resolution_notice: false,
                    consolidation_quantity: null,
                    consolidation_period_seconds: null,
                    mutes: [],
                  },
                ],
              },
            ],
          },
        ],
      },
    ]);
    apiMock.targets.mockResolvedValue(targets);
    apiMock.ackSources.mockResolvedValue(acks);
    apiMock.putRoute.mockImplementation(async (_topic: string, _severity: string, body: unknown) => body);
  });

  it("labels pickers as kind/name and resolves the saved row to its numeric id", async () => {
    render(
      <MemoryRouter>
        <SchedulesPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole("option", { name: "ntfy/phone" })).toBeInTheDocument();
    expect(screen.getByText("http-ack/ops")).toBeInTheDocument();
    expect(rowIdForTarget(targets, "ntfy", "phone")).toBe(2);
    expect(rowIdForTarget(acks, "http-ack", "ops")).toBe(4);
  });
});
