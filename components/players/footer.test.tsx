import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { PlayerFooter } from "./footer";
import { LeaveGuard } from "./leave-guard";
import { TotalScore } from "./total-score";

const push = vi.fn();
const nav = vi.hoisted(() => ({ path: "/holiday-2026" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => nav.path }));

const device = vi.hoisted(() => ({
  state: null as null | {
    slug: string;
    active: { id: string; nickname: string } | null;
    total: number;
    totalKnown: boolean;
    leaveWarning: string | null;
    setLeaveWarning: (m: string | null) => void;
  },
}));
vi.mock("./device", () => ({ useOptionalDevice: () => device.state }));
// The teams view the footer polls: the phase, and whether this player captains a team.
const teams = vi.hoisted(() => ({ view: {} }));
vi.mock("@/lib/teams", async (real) => ({
  ...(await real<Record<string, unknown>>()),
  teamsApi: { view: () => Promise.resolve({ ok: true, data: teams.view }) },
}));
vi.mock("./player-sheet", () => ({
  PlayerSheet: ({ hasTeams }: { hasTeams: boolean }) => (
    <div role="dialog" aria-label="Player">
      {hasTeams ? "teams" : "no teams"}
    </div>
  ),
}));

const footer = (hasTeams = false) =>
  render(
    <LeaveGuard>
      <PlayerFooter hasTeams={hasTeams} />
    </LeaveGuard>,
  );

beforeEach(() => {
  nav.path = "/holiday-2026";
  push.mockClear();
  device.state = {
    slug: "holiday-2026",
    active: { id: "p1", nickname: "Mai" },
    total: 180,
    totalKnown: true,
    leaveWarning: null,
    setLeaveWarning: vi.fn(),
  };
});

describe("PlayerFooter", () => {
  test("S08-AC14: tabs for the games, the leaderboard and you, marking where you are", () => {
    footer();
    const bar = screen.getByRole("navigation", { name: "Party" });
    // A fixed "You" tab, whatever the name's length; the name is for screen readers.
    expect(screen.getByRole("button", { name: "You, playing as Mai" })).toBeInTheDocument();
    expect(bar).toHaveTextContent("Mai");
    expect(screen.getByRole("link", { name: /Games/ })).toHaveAttribute("href", "/holiday-2026");
    expect(screen.getByRole("link", { name: /Games/ })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /Leaderboard/ })).toHaveAttribute(
      "href",
      "/holiday-2026/leaderboard",
    );
    expect(screen.queryByRole("link", { name: /Team/ })).toBeNull();
  });

  test("S03-AC11: only a captain gets the Team tab, even with teams open; a game page still counts as Games", async () => {
    nav.path = "/holiday-2026/play/trivia";
    teams.view = { phase: "team", maxTeamSize: 4, teams: [], board: {}, mine: null };
    const { unmount } = footer(true);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("link", { name: /Team/ })).toBeNull();
    unmount();
    teams.view = { ...teams.view, mine: { teamId: "t1", isCaptain: true, named: true } };
    footer(true);
    expect(await screen.findByRole("link", { name: /Team/ })).toHaveAttribute(
      "href",
      "/holiday-2026/team",
    );
    expect(screen.getByRole("link", { name: /Games/ })).toHaveAttribute("aria-current", "page");
  });

  test("S03-AC2: a captain sees the Team tab before teams open, to set up their team", async () => {
    nav.path = "/holiday-2026";
    teams.view = {
      phase: "individual",
      maxTeamSize: 4,
      teams: [],
      board: {},
      mine: { teamId: "t1", isCaptain: true, named: false },
    };
    footer(true);
    expect(await screen.findByRole("link", { name: /Team/ })).toBeInTheDocument();
  });

  test("S08-AC14: asks before leaving a game in progress", async () => {
    if (device.state) device.state.leaveWarning = "Leave the game?";
    footer();
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: /Games/ }));
    expect(screen.getByRole("alertdialog", { name: "Leave the game?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep playing" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(push).not.toHaveBeenCalled();
    await user.click(screen.getByRole("link", { name: /Games/ }));
    await user.click(screen.getByRole("button", { name: "Leave" }));
    expect(push).toHaveBeenCalledWith("/holiday-2026");
  });

  test("never shown on the TV display, even in a browser that has joined", () => {
    nav.path = "/holiday-2026/display";
    const { container } = footer(true);
    expect(container).toBeEmptyDOMElement();
  });

  test("not shown on the live game, where the captain's controller needs the whole screen", () => {
    nav.path = "/holiday-2026/live";
    const { container } = footer(true);
    expect(container).toBeEmptyDOMElement();
  });

  test("hidden until a player has joined", () => {
    if (device.state) device.state.active = null;
    const { container } = render(<PlayerFooter hasTeams={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("TotalScore", () => {
  test("S08-AC15: shows the active player's total in the header", () => {
    render(<TotalScore />);
    expect(screen.getByLabelText("Mai: 180 points")).toHaveAttribute("data-total-score");
  });

  test("S08-AC15 S08-AC19: shows a loading placeholder until the real total has loaded, never 0", () => {
    if (device.state) device.state.totalKnown = false;
    render(<TotalScore />);
    expect(screen.getByRole("status", { name: "Loading your points" })).toBeInTheDocument();
    expect(screen.queryByText("0")).toBeNull();
  });

  test("shows nothing without a player", () => {
    device.state = null;
    const { container } = render(<TotalScore />);
    expect(container).toBeEmptyDOMElement();
  });
});
