import { render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { RaffleEntries } from "@/components/events/views";
import { PackRoot } from "@/components/packs/judges-table/root";
import { AdminRoot } from "@/components/theme";
import { holiday2026 } from "@/content/events/holiday-2026";
import type { AdminLiveView } from "@/lib/live";
import { RaffleCard } from "./live-controls";

describe("raffle entries from games (spec 34)", () => {
  test("S34-AC5: the phone says 500 pts = 1 raffle entry, its entries, and the points to the next", () => {
    const { rerender } = render(
      <PackRoot styleRef={holiday2026.style}>
        <RaffleEntries total={680} />
      </PackRoot>,
    );
    const box = within(screen.getByRole("region", { name: "Raffle entries" }));
    expect(box.getByText("500 pts = 1 raffle entry")).toBeInTheDocument();
    expect(box.getByText("Raffle entries: 2")).toBeInTheDocument();
    expect(box.getByText("320 pts to the next")).toBeInTheDocument();
    rerender(
      <PackRoot styleRef={holiday2026.style}>
        <RaffleEntries total={1300} />
      </PackRoot>,
    );
    expect(screen.getByText("Raffle entries: 3")).toBeInTheDocument();
    expect(screen.getByText("200 pts to the next")).toBeInTheDocument();
  });

  test("S34-AC6 S32-AC19: Controls' Raffle section lists the players with earned entries left, and says how the draw is fair", () => {
    const view = {
      active: false,
      serverNow: 0,
      screen: "raffle",
      raffle: {
        status: "idle",
        drawId: null,
        landsAt: null,
        winner: null,
        names: [],
        people: 3,
        tickets: 6,
      },
      earned: [{ name: "Mai", points: 900, entries: 3 }],
      games: [],
      played: [],
      next: null,
      nextInMs: null,
      host: null,
    } as unknown as AdminLiveView;
    render(
      <AdminRoot>
        <RaffleCard view={view} act={vi.fn()} busy={false} />
      </AdminRoot>,
    );
    expect(screen.getByText("6 entries, 3 people in the draw")).toBeInTheDocument();
    expect(
      within(screen.getByRole("list", { name: "Earned from games" })).getByText(
        "900 pts · 3 entries",
      ),
    ).toBeInTheDocument();
    // S32-AC19: how the draw is fair, in plain words.
    expect(screen.getByText("How the draw is fair")).toBeInTheDocument();
    expect(screen.getByText(/drawn on the server the moment you press Stop/)).toBeInTheDocument();
    expect(screen.getByText(/more than twice in a night/)).toBeInTheDocument();
  });
});
