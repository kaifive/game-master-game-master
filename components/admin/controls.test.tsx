import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AdminRoot } from "@/components/theme";
import { Controls, REFRESH_MS, TEAMS_LIVE_MS } from "./controls";
import { shareLinks } from "@/lib/admin";
import type { SectionId } from "@/lib/admin";
import { EventLibrary } from "./library";
import { AdminSignIn, SignOutButton } from "./sign-in";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

type Body = Record<string, unknown>;
const players = [
  {
    id: "p1",
    nickname: "Mai",
    points: 60,
    restarts: 1,
    joinedAt: Date.now() - 5 * 60_000,
    teamId: null,
  },
  { id: "p2", nickname: "Bao", points: 40, restarts: 0, joinedAt: Date.now(), teamId: null },
];

let sent: Body[] = [];
function server(reply: (body: Body) => { status: number; json: unknown }) {
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((_url: string, init?: RequestInit) => {
      const body = init?.body ? (JSON.parse(init.body as string) as Body) : {};
      if (init?.method === "POST") sent.push(body);
      const r = reply(body);
      return Promise.resolve(Response.json(r.json, { status: r.status }));
    }),
  );
}

const controls = (status: "live" | "ended" = "live", section: SectionId = "dashboard") =>
  render(
    <AdminRoot>
      <Controls
        slug="holiday-2026"
        name="Nova Wushu Holiday Party"
        section={section}
        games={[{ id: "trivia", title: "Holiday Trivia" }]}
        initial={{ status, players, teams: null }}
      />
    </AdminRoot>,
  );

beforeEach(() => {
  router.push.mockClear();
  router.refresh.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Controls", () => {
  test("S33-AC7: the dashboard has no Start and no Upcoming; the night shows as live", () => {
    server(() => ({ status: 200, json: { status: "live", players } }));
    controls();
    expect(screen.queryByRole("button", { name: /Start the event/ })).toBeNull();
    expect(screen.queryByText(/upcoming/i)).toBeNull();
    expect(screen.getByText("live")).toBeInTheDocument();
  });

  test("S33-AC4 S33-AC5: the dashboard shows tonight's numbers and every link; sections show their own links", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          Response.json(
            url.includes("/guests")
              ? { guests: [], here: 12, total: 75, people: 12, tickets: 12 }
              : { status: "live", players },
          ),
        ),
      ),
    );
    const links = shareLinks("https://party.app", "holiday-2026", "WUSH7");
    const page = (section: SectionId) =>
      render(
        <AdminRoot>
          <Controls
            slug="holiday-2026"
            name="Nova Wushu Holiday Party"
            section={section}
            links={links}
            games={[]}
            initial={{ status: "live", players, teams: null }}
          />
        </AdminRoot>,
      );
    const dash = page("dashboard");
    expect(screen.getByText("Players").nextElementSibling).toHaveTextContent("2");
    expect(await screen.findByText("12 of 75")).toBeInTheDocument();
    expect(screen.getByText("Closed")).toBeInTheDocument();
    for (const l of [
      "Join (for guests)",
      "TV display",
      "Check-in (for door helpers)",
      "Leaderboard (phones)",
    ])
      expect(screen.getByText(l)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "End the night" })).toBeInTheDocument();
    dash.unmount();
    const labels = () =>
      screen
        .queryAllByText(/^(Join \(|TV display|Check-in \(|Leaderboard \()/)
        .map((e) => e.textContent);
    const raffle = page("raffle");
    expect(labels()).toEqual(["TV display"]);
    raffle.unmount();
    const people = page("players");
    expect(labels()).toEqual(["Join (for guests)", "Leaderboard (phones)"]);
    people.unmount();
    page("showdowns");
    expect(labels()).toEqual(["TV display"]);
  });

  test("S07-AC2: End the night and Reopen ask first", async () => {
    server(() => ({ status: 200, json: { status: "ended", players } }));
    controls("live");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "End the night" }));
    expect(sent).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "End the night" }));
    await user.click(screen.getByRole("button", { name: "Yes, end it" }));
    expect(sent).toEqual([{ action: "end" }]);
    await user.click(await screen.findByRole("button", { name: "Reopen" }));
    await user.click(screen.getByRole("button", { name: "Yes, reopen it" }));
    expect(sent.at(-1)).toEqual({ action: "reopen" });
  });

  test("S07-AC12: a refresh asked for before a host action, landing after it, doesn't undo it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let refreshAnswer: ((r: Response) => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) =>
        init?.method === "POST"
          ? Promise.resolve(Response.json({ status: "ended", players }))
          : url.endsWith("/api/admin/events/holiday-2026")
            ? new Promise<Response>((resolve) => {
                refreshAnswer = resolve;
              })
            : Promise.resolve(
                Response.json({ guests: [], here: 0, total: 0, people: 0, tickets: 0 }),
              ),
      ),
    );
    controls("live");
    // The minute's refresh goes out and is slow; meanwhile the host ends the night.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESH_MS);
    });
    expect(refreshAnswer).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "End the night" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, end it" }));
    expect(await screen.findByRole("button", { name: "Reopen" })).toBeInTheDocument();
    await act(async () => {
      refreshAnswer?.(Response.json({ status: "live", players }));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByRole("button", { name: "Reopen" })).toBeInTheDocument();
    vi.useRealTimers();
  });

  test("S33-AC25: End the night is in the TV and Showdowns sections too, saying what it does and that Reopen undoes it", () => {
    server(() => ({ status: 200, json: { status: "live", players } }));
    for (const section of ["tv", "showdowns", "end", "dashboard"] as const) {
      const { unmount } = controls("live", section);
      const night = within(screen.getByRole("region", { name: "The night" }));
      expect(night.getByRole("button", { name: "End the night" })).toBeInTheDocument();
      expect(night.getByText(/Champions/)).toBeInTheDocument();
      expect(night.getByText(/Nothing is deleted/)).toBeInTheDocument();
      expect(night.getByText(/Reopen/)).toBeInTheDocument();
      unmount();
    }
    controls("ended", "tv");
    const night = within(screen.getByRole("region", { name: "The night" }));
    expect(night.getByRole("button", { name: "Reopen" })).toBeInTheDocument();
    expect(night.getByText(/scores, teams and photos are all still here/)).toBeInTheDocument();
  });

  test("S07-AC3: lists players with points and restarts, and finds them by name", async () => {
    server(() => ({ status: 200, json: { status: "live", players } }));
    controls("live", "players");
    const list = screen.getByRole("list", { name: "Players" });
    expect(within(list).getByText("Mai")).toBeInTheDocument();
    expect(list).toHaveTextContent("started over 1×");
    expect(list).toHaveTextContent("5 min ago");
    await userEvent.setup().type(screen.getByPlaceholderText("Find a player"), "ba");
    expect(within(list).queryByText("Mai")).toBeNull();
    expect(within(list).getByText("Bao")).toBeInTheDocument();
  });

  test("S33-AC23: players sort by score (high first) or by name", async () => {
    const user = userEvent.setup();
    const three = [
      ...players,
      { id: "p3", nickname: "Anh", points: 40, restarts: 0, joinedAt: Date.now(), teamId: null },
    ];
    server(() => ({ status: 200, json: { status: "live", players: three } }));
    render(
      <AdminRoot>
        <Controls
          slug="holiday-2026"
          name="Nova Wushu Holiday Party"
          section="players"
          games={[]}
          initial={{ status: "live", players: three, teams: null }}
        />
      </AdminRoot>,
    );
    const names = () =>
      within(screen.getByRole("list", { name: "Players" }))
        .getAllByRole("button", { expanded: false })
        .map((b) => b.querySelector(".truncate")?.textContent);
    const sort = within(screen.getByRole("group", { name: "Sort by" }));
    expect(sort.getByRole("button", { name: "Score" })).toHaveAttribute("aria-pressed", "true");
    expect(names()).toEqual(["Mai", "Anh", "Bao"]);
    await user.click(sort.getByRole("button", { name: "Name" }));
    expect(names()).toEqual(["Anh", "Bao", "Mai"]);
  });

  test("S07-AC4 S07-AC5 S07-AC6 S07-AC7: each fix-up sends its action", async () => {
    server(() => ({ status: 200, json: { status: "live", players } }));
    controls("live", "players");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Mai/ }));
    await user.type(screen.getByPlaceholderText("+50 or -20"), "-20");
    await user.type(screen.getByLabelText("Reason"), "Oops");
    await user.click(screen.getByRole("button", { name: "Change points" }));
    await user.click(screen.getByRole("button", { name: "Give another restart" }));
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await user.click(screen.getByRole("button", { name: "Reset it" }));
    await user.click(screen.getByRole("button", { name: "Ban phone" }));
    await user.click(screen.getByRole("button", { name: "Ban this phone" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Remove Mai" }));
    expect(sent).toEqual([
      { action: "adjust", playerId: "p1", points: -20, reason: "Oops" },
      { action: "restart", playerId: "p1" },
      { action: "reset", playerId: "p1", gameId: "trivia" },
      { action: "ban", playerId: "p1" },
      { action: "remove", playerId: "p1" },
    ]);
  });

  test("S33-AC17: a player's tools are grouped, with restart, remove and ban folded under More", async () => {
    server(() => ({ status: 200, json: { status: "live", players } }));
    controls("live", "players");
    await userEvent.setup().click(screen.getByRole("button", { name: /Mai/ }));
    for (const group of ["Points", "Games"])
      expect(screen.getByRole("region", { name: group })).toBeInTheDocument();
    // The game and its Reset are one control under one label.
    const reset = screen.getByRole("combobox", { name: /Reset one game/ });
    expect(reset.nextElementSibling).toHaveTextContent("Reset");
    expect(screen.getByText("More: restart, remove, ban").closest("details")).not.toHaveAttribute(
      "open",
    );
  });

  test("S07-AC8 S07-AC9: rebuild, and clear only after typing CLEAR; errors show", async () => {
    server((body) =>
      body.action === "clear"
        ? { status: 409, json: { error: "Test data can't be cleared once the night has ended." } }
        : { status: 200, json: { status: "live", players } },
    );
    controls("live", "end");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Rebuild points" }));
    const clear = screen.getByRole("button", { name: "Clear test data" });
    expect(clear).toBeDisabled();
    await user.type(screen.getByLabelText("Type CLEAR"), "CLEAR");
    await user.click(clear);
    expect(sent).toEqual([{ action: "rebuild" }, { action: "clear", confirm: "CLEAR" }]);
    expect(await screen.findByRole("alert")).toHaveTextContent("once the night has ended");
  });

  test("S07-AC9 S33-AC8: clear test data isn't offered once the night has ended", () => {
    server(() => ({ status: 200, json: {} }));
    controls("ended", "end");
    expect(screen.queryByRole("button", { name: "Clear test data" })).toBeNull();
  });
});

describe("Admin sign-in and library", () => {
  test("S06-AC1: a wrong passphrase shows why; the right one refreshes into the library", async () => {
    let ok = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          ok
            ? new Response(null, { status: 204 })
            : Response.json({ error: "That passphrase isn't right." }, { status: 401 }),
        ),
      ),
    );
    render(<AdminSignIn />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Passphrase"), "nope");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That passphrase isn't right.");
    ok = true;
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await vi.waitFor(() => {
      expect(router.refresh).toHaveBeenCalled();
    });
  });

  test("S06-AC5 S07-AC1 S33-AC21: the library lists events with status and what they hold; sign out goes back", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))),
    );
    render(
      <EventLibrary
        events={[
          {
            slug: "holiday-2026",
            name: "Nova Wushu Holiday Party",
            status: "live",
            solo: 15,
            showdowns: 1,
            teams: true,
          },
        ]}
        games={30}
      />,
    );
    const card = within(screen.getByRole("listitem", { name: "Nova Wushu Holiday Party" }));
    expect(
      card.getByRole("link", { name: "Open Controls for Nova Wushu Holiday Party" }),
    ).toHaveAttribute("href", "/admin/holiday-2026");
    expect(card.getByText("live")).toBeInTheDocument();
    // S33-AC21: what it holds, and the TV in a new tab.
    expect(card.getByText("15 solo games · 1 showdown · Teams")).toBeInTheDocument();
    expect(card.getByRole("link", { name: "TV display ↗" })).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: /Game library/ })).toHaveTextContent("30 games");
    render(<SignOutButton />);
    await userEvent
      .setup()
      .click(screen.getAllByRole("button", { name: "Sign out" })[0] as HTMLElement);
    await vi.waitFor(() => {
      expect(router.push).toHaveBeenCalledWith("/admin");
    });
  });
});

describe("Controls teams", () => {
  const teams = {
    phase: "individual" as const,
    maxTeamSize: 3,
    teams: [
      {
        id: "t1",
        name: "Dragons",
        named: true,
        color: 1,
        captain: { id: "p1", nickname: "Mai" },
        members: [
          { id: "p1", nickname: "Mai" },
          { id: "p2", nickname: "Bao" },
        ],
        room: 1,
      },
    ],
  };

  test("S03-AC1 S03-AC2 S03-AC4: open teams, make captain and move", async () => {
    const all = [
      ...players,
      { id: "p3", nickname: "Lan", points: 0, restarts: 0, joinedAt: Date.now(), teamId: null },
    ].map((p) => ({ ...p, teamId: p.id === "p3" ? null : "t1" }));
    server(() => ({ status: 200, json: { status: "live", players: all, teams } }));
    const show = (section: SectionId) =>
      render(
        <AdminRoot>
          <Controls
            slug="holiday-2026"
            name="Party"
            section={section}
            games={[{ id: "trivia", title: "Holiday Trivia" }]}
            initial={{
              status: "live",
              players: [
                ...players,
                {
                  id: "p3",
                  nickname: "Lan",
                  points: 0,
                  restarts: 0,
                  joinedAt: Date.now(),
                  teamId: null,
                },
              ].map((p) => ({ ...p, teamId: p.id === "p3" ? null : "t1" })),
              teams,
            }}
          />
        </AdminRoot>,
      );
    const teamsPage = show("teams");
    const user = userEvent.setup();
    // S33-AC24: the team phase is one switch that asks once more.
    const open = screen.getByRole("switch", { name: "Teams open" });
    expect(open).not.toBeChecked();
    await user.click(open);
    expect(sent).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Yes, open teams" }));
    // Making captains and moving players is in Players (spec 33).
    teamsPage.unmount();
    show("players");
    await user.click(screen.getByRole("button", { name: /Lan/ }));
    await user.click(screen.getByRole("button", { name: "Make captain" }));
    await user.click(screen.getByRole("button", { name: "Move" }));
    // Mai leads Dragons: her panel says so where Make captain would be.
    await user.click(screen.getByRole("button", { name: /Mai/ }));
    expect(screen.getByText("Captain of Dragons")).toBeInTheDocument();
    expect(sent).toEqual([
      { action: "phase", phase: "team" },
      { action: "captain", playerId: "p3" },
      { action: "moveTeam", playerId: "p3", teamId: "t1" },
    ]);
  });

  test("S33-AC16 S03-AC12: Teams sets up in order, shows which captains have created their team, and makes a captain from the players without a team", async () => {
    const all = [
      ...players,
      { id: "p3", nickname: "Lan", points: 0, restarts: 0, joinedAt: Date.now(), teamId: null },
    ].map((p) => ({ ...p, teamId: p.id === "p3" ? null : "t1" }));
    server(() => ({ status: 200, json: { status: "live", players: all, teams } }));
    render(
      <AdminRoot>
        <Controls
          slug="holiday-2026"
          name="Party"
          section="teams"
          games={[]}
          initial={{ status: "live", players: all, teams }}
        />
      </AdminRoot>,
    );
    const steps = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(steps).toEqual([
      "1. Choose captains",
      "2. Captains create their teams",
      "3. Open teams",
    ]);
    expect(screen.getByRole("status")).toHaveTextContent("Every captain has created their team.");
    expect(
      within(screen.getByRole("list", { name: "Teams" })).getByText("Created"),
    ).toBeInTheDocument();
    const free = within(screen.getByRole("list", { name: "Players without a team" }));
    expect(free.queryByText("Mai")).toBeNull();
    await userEvent.setup().click(free.getByRole("button", { name: "Make Lan captain" }));
    expect(sent).toEqual([{ action: "captain", playerId: "p3" }]);
  });

  test("S03-AC13: the host deletes a team from Teams, asked once more first", async () => {
    server(() => ({ status: 200, json: { status: "live", players, teams } }));
    render(
      <AdminRoot>
        <Controls
          slug="holiday-2026"
          name="Party"
          section="teams"
          games={[]}
          initial={{ status: "live", players, teams }}
        />
      </AdminRoot>,
    );
    const list = within(screen.getByRole("list", { name: "Teams" }));
    const user = userEvent.setup();
    await user.click(list.getByRole("button", { name: "Delete Dragons" }));
    expect(sent).toEqual([]);
    expect(list.getByText(/Its members go back to no team/)).toBeInTheDocument();
    await user.click(list.getByRole("button", { name: "Yes, delete Dragons" }));
    expect(sent).toEqual([{ action: "deleteTeam", teamId: "t1" }]);
  });

  test("S03-AC12: a team a captain just created shows in Teams within seconds, without a refresh", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const [dragons] = teams.teams;
    if (!dragons) throw new Error("no team");
    const waiting = { ...teams, teams: [{ ...dragons, name: "Team Mai", named: false }] };
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          Response.json(
            url.includes("/api/events/holiday-2026/teams")
              ? { ...teams, board: { phones: true, tv: true }, mine: null }
              : { status: "live", players, teams: waiting },
          ),
        ),
      ),
    );
    render(
      <AdminRoot>
        <Controls
          slug="holiday-2026"
          name="Party"
          section="teams"
          games={[]}
          initial={{ status: "live", players, teams: waiting }}
        />
      </AdminRoot>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("0 of 1 teams created");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TEAMS_LIVE_MS);
    });
    expect(await screen.findByText("Every captain has created their team.")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Teams" })).toHaveTextContent("Dragons");
    vi.useRealTimers();
  });

  test("S07-AC11 S33-AC24: the host hides and shows the leaderboard on phones and the TV separately, with switches", async () => {
    server((body) => ({
      status: 200,
      json: {
        status: "live",
        players,
        teams: null,
        board: { phones: body.phones ?? true, tv: body.tv ?? true },
      },
    }));
    render(
      <AdminRoot>
        <Controls
          section="teams"
          slug="holiday-2026"
          name="Party"
          games={[]}
          initial={{ status: "live", players, teams: null, board: { phones: true, tv: true } }}
        />
      </AdminRoot>,
    );
    const user = userEvent.setup();
    // S33-AC24: two switches, not Show/Hide buttons; no stray rule above the first.
    const phones = screen.getByRole("switch", { name: /Leaderboard on phones/ });
    expect(phones).toBeChecked();
    await user.click(phones);
    expect(sent).toEqual([{ action: "board", phones: false }]);
    expect(await screen.findByRole("switch", { name: /Leaderboard on phones/ })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: /Leaderboard on the TV/ })).toBeChecked();
    const card = screen.getByRole("region", { name: "Standings" });
    expect(card.querySelector(".border-t")).toBeNull();
  });

  test("S17-AC3: the jar card fills in the answer, shows the three closest, lists every guess sorted, and releases the scores", async () => {
    const guess = (nickname: string, g: number, points: number | null = null) => ({
      nickname,
      guess: g,
      off: Math.abs(g - 183),
      points,
    });
    const jar = {
      gameId: "guessing-jar",
      title: "Guessing Jar",
      guesses: 4,
      actual: null,
      answer: 183,
      ranked: [guess("Mai", 180), guess("Bao", 190), guess("Kim", 150), guess("Lan", 400)],
    };
    server((body) => ({
      status: 200,
      json: {
        status: "live",
        players,
        teams: null,
        jars: [
          body.action === "scoreJar"
            ? {
                ...jar,
                actual: 183,
                ranked: [
                  guess("Mai", 180, 97),
                  guess("Bao", 190, 92),
                  guess("Kim", 150, 64),
                  guess("Lan", 400, 33),
                ],
              }
            : jar,
        ],
      },
    }));
    render(
      <AdminRoot>
        <Controls
          section="games"
          slug="holiday-2026"
          name="Party"
          games={[{ id: "guessing-jar", title: "Guessing Jar", type: "jar" }]}
          initial={{ status: "live", players, teams: null }}
        />
      </AdminRoot>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Show guesses" }));
    expect(
      await screen.findByText("Guessing Jar: 4 guesses · the answer is 183"),
    ).toBeInTheDocument();
    // The top three, closest first, before the reveal.
    const top = screen.getByRole("list", { name: "Closest so far for Guessing Jar" });
    expect(
      within(top)
        .getAllByRole("listitem")
        .map((l) => l.textContent),
    ).toEqual(["1stMai180 · off by 3", "2ndBao190 · off by 7", "3rdKim150 · off by 33"]);
    // Every guess, sorted however the host likes.
    await user.click(screen.getByRole("switch", { name: "Show all 4 guesses" }));
    const every = screen.getByRole("list", { name: "Every guess for Guessing Jar" });
    await user.click(screen.getByRole("button", { name: "Name" }));
    expect(
      within(every)
        .getAllByRole("listitem")
        .map((l) => l.textContent.slice(0, 3)),
    ).toEqual(["Bao", "Kim", "Lan", "Mai"]);
    await user.click(screen.getByRole("button", { name: "Guess" }));
    expect(within(every).getAllByRole("listitem")[3]).toHaveTextContent("Lan");
    // The real count is filled in from the event file.
    expect(screen.getByLabelText("Real count")).toHaveValue("183");
    await user.click(screen.getByRole("button", { name: "Release the scores" }));
    await user.click(screen.getByRole("button", { name: "Yes, the jar has 183" }));
    const winners = await screen.findByRole("list", { name: "Winners for Guessing Jar" });
    expect(within(winners).getAllByRole("listitem")[0]).toHaveTextContent(
      "1stMai180 · off by 3 · 97 pts",
    );
    // The section's dashboard loads its numbers on its own first (S33-AC18).
    expect(sent).toEqual([
      { action: "stats" },
      { action: "jars" },
      { action: "scoreJar", gameId: "guessing-jar", actual: 183 },
    ]);
  });

  test("S33-AC18: Solo games opens on a dashboard: who's playing and the most played games", async () => {
    server((body) => ({
      status: 200,
      json: {
        status: "live",
        players,
        teams: null,
        ...(body.action === "stats"
          ? {
              stats: {
                players: 10,
                playing: 8,
                runs: 30,
                scored: 20,
                games: [
                  {
                    gameId: "trivia",
                    title: "Trivia",
                    players: 8,
                    runs: 12,
                    scored: 8,
                    average: 60,
                    top: 100,
                    worth: 100,
                  },
                  {
                    gameId: "color-matcher",
                    title: "Color Matcher",
                    players: 3,
                    runs: 4,
                    scored: 0,
                    average: 0,
                    top: 0,
                    worth: 100,
                  },
                  {
                    gameId: "tap-masher",
                    title: "Tap Masher",
                    players: 0,
                    runs: 0,
                    scored: 0,
                    average: 0,
                    top: 0,
                    worth: 100,
                  },
                ],
              },
            }
          : {}),
      },
    }));
    render(
      <AdminRoot>
        <Controls
          section="games"
          slug="holiday-2026"
          name="Party"
          games={[{ id: "trivia", title: "Trivia", type: "trivia" }]}
          initial={{ status: "live", players, teams: null }}
        />
      </AdminRoot>,
    );
    const card = await screen.findByRole("region", { name: "How the games are going" });
    expect(await within(card).findByText("8 of 10")).toBeInTheDocument();
    const most = within(card).getByRole("list", { name: "Most played" });
    expect(
      within(most)
        .getAllByRole("listitem")
        .map((l) => l.textContent),
    ).toEqual([
      expect.stringMatching(
        /^1\.Trivia8 players12 runs · 8 scored · average 60 of 100 \(60%\) · best 100$/,
      ),
      expect.stringMatching(/^2\.Color Matcher3 players4 runs · 0 scored$/),
    ]);
    // Games no one has played fold into one line.
    expect(card).toHaveTextContent("Not played yet: Tap Masher");
    // The heatmap was a one-off check of the scoring, not a Controls feature.
    expect(within(card).queryByRole("region", { name: /heatmap/ })).toBeNull();
    // It loads once on opening, then only on Refresh: a read per play, never on a timer.
    expect(sent).toEqual([{ action: "stats" }]);
    await userEvent.setup().click(within(card).getByRole("button", { name: "Refresh" }));
    expect(sent).toEqual([{ action: "stats" }, { action: "stats" }]);
  });

  test("S33-AC18: when the numbers don't load, the dashboard says so and Refresh tries again", async () => {
    let up = false;
    server((body) =>
      body.action === "stats" && !up
        ? { status: 500, json: { error: "down" } }
        : {
            status: 200,
            json: {
              status: "live",
              players,
              teams: null,
              stats: { players: 2, playing: 0, runs: 0, scored: 0, games: [] },
            },
          },
    );
    render(
      <AdminRoot>
        <Controls
          section="games"
          slug="holiday-2026"
          name="Party"
          games={[]}
          initial={{ status: "live", players, teams: null }}
        />
      </AdminRoot>,
    );
    const card = screen.getByRole("region", { name: "How the games are going" });
    expect(await within(card).findByRole("alert")).toHaveTextContent("The numbers didn't load");
    expect(within(card).queryByText("Loading the numbers…")).toBeNull();
    up = true;
    await userEvent.setup().click(within(card).getByRole("button", { name: "Refresh" }));
    expect(await within(card).findByText("No one has played yet.")).toBeInTheDocument();
    expect(within(card).queryByRole("alert")).toBeNull();
  });

  test("S18-AC8: the drawings card loads kept drawings on request, or says none are being kept", async () => {
    let keeping = true;
    server(() => ({
      status: 200,
      json: {
        status: "live",
        players,
        teams: null,
        drawings: keeping
          ? {
              keeping: true,
              list: [
                {
                  id: "d1",
                  title: "Quick Draw",
                  nickname: "Mai",
                  points: 72,
                  run: 2,
                  url: "data:image/svg+xml;utf8,%3Csvg%2F%3E",
                },
              ],
            }
          : { keeping: false, list: [] },
      },
    }));
    render(
      <AdminRoot>
        <Controls
          section="games"
          slug="holiday-2026"
          name="Party"
          games={[{ id: "quick-draw", title: "Quick Draw", type: "draw", keepDrawings: true }]}
          initial={{ status: "live", players, teams: null }}
        />
      </AdminRoot>,
    );
    const user = userEvent.setup();
    expect(screen.queryByRole("list", { name: "Kept drawings" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show drawings" }));
    const list = await screen.findByRole("list", { name: "Kept drawings" });
    expect(list).toHaveTextContent("Mai · 72 points · run 2");
    expect(screen.getByRole("img", { name: "Quick Draw by Mai" })).toBeInTheDocument();
    keeping = false;
    await user.click(screen.getByRole("button", { name: "Refresh drawings" }));
    expect(await screen.findByText(/drawings aren't being kept/)).toBeInTheDocument();
  });

  test("S18-AC8: no drawings card when no game keeps drawings", () => {
    render(
      <AdminRoot>
        <Controls
          section="games"
          slug="holiday-2026"
          name="Party"
          games={[{ id: "quick-draw", title: "Quick Draw", type: "draw" }]}
          initial={{ status: "live", players, teams: null }}
        />
      </AdminRoot>,
    );
    expect(screen.queryByRole("button", { name: "Show drawings" })).toBeNull();
  });

  test("S20-AC4: the photos card loads photos and saves a slider rating", async () => {
    let rating: number | null = null;
    server((body) => {
      if (body.action === "ratePhoto") rating = body.rating as number;
      return {
        status: 200,
        json: {
          status: "live",
          players,
          teams: null,
          photos: [
            {
              gameId: "spot-and-snipe",
              title: "Spot and Snipe",
              photos: [
                {
                  playerId: "p1",
                  nickname: "Mai",
                  photoId: "ph1",
                  url: "data:image/jpeg;base64,AA==",
                  rating,
                },
              ],
            },
          ],
        },
      };
    });
    render(
      <AdminRoot>
        <Controls
          section="games"
          slug="holiday-2026"
          name="Party"
          games={[{ id: "spot-and-snipe", title: "Spot and Snipe", type: "photo-challenge" }]}
          initial={{ status: "live", players, teams: null }}
        />
      </AdminRoot>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Show photos" }));
    expect(await screen.findByText(/Spot and Snipe: 1 photo · 1 to rate/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo by Mai" })).toBeInTheDocument();
    const slider = screen.getByRole("slider", { name: /Rating/ });
    fireEvent.change(slider, { target: { value: "85" } });
    await user.click(screen.getByRole("button", { name: "Save rating" }));
    expect(sent.at(-1)).toEqual({
      action: "ratePhoto",
      gameId: "spot-and-snipe",
      playerId: "p1",
      photoId: "ph1",
      rating: 85,
    });
    expect(
      await screen.findByText(
        (_, el) => el?.tagName === "P" && el.textContent === "Mai · Rated 85",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change rating" })).toBeDisabled();
  });
});
