import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { TEAM_IN_MS, TEAMS_HOLD_MS } from "@/components/live/live-tv";
import { afterEach, describe, expect, test, vi } from "vitest";
import { PackRoot } from "@/components/packs/judges-table/root";
import { holiday2026 } from "@/content/events/holiday-2026";
import { DISPLAY_POLL_MS, DisplayView, SCREEN_POLL_MS } from "./display-view";
import { PLAYERS_MS, REVEAL_MS } from "./reveal";

vi.mock("@/components/motion/confetti", () => ({
  fireConfetti: vi.fn(),
  fireRaffleConfetti: vi.fn(),
}));

const row = (id: string, rank: number, nickname: string, points: number) => ({
  id,
  rank,
  nickname,
  points,
});
const award = (id: string, nickname: string, points: number, reason: string, at: number) => ({
  id,
  nickname,
  points,
  reason,
  at,
});

let liveScreen = "leaderboard";

function serve(...responses: unknown[]) {
  let i = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        url.includes("/live")
          ? Response.json({ active: false, serverNow: 0, screen: liveScreen })
          : url.endsWith("/slideshow")
            ? Response.json({ photos: [], folder: true })
            : Response.json({
                hidden: false,
                phase: "individual",
                teams: [],
                ...(responses[Math.min(i++, responses.length - 1)] as object),
              }),
      ),
    ),
  );
}

const show = () =>
  render(
    <PackRoot styleRef={holiday2026.style}>
      <DisplayView
        slug="holiday-2026"
        name="Nova Wushu Holiday Party"
        joinUrl="https://example.app/join?code=WUSH7"
        shortUrl="example.app/join/WUSH7"
      />
    </PackRoot>,
  );

const next = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(DISPLAY_POLL_MS);
  });
};

afterEach(() => {
  liveScreen = "leaderboard";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("DisplayView", () => {
  test("S24-AC9: the host's switch puts the Showdown screen on the TV in place of the slideshow, and back", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    localStorage.clear();
    liveScreen = "slideshow";
    serve({
      phase: "team",
      players: [],
      recent: [],
      teams: [{ id: "t1", rank: 1, name: "Reds", color: 1, points: 90 }],
    });
    show();
    expect(await screen.findByRole("region", { name: "Join the party" })).toBeInTheDocument();
    liveScreen = "showdown";
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SCREEN_POLL_MS);
    });
    // The first time in the night, the teams come on first (S24-AC12), then the menu.
    expect(await screen.findByRole("list", { name: "Teams in this showdown" })).toHaveTextContent(
      "Reds",
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TEAM_IN_MS + TEAMS_HOLD_MS);
    });
    expect(await screen.findByRole("heading", { name: "Showdowns" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Team standings" })).toHaveTextContent("Reds");
    expect(screen.queryByRole("region", { name: "Join the party" })).toBeNull();
    liveScreen = "slideshow";
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SCREEN_POLL_MS);
    });
    expect(await screen.findByRole("region", { name: "Join the party" })).toBeInTheDocument();
  });

  test("S05-AC8: until the TV knows what the host put on, it shows only the banner: no slideshow flashes up first", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const waiting: ((r: Response) => void)[] = [];
    let held = true;
    const board = () => Response.json({ active: false, serverNow: 0, screen: "leaderboard" });
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        url.includes("/live")
          ? held
            ? new Promise<Response>((resolve) => {
                waiting.push(resolve);
              })
            : Promise.resolve(board())
          : Promise.resolve(
              url.endsWith("/slideshow")
                ? Response.json({ photos: [], folder: true })
                : Response.json({
                    hidden: false,
                    phase: "individual",
                    teams: [],
                    players: [row("p1", 1, "Ann", 50)],
                    recent: [],
                  }),
            ),
      ),
    );
    show();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(screen.getByText("Nova Wushu Holiday Party")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Join the party" })).toBeNull();
    expect(screen.queryByRole("main", { name: "Slideshow" })).toBeNull();
    await act(async () => {
      held = false;
      for (const w of waiting) w(board());
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(await screen.findByRole("main", { name: "Leaderboard" })).toBeInTheDocument();
    expect(screen.queryByRole("main", { name: "Slideshow" })).toBeNull();
  });

  test("S05-AC8: switching to the Leaderboard fetches the standings at once, so ending the night goes straight to Champions with no reveal first", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    localStorage.clear();
    let ended = false;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          url.includes("/live")
            ? Response.json({ active: false, serverNow: 0, screen: liveScreen })
            : url.endsWith("/slideshow")
              ? Response.json({ photos: [], folder: true })
              : Response.json({
                  hidden: false,
                  phase: "team",
                  players: [row("p1", 1, "Ann", 50)],
                  recent: [],
                  teams: [
                    { id: "t1", rank: 1, name: "Reds", color: 2, points: 300 },
                    { id: "t2", rank: 2, name: "Blues", color: 3, points: 100 },
                  ],
                  ...(ended
                    ? {
                        finale: {
                          points: 300,
                          teams: [
                            { teamId: "t1", name: "Reds", color: 2, selfie: null, stickers: [] },
                          ],
                        },
                      }
                    : {}),
                }),
        ),
      ),
    );
    liveScreen = "slideshow";
    show();
    expect(await screen.findByRole("region", { name: "Join the party" })).toBeInTheDocument();
    // The host ends the night: the screen switches before the next standings poll is due.
    ended = true;
    liveScreen = "leaderboard";
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SCREEN_POLL_MS);
    });
    expect(screen.queryByRole("region", { name: "Team podium" })).toBeNull();
    expect(screen.queryByText("Tonight's results")).toBeNull();
    expect(await screen.findByRole("region", { name: "Champions" })).toBeInTheDocument();
  });

  test("S24-AC17: when a showdown comes to its final step, the TV fetches the standings at once and rolls from them, never from older totals", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    localStorage.setItem("gm-met-teams:holiday-2026", "t1,t2");
    let step = "results";
    let paid = false;
    const view = () => ({
      active: true,
      serverNow: Date.now(),
      screen: "showdown",
      session: {
        id: "s",
        gameId: "g",
        type: "tap",
        title: "Tap Off",
        step,
        round: 1,
        rounds: 1,
        revision: 1,
      },
      demo: "",
      teams: [
        { id: "t1", name: "Reds", color: 2, score: 50, roundPoints: 50 },
        { id: "t2", name: "Blues", color: 3, score: 0, roundPoints: 0 },
      ],
      game: null,
      you: null,
    });
    const standings = vi.fn(() =>
      Response.json({
        hidden: false,
        phase: "team",
        players: [],
        recent: [],
        teams: [
          { id: "t1", rank: 1, name: "Reds", color: 2, points: paid ? 150 : 100 },
          { id: "t2", rank: 2, name: "Blues", color: 3, points: 100 },
        ],
      }),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          url.includes("/live")
            ? Response.json(view())
            : url.endsWith("/slideshow")
              ? Response.json({ photos: [], folder: true })
              : standings(),
        ),
      ),
    );
    show();
    await screen.findByRole("region", { name: "Tap Off on the TV" });
    // The showdown's points land on the totals, and the host moves to the final step
    // before the TV's next standings poll is due.
    paid = true;
    step = "final";
    const before = standings.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(standings.mock.calls.length).toBeGreaterThan(before);
    const rows = await screen.findByRole("list", { name: "Team standings" });
    // Reds held at 100 before the roll: the 50 from this showdown rolls on top.
    expect(within(rows).getByRole("listitem", { name: /Reds, 100 points/ })).toBeInTheDocument();
    localStorage.clear();
  });

  test("S31-AC3: once the event ends, the TV shows the winning team's selfie with its stickers; a tie shows each", async () => {
    const team = (id: string, name: string) => ({
      teamId: id,
      name,
      color: 2,
      selfie: { url: `https://blob.test/${id}.jpg`, width: 1200, height: 900 },
      stickers: [{ id: "s1", kind: "santa-hat", x: 0.5, y: 0.2, size: 0.3, angle: 0, flip: false }],
    });
    serve({
      phase: "team",
      players: [],
      recent: [],
      teams: [{ id: "t1", rank: 1, name: "Reds", color: 2, points: 300 }],
      finale: { points: 300, teams: [team("t1", "Reds"), team("t2", "Blues")] },
    });
    show();
    const champions = await screen.findByRole("region", { name: "Champions" });
    expect(within(champions).getByRole("img", { name: "Reds, dressed up" })).toBeInTheDocument();
    expect(within(champions).getByRole("img", { name: "Blues, dressed up" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Team standings" })).toBeNull();
    // Beside them, every team's final place, not a dead QR code or the latest points.
    expect(screen.getByRole("list", { name: "Final standings" })).toHaveTextContent("Reds");
    expect(screen.queryByRole("region", { name: "Join the party" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Latest points" })).toBeNull();
  });

  test("S31-AC6: ending the night goes from the slideshow straight to the Champions, never a flash of the reveal", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    liveScreen = "slideshow";
    const teams = [{ id: "t1", rank: 1, name: "Reds", color: 2, points: 300 }];
    const live = { phase: "team", players: [row("p1", 1, "Mai", 60)], recent: [], teams };
    const ended = {
      ...live,
      finale: {
        points: 300,
        teams: [{ teamId: "t1", name: "Reds", color: 2, selfie: null, stickers: [] }],
      },
    };
    serve(live, ended);
    show();
    expect(await screen.findByRole("region", { name: "Join the party" })).toBeInTheDocument();
    // End the night: the TV's screen switches to the leaderboard before its standings
    // poll knows the night is over. It fetches the standings at once and waits for them.
    liveScreen = "leaderboard";
    const seen: string[] = [];
    const watch = new MutationObserver(() => {
      if (screen.queryByRole("list", { name: "Team podium" })) seen.push("reveal");
    });
    watch.observe(document.body, { childList: true, subtree: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SCREEN_POLL_MS);
    });
    expect(await screen.findByRole("region", { name: "Champions" })).toBeInTheDocument();
    watch.disconnect();
    expect(seen).toEqual([]);
  });

  test("S05-AC3 S35-AC11: the slideshow shows the QR code and the short URL; the QR code carries the join code, so no code is shown", async () => {
    liveScreen = "slideshow";
    serve({ players: [], recent: [] });
    show();
    const join = await screen.findByRole("region", { name: "Join the party" });
    expect(
      within(join).getByRole("img", { name: "QR code for example.app/join/WUSH7" }),
    ).toBeInTheDocument();
    expect(join).toHaveTextContent("Scan to join");
    expect(join).toHaveTextContent("example.app/join/WUSH7");
    expect(join).not.toHaveTextContent(/Code/);
  });

  test("S35-AC12: the leaderboard has no QR code and no latest points", async () => {
    serve({ players: [row("p1", 1, "Mai", 60)], recent: [award("a1", "Mai", 60, "Trivia", 1)] });
    show();
    expect(await screen.findByRole("list", { name: "Leaderboard" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Join the party" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Latest points" })).toBeNull();
  });

  test("S05-AC3: clicking the QR code shows it big in the middle of the TV; a click closes it", async () => {
    liveScreen = "slideshow";
    serve({ players: [], recent: [] });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Show the QR code big" }));
    const big = screen.getByRole("dialog", { name: "Scan to join" });
    expect(
      within(big).getByRole("img", { name: "Big QR code for example.app/join/WUSH7" }),
    ).toBeInTheDocument();
    fireEvent.click(big);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("S05-AC5 S35-AC11: on the slideshow, new awards since the last update become toasts, none at first", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    liveScreen = "slideshow";
    const first = {
      players: [row("p1", 1, "Mai", 60)],
      recent: [award("a1", "Mai", 60, "Holiday Trivia", 1)],
    };
    const second = {
      players: [row("p1", 1, "Mai", 70), row("p2", 2, "Bao", 40)],
      recent: [
        award("a3", "Bao", 40, "Holiday Trivia", 3),
        award("a2", "Mai", 10, "Holiday Trivia · new best", 2),
        ...first.recent,
      ],
    };
    serve(first, second);
    show();
    const top = await screen.findByRole("list", { name: "Top players" });
    expect(within(top).getByText("Mai")).toBeInTheDocument();
    expect(screen.queryByText(/Mai \+60/)).toBeNull();
    await next();
    expect(await screen.findByText("Mai +10 · Holiday Trivia · new best")).toBeInTheDocument();
    expect(screen.getByText("Bao +40 · Holiday Trivia")).toBeInTheDocument();
  });

  test("S05-AC4: the top three stand on a podium, the rest of the top ten in rows below, sized to fit any screen", async () => {
    serve({
      players: Array.from({ length: 10 }, (_, i) =>
        row(`p${String(i)}`, i + 1, `P${String(i + 1)}`, 100 - i),
      ),
      recent: [],
    });
    const { container } = show();
    const board = await screen.findByRole("list", { name: "Leaderboard" });
    const podium = [...board.querySelectorAll("[data-podium]")];
    expect(
      podium.map((li) => [li.getAttribute("aria-label"), li.getAttribute("data-podium")]),
    ).toEqual([
      ["1. P1, 100 points", "1"],
      ["2. P2, 99 points", "2"],
      ["3. P3, 98 points", "3"],
    ]);
    const rest = within(board).getByRole("list", { name: "Places 4 and below" });
    expect(within(rest).getAllByRole("listitem")).toHaveLength(7);
    expect(within(rest).getByLabelText("10. P10, 91 points")).toBeInTheDocument();
    // The page scales with the screen's height as well as its width, so nothing is cut off.
    expect(container.querySelector("style")?.textContent).toMatch(/min\(1\.2vw,2\.1vh\)/);
  });

  test("S05-AC4: only a score stands on the podium, so at 0-0 nobody looks like they're winning", async () => {
    serve({
      players: [row("p1", 1, "Mai", 0), row("p2", 1, "Bao", 0), row("p3", 1, "Lan", 0)],
      recent: [],
    });
    show();
    const board = await screen.findByRole("list", { name: "Leaderboard" });
    expect(board.querySelectorAll("[data-podium]")).toHaveLength(0);
    expect(within(board).getByLabelText("1. Bao, 0 points")).toBeInTheDocument();
  });

  test("S05-AC1: tied players share a rank on the bars", async () => {
    serve({
      players: [row("p1", 1, "Mai", 60), row("p2", 2, "Bao", 40), row("p3", 2, "Lan", 40)],
      recent: [],
    });
    show();
    expect(await screen.findByLabelText("2. Lan, 40 points")).toBeInTheDocument();
    expect(screen.getByLabelText("2. Bao, 40 points")).toBeInTheDocument();
  });

  test("S05-AC6: a new leader gets a callout", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve(
      { players: [row("p1", 1, "Mai", 60), row("p2", 2, "Bao", 40)], recent: [] },
      {
        players: [row("p2", 1, "Bao", 90), row("p1", 2, "Mai", 60)],
        recent: [award("a2", "Bao", 50, "Holiday Trivia · new best", 2)],
      },
    );
    show();
    await screen.findByText("Mai");
    await next();
    expect(await screen.findByText("Bao takes the lead!")).toBeInTheDocument();
  });

  test("an empty board invites people to join", async () => {
    serve({ players: [], recent: [] });
    show();
    expect(await screen.findByText(/No scores yet/)).toBeInTheDocument();
  });

  test("S35-AC13: the leaderboard reveals the top players, then the teams third, second and first, then the rest", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const teams = [
      { id: "t1", rank: 1, name: "Dragons", color: 1, points: 300 },
      { id: "t2", rank: 2, name: "Cranes", color: 2, points: 200 },
      { id: "t3", rank: 3, name: "Tigers", color: 3, points: 100 },
      { id: "t4", rank: 4, name: "Snakes", color: 4, points: 50 },
    ];
    serve({ phase: "team", teams, players: [row("p1", 1, "Mai", 60)], recent: [] });
    show();
    expect(await screen.findByRole("list", { name: "Top players" })).toHaveTextContent("Mai");
    const podium = screen.getByRole("list", { name: "Team podium" });
    const names = () =>
      within(podium)
        .getAllByRole("listitem")
        .map((li) => li.getAttribute("aria-label"));
    // Face down at first, with no announcer's lines (Khai, 2026-12-19); 4th place and
    // below stay hidden until the winners are out, so they don't give the order away.
    expect(names()).toEqual(["1st place", "2nd place", "3rd place"]);
    expect(screen.queryByRole("list", { name: "Places 4 and below" })).toBeNull();
    expect(screen.queryByText("Tonight's results")).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PLAYERS_MS);
    });
    expect(names()).toEqual(["1st place", "2nd place", "3rd place: Tigers, 100 points"]);
    expect(screen.queryByRole("list", { name: "Places 4 and below" })).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REVEAL_MS);
    });
    expect(names()[1]).toBe("2nd place: Cranes, 200 points");
    expect(names()[0]).toBe("1st place");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REVEAL_MS);
    });
    expect(names()[0]).toBe("1st place: Dragons, 300 points");
    expect(screen.queryByText("And the winners are…")).toBeNull();
    expect(screen.getByRole("list", { name: "Places 4 and below" })).toHaveTextContent("Snakes");
  });

  test("S03-AC8: donations show as toasts on the slideshow", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    liveScreen = "slideshow";
    const teams = [{ id: "t1", rank: 1, name: "Dragons", color: 1, points: 200 }];
    serve(
      { phase: "team", teams, players: [row("p1", 1, "Mai", 60)], recent: [] },
      {
        phase: "team",
        teams,
        players: [row("p1", 1, "Mai", 60)],
        recent: [{ ...award("d1", "Dragons", 50, "Donation", 3), from: "Mai" }],
      },
    );
    show();
    expect(await screen.findByRole("list", { name: "Top players" })).toBeInTheDocument();
    await next();
    expect(await screen.findByText("Mai gave 50 to Dragons")).toBeInTheDocument();
  });

  test("S07-AC11: hidden on the TV, the board says scores are secret, with no toasts or latest points", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve(
      { hidden: true, players: [], recent: [] },
      { hidden: true, players: [], recent: [] },
      {
        hidden: false,
        players: [row("p1", 1, "Mai", 60)],
        recent: [award("a1", "Mai", 60, "Holiday Trivia", 1)],
      },
    );
    show();
    expect(await screen.findByText("Scores are secret for now")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Latest points" })).toBeNull();
    await next();
    await next();
    // Shown again: the board is back, and old awards aren't replayed as toasts.
    expect(await screen.findByRole("list", { name: "Leaderboard" })).toBeInTheDocument();
    expect(screen.queryByText(/Mai \+60/)).toBeNull();
  });
});
