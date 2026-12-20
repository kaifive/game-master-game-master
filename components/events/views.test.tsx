import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import { PackRoot } from "@/components/packs/judges-table/root";
import { holiday2026 } from "@/content/events/holiday-2026";
import { toPublicEvent, withoutOffGames } from "@/lib/events";
import { DeviceProvider } from "@/components/players/device";
import { HomeCodeEntry } from "./home";
import {
  EndedView,
  EventNotFound,
  GameList,
  GameView,
  LeaderboardView,
  LiveView,
  QuickEventView,
  hubRows,
  teamGameBlock,
  TeamView,
} from "./views";
import { showdownTypes } from "@/lib/live";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/motion/confetti", () => ({ fireConfetti: vi.fn() }));

// The party's games, plus one with no phone screen yet (a solo Jeopardy) to show it isn't listed.
// Team Trivia and Jeopardy are hidden at the party; listed here to cover team and live games.
// Showdowns stay off the list (the Live now banner leads to them), so they're left out.
const event = toPublicEvent({
  ...holiday2026,
  games: [
    ...holiday2026.games
      .filter((g) => !showdownTypes().includes(g.type))
      .map((g) => ({ ...g, visibility: "listed" as const })),
    {
      id: "ornament-hunt",
      type: "jeopardy",
      title: "Ornament Hunt",
      mode: "solo",
      visibility: "listed",
      content: {},
      scoring: { awardTo: "player" },
    },
  ],
});
const inPack = (node: ReactNode) =>
  render(<PackRoot styleRef={holiday2026.style}>{node}</PackRoot>);

describe("S01-AC4: event pages show the event's banner in its own style", () => {
  test("the banner names the event, with no date (ADR-026)", () => {
    const { container } = inPack(<LiveView event={event} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Nova Wushu Holiday Party" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Dec 19|PM|AM/)).toBeNull();
    expect(
      container.querySelector('[data-pack="judges-table"][data-color-mode="dark"]'),
    ).not.toBeNull();
  });
});

describe("S01-AC5 S33-AC7: an event is live from the start: its games are open, hidden ones stay hidden", () => {
  test("lists every listed game, open to play, with no Waiting for the host", () => {
    const closed = { ...event, games: event.games.map((g) => ({ ...g, alwaysOpen: false })) };
    inPack(<LiveView event={closed} />);
    expect(screen.queryByText("Waiting for the host to start the games.")).toBeNull();
    const list = screen.getByRole("region", { name: "Tonight's games" });
    expect(within(list).getByRole("link", { name: /Holiday Trivia/ })).toHaveAttribute(
      "href",
      "/holiday-2026/play/trivia",
    );
    expect(within(list).queryByText("Locked")).toBeNull();
  });

  test("hidden games stay hidden", () => {
    const withHidden = {
      ...event,
      games: [
        ...event.games,
        { ...event.games[0]!, id: "secret", title: "Secret Game", visibility: "hidden" as const },
      ],
    };
    inPack(<LiveView event={withHidden} />);
    expect(screen.queryByText("Secret Game")).toBeNull();
  });
});

describe("a live event", () => {
  test("links each game to its page", () => {
    inPack(<LiveView event={event} />);
    expect(screen.getByRole("link", { name: /Holiday Trivia/ })).toHaveAttribute(
      "href",
      "/holiday-2026/play/trivia",
    );
  });
});

describe("S01-AC6: an ended event says who ended the night and that games are closed, with the leaderboard a tap away", () => {
  test("names the host, closes the games and links to the leaderboard", () => {
    inPack(<EndedView event={{ ...event, host: "Khai" }} />);
    expect(screen.getByRole("heading", { name: "Khai ended the night" })).toBeInTheDocument();
    expect(screen.getByText(/Games are closed/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View leaderboard" })).toHaveAttribute(
      "href",
      "/holiday-2026/leaderboard",
    );
    // Not the standings straight away (Khai, 2026-12-19), and no way into a game.
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryAllByRole("link", { name: /Holiday Trivia/ })).toHaveLength(0);
  });

  test("says so plainly for an event with no host named", () => {
    // The party file names its host; an event without one says it plainly.
    const unnamed = toPublicEvent({ ...holiday2026, host: undefined });
    inPack(<EndedView event={unnamed} />);
    expect(screen.getByRole("heading", { name: "The night has ended" })).toBeInTheDocument();
  });
});

describe("S01-AC7: a quick event's page is its one game", () => {
  test("shows the game itself, not a list", () => {
    const quick = { ...event, kind: "quick" as const, games: [event.games[0]!] };
    inPack(<QuickEventView event={quick} status="live" />);
    expect(screen.getByRole("heading", { level: 1, name: "Holiday Trivia" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Tonight's games" })).toBeNull();
  });
});

describe("S01-AC3: unknown events and games get a friendly not-found page", () => {
  test("explains and links home", () => {
    inPack(<EventNotFound what="game" />);
    expect(screen.getByRole("heading", { name: "We couldn't find that game" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
  });
});

describe("S01-AC8: the home page takes a code", () => {
  test("shows the code box and an admin link, and submits the code uppercased", async () => {
    render(<HomeCodeEntry />);
    expect(screen.getByText(/Scan the QR code at your event, or enter a code/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Admin" })).toHaveAttribute("href", "/admin");
    await userEvent.type(screen.getByLabelText("Code"), "wush7");
    await userEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(push).toHaveBeenCalledWith("/join?code=WUSH7");
  });

  test("shows an error after an unknown code", () => {
    render(<HomeCodeEntry error="code" />);
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't find that code");
  });
});

describe("S08-AC7: the hub lists each game for the active player", () => {
  test("grouped as up for grabs, scored and coming up, each with its score card; nothing unplayable says Play", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          Response.json(
            url.includes("/leaderboard")
              ? { top: [], me: null, phase: "individual", teams: [], myTeam: null }
              : url.includes("/teams")
                ? { phase: "individual", maxTeamSize: 1, teams: [], mine: null }
                : url.includes("/plays")
                  ? {
                      plays: {
                        trivia: { status: "finished", best: 80, runs: 2 },
                        "ornament-hunt": { status: "playing", best: 0, runs: 1 },
                      },
                      total: 80,
                    }
                  : { banned: false, player: { id: "p1", nickname: "Mai" }, restartsLeft: 1 },
          ),
        ),
      ),
    );
    inPack(
      <DeviceProvider slug={event.slug} identity="dev">
        <LiveView event={event} />
      </DeviceProvider>,
    );
    const list = await screen.findByRole("region", { name: "Tonight's games" });
    // Trivia is replayable in the party's event file: scored, and open again.
    const games = within(list).getByRole("list", { name: "Games" });
    expect(
      await within(games).findByRole("img", { name: "Holiday Trivia: 80 points" }),
    ).toBeVisible();
    expect(within(games).getByText("Again")).toBeInTheDocument();
    // Every game is in one list: open ones link, a live game says it's on the TV.
    expect(within(games).getByRole("link", { name: /T-Timer/ })).toBeInTheDocument();
    expect(within(games).queryByRole("link", { name: /Jeopardy/ })).toBeNull();
    expect(within(games).getByText("On the TV when the host starts it")).toBeInTheDocument();
    expect(within(games).queryByText("Coming soon")).toBeNull();
    expect(within(games).queryByText("Ornament Hunt")).toBeNull();
    // S03-AC5: a team game waits for the team phase.
    expect(within(games).getByText("Team phase")).toBeInTheDocument();
    expect(within(list).getByRole("progressbar", { name: "Games scored" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("S08-AC19: loading shows placeholders, never 0", () => {
  test("until this phone's scores arrive, the menu shows placeholders instead of 0 of N and blank cards", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        url.includes("/plays")
          ? new Promise(() => undefined) // still loading
          : Promise.resolve(
              Response.json(
                url.includes("/leaderboard")
                  ? { top: [], me: null, phase: "individual", teams: [], myTeam: null }
                  : url.includes("/teams")
                    ? { phase: "individual", maxTeamSize: 1, teams: [], mine: null }
                    : { banned: false, player: { id: "p1", nickname: "Mai" }, restartsLeft: 1 },
              ),
            ),
      ),
    );
    inPack(
      <DeviceProvider slug={event.slug} identity="dev">
        <LiveView event={event} />
      </DeviceProvider>,
    );
    const list = await screen.findByRole("region", { name: "Tonight's games" });
    expect(within(list).getByRole("status", { name: "Loading your scores" })).toBeInTheDocument();
    expect(within(list).queryByRole("progressbar")).toBeNull();
    expect(screen.getByRole("status", { name: "Loading your points" })).toBeInTheDocument();
    expect(within(list).queryByRole("img", { name: /points|not played/ })).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("S08-AC16: a game page names the game in the banner", () => {
  test("the banner shows the game's title, not the event's name", () => {
    inPack(<GameView event={event} game={event.games[0]!} status="live" />);
    expect(screen.getByRole("heading", { level: 1, name: "Holiday Trivia" })).toBeInTheDocument();
    expect(screen.queryByText("Nova Wushu Holiday Party")).toBeNull();
  });

  test("a back arrow before the title goes to the games", () => {
    inPack(<GameView event={event} game={event.games[0]!} status="live" />);
    expect(screen.getByRole("link", { name: "Back to games" })).toHaveAttribute(
      "href",
      `/${event.slug}`,
    );
  });
});

describe("S02-AC14: before joining, the join form is the whole page", () => {
  test("no game names, no leaderboard: just the form", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json({ banned: false, player: null, restartsLeft: 1 }))),
    );
    inPack(
      <DeviceProvider slug={event.slug} identity="dev">
        <LiveView event={event} />
      </DeviceProvider>,
    );
    expect(await screen.findByRole("region", { name: "Join the party" })).toBeInTheDocument();
    expect(screen.queryByText("Holiday Trivia")).toBeNull();
    expect(screen.queryByRole("region", { name: "Tonight's games" })).toBeNull();
    // S05-AC7: just looking? The leaderboard is a tap away, no join needed.
    expect(screen.getByRole("link", { name: "Just looking? See the leaderboard" })).toHaveAttribute(
      "href",
      `/${event.slug}/leaderboard`,
    );
    vi.unstubAllGlobals();
  });

  test("S05-AC7: the leaderboard shows without joining", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          Response.json(
            url.includes("/leaderboard")
              ? {
                  top: [{ id: "p1", rank: 1, nickname: "Mai", points: 90 }],
                  me: null,
                  phase: "individual",
                  teams: [],
                  myTeam: null,
                }
              : { banned: false, player: null, restartsLeft: 1 },
          ),
        ),
      ),
    );
    inPack(
      <DeviceProvider slug={event.slug} identity="dev">
        <LeaderboardView event={event} />
      </DeviceProvider>,
    );
    expect(await screen.findByRole("list", { name: "Leaderboard" })).toHaveTextContent("Mai");
    expect(screen.queryByRole("region", { name: "Join the party" })).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("S03-AC5: team games on the list", () => {
  test("only the captain gets a link; members see the team's result", () => {
    const team = { id: "t1", name: "Dragons", color: 1 };
    expect(teamGameBlock(null, undefined)).toBe("Team phase");
    expect(teamGameBlock({ phase: "team", team: null, isCaptain: false }, undefined)).toBe(
      "Captains play",
    );
    expect(teamGameBlock({ phase: "team", team, isCaptain: true }, undefined)).toBeNull();
    expect(teamGameBlock({ phase: "team", team, isCaptain: false }, undefined)).toBe(
      "Captain plays",
    );
    expect(
      teamGameBlock(
        { phase: "team", team, isCaptain: false },
        { status: "finished", best: 70, runs: 1 },
      ),
    ).toBe("Team · +70");
  });
});

describe("S05-AC2 S03-AC3: the Leaderboard and Team tabs", () => {
  const joined = (url: string) =>
    Promise.resolve(
      Response.json(
        url.includes("/leaderboard")
          ? { top: [], me: null, phase: "individual", teams: [], myTeam: null }
          : url.includes("/teams")
            ? { phase: "individual", maxTeamSize: 4, teams: [], mine: null }
            : url.includes("/plays")
              ? { plays: {}, total: 0, seat: null }
              : { banned: false, player: { id: "p1", nickname: "Mai" }, restartsLeft: 1 },
      ),
    );

  test("the Leaderboard tab is its own page", async () => {
    vi.stubGlobal("fetch", vi.fn(joined));
    inPack(
      <DeviceProvider slug={event.slug} identity="dev">
        <LeaderboardView event={event} />
      </DeviceProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Leaderboard" })).toBeInTheDocument();
    expect(await screen.findByText(/No scores yet/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  test("S03-AC11: someone who isn't a captain is told captains run the teams", async () => {
    vi.stubGlobal("fetch", vi.fn(joined));
    inPack(
      <DeviceProvider slug={event.slug} identity="dev">
        <TeamView event={event} />
      </DeviceProvider>,
    );
    expect(await screen.findByText(/Captains run the teams/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("S08-AC7: sorting the games", () => {
  test("S23-AC4 S23-AC5: the party's list leaves out its off games and ends with the one-play games", () => {
    // The app loads events without their off games (lib/events/registry.ts).
    const ids = hubRows(toPublicEvent(withoutOffGames(holiday2026)), "live", {}, null).map(
      (r) => r.game.id,
    );
    for (const off of ["team-trivia", "jeopardy", "geocache"]) {
      expect(holiday2026.games.find((g) => g.id === off)?.visibility).toBe("off");
      expect(ids).not.toContain(off);
    }
    // The solo games are closed for the rest of the night: hidden, so none is listed (Khai, 2026-12-19).
    expect(ids).toEqual([]);
  });

  test("S23-AC6: with every solo game hidden, the Games tab says team games are on the TV", () => {
    render(<GameList event={toPublicEvent(withoutOffGames(holiday2026))} status="live" />);
    expect(
      screen.getByText("Solo games are closed. The team showdowns are on the TV!"),
    ).toBeTruthy();
  });

  test("S08-AC7: a scored game being played again still counts as scored, with Again", () => {
    const rows = hubRows(event, "live", { trivia: { status: "playing", best: 90, runs: 2 } }, null);
    expect(rows.find((r) => r.game.id === "trivia")).toMatchObject({
      group: "scored",
      best: 90,
      note: "Again",
    });
  });

  test("S08-AC18: a playable game says Play, and Again once started (never Continue); a live game waits; an unbuilt one isn't listed", () => {
    const rows = hubRows(event, "live", {}, null);
    const byId = Object.fromEntries(rows.map((r) => [r.game.id, r]));
    expect(byId.trivia).toMatchObject({ group: "open", note: "Play" });
    expect(byId.jeopardy).toMatchObject({ group: "later", href: null });
    expect(byId["ornament-hunt"]).toBeUndefined();
    const playing = hubRows(
      event,
      "live",
      { trivia: { status: "playing", best: 0, runs: 1 } },
      null,
    );
    // Left midway: Again in a replayable event (the run starts over), Play where it isn't.
    expect(playing.find((r) => r.game.id === "trivia")?.note).toBe(
      event.replayable ? "Again" : "Play",
    );
    const notReplayable = hubRows(
      { ...event, replayable: false },
      "live",
      { trivia: { status: "playing", best: 0, runs: 1 } },
      null,
    );
    expect(notReplayable.find((r) => r.game.id === "trivia")?.note).toBe("Play");
    for (const row of [...playing, ...notReplayable]) expect(row.note).not.toBe("Continue");
  });
});

describe("S17-AC5: jars and caches on the games list", () => {
  test("a played jar reads ??? until the host scores it; Geocache shows its points so far; neither offers Again", () => {
    const replay = { ...event, replayable: true };
    const rows = hubRows(
      replay,
      "live",
      {
        "guessing-jar": { status: "finished", best: 0, runs: 1, once: true, waiting: true },
        geocache: { status: "playing", best: 33, runs: 1, once: true },
        trivia: { status: "finished", best: 70, runs: 1 },
      },
      null,
    );
    const byId = Object.fromEntries(rows.map((r) => [r.game.id, r]));
    expect(byId["guessing-jar"]).toMatchObject({
      group: "scored",
      note: "Waiting for the host",
      best: null,
      pending: true,
    });
    // A one-chance game keeps its run: Play, not Continue.
    expect(byId.geocache).toMatchObject({ group: "open", note: "Play", best: 33 });
    expect(byId.trivia).toMatchObject({ note: "Again" });
    const scoredJar = hubRows(
      replay,
      "live",
      { "guessing-jar": { status: "finished", best: 80, runs: 1, once: true } },
      null,
    );
    expect(scoredJar.find((r) => r.game.id === "guessing-jar")).toMatchObject({
      note: "Done",
      best: 80,
      href: null,
    });
  });
});
