import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { PackRoot } from "@/components/packs/judges-table/root";
import { holiday2026 } from "@/content/events/holiday-2026";
import type { AdminLiveView, LiveView } from "@/lib/live";
import { setReducedMotion } from "@/tests/motion";
import { DemoFrame } from "./demo-frame";
import { GameMenu, TvHostBar, TvViewMenu } from "./game-menu";
import { LiveCard, LiveControls } from "./live-controls";
import { LivePanel } from "./live-phone";
import { LiveTv, ShowdownScreen, standingsRows, TEAM_IN_MS, TEAMS_HOLD_MS } from "./live-tv";
import { ANSWERS_MS, REVEAL_WAIT_MS, Reveal, RevealWait, TRUTH_MS } from "./games/shared";
import { STANDINGS_HOLD_MS, STANDINGS_ROLL_MS, StandingsUpdate } from "./standings-update";
import { LIVE_RENDERERS } from "./renderers";
import type { ActiveLiveView, LiveRenderer } from "./types";
import { usePoll } from "@/components/leaderboard/use-poll";
import {
  crossingPath,
  FAST_POLL_MS,
  IDLE_POLL_MS,
  LIVE_POLL_MS,
  SIGNAL_FALLBACK_MS,
  useLive,
} from "./use-live";

const wrap = (ui: React.ReactNode) =>
  render(<PackRoot styleRef={holiday2026.style}>{ui}</PackRoot>);

const stand: LiveRenderer = {
  Tv: () => <p>tv board</p>,
  Controller: ({ send }) => (
    <button type="button" onClick={() => void send("tap")}>
      Tap
    </button>
  ),
  Demo: ({ still }) => <p>{still ? "still frame" : "moving demo"}</p>,
};

const active = (over: Partial<ActiveLiveView> = {}): ActiveLiveView => ({
  active: true,
  serverNow: 0,
  screen: "showdown",
  session: {
    id: "s",
    gameId: "g",
    type: "tap",
    title: "Tap Off",
    step: "play",
    round: 1,
    rounds: 3,
    revision: 1,
  },
  demo: "Tap when it says go.",
  teams: [
    { id: "t1", name: "Reds", color: 1, score: 40, roundPoints: null },
    { id: "t2", name: "Blues", color: 2, score: 10, roundPoints: null },
  ],
  game: null,
  you: null,
  ...over,
});

const idle: LiveView = { active: false, serverNow: 0, screen: "showdown" };

const adminView = (over: Partial<AdminLiveView> = {}): AdminLiveView =>
  ({
    active: false,
    serverNow: 0,
    screen: "slideshow",
    next: null,
    games: [
      { id: "g1", title: "Tap Off", type: "tap", blocked: null },
      { id: "g2", title: "Pairs", type: "pairs", blocked: "This game needs at least 3 teams." },
    ],
    played: [],
    ...over,
  }) as AdminLiveView;

describe("live hooks (spec 11)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function Probe({ load }: { load: () => Promise<{ ok: true; data: LiveView }> }) {
    const { view, serverNow } = useLive(load);
    return (
      <p>
        {view?.active ? "on" : "off"} {Math.round(serverNow() / 1000)}
      </p>
    );
  }

  test("S11-AC4: polls about every 700 ms while a game runs, every 4 s otherwise, and not while hidden", async () => {
    let on = false;
    const load = vi.fn((): Promise<{ ok: true; data: LiveView }> =>
      Promise.resolve({
        ok: true,
        data: on ? active({ serverNow: Date.now() }) : { ...idle, serverNow: Date.now() },
      }),
    );
    render(<Probe load={load} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(IDLE_POLL_MS);
    });
    expect(load).toHaveBeenCalledTimes(2);
    on = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(IDLE_POLL_MS);
    });
    const before = load.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_POLL_MS * 3);
    });
    expect(load.mock.calls.length - before).toBeGreaterThanOrEqual(3);
    // A hidden tab stops asking.
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    const hidden = load.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_POLL_MS * 5);
    });
    expect(load.mock.calls.length).toBe(hidden);
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
  });

  test("S27-AC7: the TV polls about every 300 ms while Memory Path is played, so a step shows at once", async () => {
    const path = active({ session: { ...active().session, type: "path" } });
    expect(crossingPath(path)).toBe(true);
    expect(crossingPath(active())).toBe(false);
    expect(crossingPath({ ...path, session: { ...path.session, step: "results" } })).toBe(false);
    expect(FAST_POLL_MS).toBeLessThanOrEqual(300);
    const load = vi.fn((): Promise<{ ok: true; data: LiveView }> =>
      Promise.resolve({ ok: true, data: path }),
    );
    function Fast() {
      const { view } = useLive(load, { fast: crossingPath });
      return <p>{view?.active ? "on" : "off"}</p>;
    }
    render(<Fast />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const before = load.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(FAST_POLL_MS * 6);
    });
    expect(load.mock.calls.length - before).toBeGreaterThanOrEqual(5);
  });

  test("S11-AC10: listening to its signal, a screen fetches when the signal moves and otherwise only every 30 s; without it, it polls as before", async () => {
    let on = false;
    const load = vi.fn((): Promise<{ ok: true; data: LiveView }> =>
      Promise.resolve({ ok: true, data: on ? active() : { ...idle, serverNow: Date.now() } }),
    );
    function Listening({ signal }: { signal: number | null }) {
      const { view } = useLive(load, { signal });
      return <p>{view?.active ? "on" : "off"}</p>;
    }
    const { rerender } = render(<Listening signal={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(load).toHaveBeenCalledTimes(1);
    // A game starting doesn't speed it up: the signal says when to fetch.
    on = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SIGNAL_FALLBACK_MS - 100);
    });
    expect(load).toHaveBeenCalledTimes(1);
    rerender(<Listening signal={2} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    // The signal fetched (and the round's own start may fetch once more, on the server clock).
    expect(load.mock.calls.length).toBeGreaterThanOrEqual(2);
    // The fallback poll still runs.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SIGNAL_FALLBACK_MS);
    });
    expect(load.mock.calls.length).toBeGreaterThanOrEqual(3);
    // Lost the signal: back to polling at the old rates.
    rerender(<Listening signal={null} />);
    const before = load.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(IDLE_POLL_MS * 3);
    });
    expect(load.mock.calls.length - before).toBeGreaterThanOrEqual(3);
  });

  test("S11-AC10: a poll that listens to a signal loads when it moves, and every 30 s at most otherwise", async () => {
    const load = vi.fn(() => Promise.resolve({ n: 1 }));
    function Board({ signal }: { signal: number | null }) {
      usePoll(load, 3000, undefined, signal);
      return null;
    }
    const { rerender } = render(<Board signal={5} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000 * 5);
    });
    expect(load).toHaveBeenCalledTimes(1);
    rerender(<Board signal={6} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(load).toHaveBeenCalledTimes(2);
  });

  test("S11-AC5: the device's clock follows the server's time from the replies", async () => {
    vi.setSystemTime(1_000_000);
    const load = (): Promise<{ ok: true; data: LiveView }> =>
      Promise.resolve({ ok: true, data: { ...idle, serverNow: 61_000_000 } });
    render(<Probe load={load} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText(/off 61000/)).toBeInTheDocument();
  });
});

describe("live replies in order (spec 11)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  type Reply = { ok: true; data: LiveView };
  /** Replies the test hands out by hand, in any order. */
  function manual() {
    const pending: ((r: Reply) => void)[] = [];
    const load = vi.fn(
      () =>
        new Promise<Reply>((resolve) => {
          pending.push(resolve);
        }),
    );
    return { load, pending };
  }
  const at = (serverNow: number, round: number): Reply => ({
    ok: true,
    data: active({ serverNow, session: { ...active().session, round } }),
  });

  function Shown({
    load,
    onGame,
    expose,
  }: {
    load: () => Promise<Reply>;
    onGame?: () => void;
    expose?: (show: (v: LiveView) => void) => void;
  }) {
    const { view, show } = useLive(load);
    expose?.(show);
    const game = view?.active ? view.game : null;
    useEffect(() => {
      onGame?.();
    }, [game, onGame]);
    return <p>{view?.active ? `round ${String(view.session.round)}` : "nothing"}</p>;
  }

  test("S11-AC9: a slow reply that lands after a newer one is dropped, so the screen never flips back", async () => {
    const { load, pending } = manual();
    render(<Shown load={load} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    pending[0]?.(at(1000, 1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_POLL_MS);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_POLL_MS);
    });
    // Two polls in flight: the later one answers first.
    const [older, newer] = pending.slice(-2);
    newer?.(at(3000, 3));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("round 3")).toBeInTheDocument();
    older?.(at(2000, 2));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("round 3")).toBeInTheDocument();
  });

  test("S11-AC9: a poll built before the device's own action's reply doesn't undo it", async () => {
    const { load, pending } = manual();
    let show: (v: LiveView) => void = () => undefined;
    render(
      <Shown
        load={load}
        expose={(s) => {
          show = s;
        }}
      />,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    pending[0]?.(at(1000, 1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_POLL_MS);
    });
    // The action's reply comes back; then the poll sent before it lands.
    act(() => {
      show(at(2500, 2).data);
    });
    pending.at(-1)?.(at(2000, 1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText("round 2")).toBeInTheDocument();
  });

  test("S11-AC9: a poll that changes nothing in the game leaves the game the same object, so nothing restarts", async () => {
    const { load, pending } = manual();
    const onGame = vi.fn();
    const game = { board: [1, 2, 3] };
    render(<Shown load={load} onGame={onGame} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    pending[0]?.({ ok: true, data: active({ serverNow: 1000, game: { ...game } }) });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_POLL_MS);
    });
    pending.at(-1)?.({ ok: true, data: active({ serverNow: 1700, game: { ...game } }) });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(onGame).toHaveBeenCalledTimes(2); // null, then the game: never again for a copy
  });
});

describe("captain and member phones (spec 24)", () => {
  test("S24-AC3: the captain's phone is the controller during play and sends moves", async () => {
    const user = userEvent.setup();
    const send = vi.fn(() => Promise.resolve());
    wrap(
      <LivePanel
        view={active({ you: { teamId: "t1", captain: true } })}
        serverNow={() => 0}
        send={send}
        busy={false}
        error={null}
        renderers={{ tap: stand }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Tap" }));
    expect(send).toHaveBeenCalledWith("tap");
  });

  test("S24-AC4: at the intro the captain's phone says it's the controller and what to do on it", () => {
    wrap(
      <LivePanel
        view={active({
          you: { teamId: "t1", captain: true },
          session: { ...active().session, step: "intro", round: 0 },
        })}
        serverNow={() => 0}
        send={vi.fn()}
        busy={false}
        error={null}
        renderers={{ tap: { ...stand, you: "Tap Stop here when your team says so." } }}
      />,
    );
    expect(screen.getByText("You're the controller")).toBeInTheDocument();
    expect(screen.getByText("Tap Stop here when your team says so.")).toBeInTheDocument();
  });

  test("S24-AC3: other phones show Watch the TV with their team's points, and no controls", () => {
    wrap(
      <LivePanel
        view={active({ you: { teamId: "t1", captain: false } })}
        serverNow={() => 0}
        send={vi.fn()}
        busy={false}
        error={null}
        renderers={{ tap: stand }}
      />,
    );
    const watch = screen.getByRole("region", { name: "Watch the TV" });
    expect(within(watch).getByText("Reds")).toBeInTheDocument();
    expect(within(watch).getByText("40")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tap" })).not.toBeInTheDocument();
  });

  test("S24-AC3: at a round's results the rest of the team sees what the team scored, on the phone", () => {
    wrap(
      <LivePanel
        view={active({
          you: { teamId: "t1", captain: false },
          session: { ...active().session, step: "results" },
          teams: [
            { id: "t1", name: "Reds", color: 1, score: 75, roundPoints: 35 },
            { id: "t2", name: "Blues", color: 2, score: 10, roundPoints: 0 },
          ],
        })}
        serverNow={() => 0}
        send={vi.fn()}
        busy={false}
        error={null}
        renderers={{ tap: stand }}
      />,
    );
    const watch = screen.getByRole("region", { name: "Watch the TV" });
    expect(within(watch).getByText("+35 this round")).toBeInTheDocument();
    expect(within(watch).getByText("75")).toBeInTheDocument();
  });
});

describe("the TV (spec 24)", () => {
  afterEach(() => {
    setReducedMotion(false);
    vi.useRealTimers();
  });

  test("S24-AC12: the first time the TV comes to the Showdown screen, the teams come on one at a time without scores; after that, never again", () => {
    vi.useFakeTimers();
    localStorage.clear();
    const intro = active({ session: { ...active().session, step: "intro", round: 0 } });
    const screenAt = () => (
      <ShowdownScreen
        slug="party"
        view={intro}
        serverNow={() => 0}
        totals={[]}
        renderers={{ tap: stand }}
      />
    );
    const { unmount } = wrap(screenAt());
    const teams = screen.getByRole("list", { name: "Teams in this showdown" });
    expect(within(teams).getByText("Reds")).toBeInTheDocument();
    expect(within(teams).getByText("Blues")).toBeInTheDocument();
    expect(teams).not.toHaveTextContent(/40|10/);
    expect(screen.queryByText("moving demo")).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2 * TEAM_IN_MS + TEAMS_HOLD_MS);
    });
    expect(screen.queryByRole("list", { name: "Teams in this showdown" })).not.toBeInTheDocument();
    expect(screen.getByText("moving demo")).toBeInTheDocument();
    unmount();
    // Back on the Showdown screen later, or the next showdown's intro: straight to the game.
    const { unmount: again } = wrap(screenAt());
    expect(screen.queryByRole("list", { name: "Teams in this showdown" })).not.toBeInTheDocument();
    expect(screen.getByText("moving demo")).toBeInTheDocument();
    again();
    // A showdown's own intro never opens on the teams.
    wrap(<LiveTv view={intro} serverNow={() => 0} renderers={{ tap: stand }} />);
    expect(screen.queryByRole("list", { name: "Teams in this showdown" })).not.toBeInTheDocument();
    expect(screen.getByText("moving demo")).toBeInTheDocument();
  });

  test("S24-AC18: between rounds of a showdown the TV never brings the teams on again, even on a TV that can't store or was reloaded mid-intro", () => {
    vi.useFakeTimers();
    localStorage.clear();
    const teamsList = () => screen.queryByRole("list", { name: "Teams in this showdown" });
    const at = (slug: string, view: LiveView) => (
      <ShowdownScreen
        slug={slug}
        view={view}
        serverNow={() => 0}
        totals={[]}
        renderers={{ tap: stand }}
      />
    );
    const intro = active({ session: { ...active().session, step: "intro", round: 0 } });
    const round2 = active({ session: { ...active().session, step: "play", round: 2 } });
    const results = active({ session: { ...active().session, step: "results", round: 2 } });

    // Coming to the screen mid-showdown: straight to the game, never the teams.
    const mid = wrap(at("mid", round2));
    expect(teamsList()).not.toBeInTheDocument();
    expect(screen.getByText("tv board")).toBeInTheDocument();
    mid.unmount();

    // The intro is cut short by the round starting: gone, and not back between rounds.
    const cut = wrap(at("cut", intro));
    expect(teamsList()).toBeInTheDocument();
    cut.rerender(<PackRoot styleRef={holiday2026.style}>{at("cut", round2)}</PackRoot>);
    expect(teamsList()).not.toBeInTheDocument();
    cut.rerender(<PackRoot styleRef={holiday2026.style}>{at("cut", results)}</PackRoot>);
    cut.rerender(<PackRoot styleRef={holiday2026.style}>{at("cut", idle)}</PackRoot>);
    expect(teamsList()).not.toBeInTheDocument();
    cut.unmount();

    // Reloaded part way through the intro: met already, so not again.
    const half = wrap(at("half", intro));
    expect(teamsList()).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(TEAM_IN_MS);
    });
    half.unmount();
    wrap(at("half", round2)).unmount();
    wrap(at("half", intro));
    expect(teamsList()).not.toBeInTheDocument();
  });

  test("S24-AC18: a TV whose browser can't store still meets the teams only once a page load", () => {
    vi.useFakeTimers();
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const intro = active({ session: { ...active().session, step: "intro", round: 0 } });
    const at = () => (
      <ShowdownScreen
        slug="nostore"
        view={intro}
        serverNow={() => 0}
        totals={[]}
        renderers={{ tap: stand }}
      />
    );
    const first = wrap(at());
    expect(screen.getByRole("list", { name: "Teams in this showdown" })).toBeInTheDocument();
    first.unmount();
    wrap(at());
    expect(screen.queryByRole("list", { name: "Teams in this showdown" })).not.toBeInTheDocument();
    get.mockRestore();
    set.mockRestore();
  });

  test('S24-AC14: the beats are quick: about 3 s from face down to the points (Khai, 2026-12-19: "a bit slow")', () => {
    expect(REVEAL_WAIT_MS).toBe(1000);
    expect(ANSWERS_MS).toBe(1200);
    expect(TRUTH_MS).toBe(1000);
  });

  test("S24-AC14: a round's results come in beats: face down, each team's answer, the right answer, then the points", () => {
    vi.useFakeTimers();
    const results = active({
      session: { ...active().session, step: "results" },
      teams: [
        { id: "t1", name: "Reds", color: 1, score: 40, roundPoints: 30 },
        { id: "t2", name: "Blues", color: 2, score: 10, roundPoints: 10 },
      ],
    });
    const answers = (
      <RevealWait.Provider value={REVEAL_WAIT_MS}>
        <Reveal
          view={results}
          answer={(id) => (id === "t1" ? "12" : "9")}
          truth={<p>There were 12</p>}
        />
      </RevealWait.Provider>
    );
    const shownText = (text: string) => screen.getByText(text).closest("[aria-hidden]") === null;
    const points = () => screen.queryByRole("img", { name: "Reds this round: 30 points" });
    const { unmount } = wrap(answers);
    // Loading: every card face down.
    expect(shownText("Every answer is in…")).toBe(true);
    expect(screen.getByRole("list", { name: "Answers coming up" })).toBeInTheDocument();
    expect(shownText("12")).toBe(false);
    expect(shownText("There were 12")).toBe(false);
    // Then what each team said, the right answer still hidden.
    act(() => {
      vi.advanceTimersByTime(REVEAL_WAIT_MS);
    });
    expect(screen.getByRole("list", { name: "Answers" })).toBeInTheDocument();
    expect(shownText("12")).toBe(true);
    expect(shownText("9")).toBe(true);
    expect(shownText("There were 12")).toBe(false);
    expect(points()).toBeNull();
    // Then the right answer.
    act(() => {
      vi.advanceTimersByTime(ANSWERS_MS);
    });
    expect(shownText("There were 12")).toBe(true);
    expect(points()).toBeNull();
    // Then the points, with "+30" coming off the card.
    act(() => {
      vi.advanceTimersByTime(TRUTH_MS);
    });
    expect(points()).toBeInTheDocument();
    expect(screen.getByText("+30")).toBeInTheDocument();
    unmount();
    // Under reduced motion, and on a renderer alone, everything is there at once.
    setReducedMotion(true);
    const { unmount: gone } = wrap(answers);
    expect(points()).toBeInTheDocument();
    expect(shownText("There were 12")).toBe(true);
    gone();
    setReducedMotion(false);
    wrap(<Reveal view={results} answer={() => "1"} />);
    expect(screen.getByRole("list", { name: "Answers" })).toBeInTheDocument();
    expect(points()).toBeInTheDocument();
  });

  test("S24-AC4: the intro plays the game's demo with its one line, and holds a still frame under reduced motion", () => {
    const { unmount } = wrap(<DemoFrame renderer={stand} line="Tap when it says go." />);
    expect(screen.getByText("moving demo")).toBeInTheDocument();
    expect(screen.getByText("Tap when it says go.")).toBeInTheDocument();
    unmount();
    setReducedMotion(true);
    wrap(<DemoFrame renderer={stand} line="Tap when it says go." />);
    expect(screen.getByText("still frame")).toBeInTheDocument();
  });

  test("S24-AC9: between showdowns the Showdown screen shows the menu of showdowns, with no subtitles and the played ones marked, and the team standings; during one, the game", () => {
    const totals = [
      { id: "t1", name: "Reds", color: 1, points: 300 },
      { id: "t2", name: "Blues", color: 2, points: 500 },
    ];
    const menu = [
      { id: "fly", title: "Fly-by Count", type: "flyby" },
      { id: "nerve", title: "Share or Snatch", type: "snatch" },
    ];
    const { unmount } = wrap(
      <ShowdownScreen
        view={{ ...idle, finished: ["nerve"] }}
        serverNow={() => 0}
        totals={totals}
        renderers={{ tap: stand }}
        menu={menu}
      />,
    );
    const showdowns = screen.getByRole("region", { name: "Showdowns" });
    expect(showdowns).toHaveTextContent("Fly-by Count");
    expect(showdowns).toHaveTextContent("Share or SnatchPlayed");
    expect(showdowns).not.toHaveTextContent("Fly-by CountPlayed");
    expect(showdowns).not.toHaveTextContent("Like");
    // Not signed in as the host: nothing to tap.
    expect(screen.queryByRole("button", { name: /Start/ })).toBeNull();
    expect(screen.getByRole("region", { name: "Team standings" })).toHaveTextContent(/Blues.*Reds/);
    unmount();
    wrap(
      <ShowdownScreen
        view={active()}
        serverNow={() => 0}
        totals={totals}
        renderers={{ tap: stand }}
      />,
    );
    expect(screen.getByText("tv board")).toBeInTheDocument();
  });

  test("S24-AC16: when a TV that has met the teams gets its standings after the Showdown screen came on, the menu stays put: nothing on it starts over", () => {
    localStorage.setItem("gm-met-teams:party", "t1,t2");
    const menu = [{ id: "fly", title: "Fly-by Count", type: "flyby" }];
    const at = (totals: { id: string; name: string; color: number; points: number }[]) => (
      <PackRoot styleRef={holiday2026.style}>
        <ShowdownScreen
          slug="party"
          view={idle}
          serverNow={() => 0}
          totals={totals}
          renderers={{ tap: stand }}
          menu={menu}
        />
      </PackRoot>
    );
    const { rerender } = render(at([]));
    const before = screen.getByRole("region", { name: "Showdowns" });
    rerender(
      at([
        { id: "t1", name: "Reds", color: 1, points: 300 },
        { id: "t2", name: "Blues", color: 2, points: 500 },
      ]),
    );
    expect(screen.queryByRole("list", { name: "Teams in this showdown" })).toBeNull();
    expect(screen.getByRole("region", { name: "Showdowns" })).toBe(before);
    localStorage.clear();
  });

  test("S24-AC9: a TV signed in as the host starts a showdown from the menu, and steps it with its own buttons", async () => {
    const user = userEvent.setup();
    const act = vi.fn();
    const host = {
      act,
      busy: false,
      next: "Start round 1",
      nextInMs: null,
      at: { step: "intro", round: 0 },
      blocked: { fly: null, path: "This game needs at least 2 teams." },
    };
    const menu = [
      { id: "fly", title: "Fly-by Count", type: "flyby" },
      { id: "path", title: "Memory Path", type: "path" },
    ];
    const { unmount } = wrap(<GameMenu games={menu} totals={[]} host={host} />);
    await user.click(screen.getByRole("button", { name: "Start Fly-by Count" }));
    expect(act).toHaveBeenCalledWith({ action: "start", gameId: "fly" });
    expect(screen.getByRole("button", { name: "Start Memory Path" })).toBeDisabled();
    expect(screen.getByText("This game needs at least 2 teams.")).toBeInTheDocument();
    unmount();
    wrap(<TvHostBar host={host} running screen="showdown" />);
    await user.click(screen.getByRole("button", { name: "Start round 1" }));
    // Next says the step it was pressed on, so a late press does nothing.
    expect(act).toHaveBeenCalledWith({ action: "next", at: { step: "intro", round: 0 } });
    // End early asks twice, so a slip next to Next can't end the showdown.
    await user.click(screen.getByRole("button", { name: "End early" }));
    expect(act).not.toHaveBeenLastCalledWith({ action: "end" });
    await user.click(screen.getByRole("button", { name: "Yes, end it" }));
    expect(act).toHaveBeenCalledWith({ action: "end" });
  });

  test("S35-AC10: the banner's holly opens the TV's views menu; mid-round only the showdown can be picked", async () => {
    const user = userEvent.setup();
    const act = vi.fn();
    const host = {
      act,
      busy: false,
      next: null,
      nextInMs: null,
      at: null,
      blocked: {},
      raffle: null,
    };
    const { unmount } = wrap(
      <TvViewMenu host={host} running={false} screen="slideshow" icon={<span>holly</span>} />,
    );
    await user.click(screen.getByRole("button", { name: "TV views" }));
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((i) => i.textContent)).toEqual([
      "Slideshow",
      "Leaderboard",
      "Showdowns",
      "Raffle",
    ]);
    expect(items[0]).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("menuitemradio", { name: "Raffle" }));
    expect(act).toHaveBeenCalledWith({ action: "screen", screen: "raffle" });
    expect(screen.queryByRole("menu")).toBeNull();
    unmount();
    wrap(
      <TvViewMenu
        host={{ ...host, at: { step: "play", round: 1 } }}
        running
        screen="showdown"
        icon={null}
      />,
    );
    await user.click(screen.getByRole("button", { name: "TV views" }));
    expect(screen.getByRole("menuitemradio", { name: "Slideshow" })).toBeDisabled();
    expect(screen.getByText("Other views after this round")).toBeInTheDocument();
  });

  test("S35-AC10: the TV's host bar shows only the current screen's controls", () => {
    const host = {
      act: vi.fn(),
      busy: false,
      next: "Start round 1",
      nextInMs: null,
      at: { step: "intro", round: 0 },
      blocked: {},
      raffle: {
        status: "idle" as const,
        drawId: "d0",
        landsAt: null,
        winner: null,
        names: [],
        people: 0,
        tickets: 0,
      },
    };
    // A showdown is running, but the TV shows the raffle: only the raffle's Start.
    const { unmount } = wrap(<TvHostBar host={host} running screen="raffle" />);
    const bar = screen.getByRole("navigation", { name: "Host controls" });
    expect(
      within(bar)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Start"]);
    unmount();
    wrap(<TvHostBar host={host} running={false} screen="slideshow" />);
    expect(screen.queryByRole("navigation", { name: "Host controls" })).toBeNull();
  });

  test("S24-AC9: tied teams share a place in the menu's standings", () => {
    const host = {
      act: vi.fn(),
      busy: false,
      next: null,
      nextInMs: null,
      at: null,
      blocked: {},
    };
    wrap(
      <GameMenu
        games={[]}
        totals={[
          { id: "t1", name: "Reds", color: 1, points: 0 },
          { id: "t2", name: "Blues", color: 2, points: 0 },
        ]}
        host={host}
      />,
    );
    const teams = within(screen.getByRole("region", { name: "Team standings" }));
    expect(teams.getAllByRole("listitem").map((li) => li.textContent.trim()[0])).toEqual([
      "1",
      "1",
    ]);
  });

  test("S24-AC1: the TV's Next waits out the round's 3-2-1, so a double tap can't close a round no one has played", async () => {
    vi.useFakeTimers();
    const host = {
      act: vi.fn(),
      busy: false,
      next: "Show results",
      nextInMs: 2500,
      at: { step: "play", round: 1 },
      blocked: {},
    };
    wrap(<TvHostBar host={host} running screen="showdown" />);
    expect(screen.getByRole("button", { name: "Show results" })).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(2600));
    expect(screen.getByRole("button", { name: "Show results" })).toBeEnabled();
    vi.useRealTimers();
  });

  test("S24-AC4: beside the demo, the team's phone shows the answer going in and Sent, and the line says it goes in on the captain's phone", () => {
    wrap(
      <DemoFrame
        renderer={{
          ...stand,
          phone: { top: "How many?", field: "7", keys: ["6", "7", "8"], tap: 1 },
          how: "Your captain puts it in on their phone.",
        }}
        line="Count them."
      />,
    );
    const phone = screen.getByTestId("demo-phone");
    expect(phone).toHaveTextContent("Your team's phone");
    expect(phone).toHaveTextContent("How many?");
    expect(phone).toHaveTextContent("Sent");
    expect(within(phone).getByText("7", { selector: "[data-field]" })).toBeInTheDocument();
    expect(phone.querySelector("[data-tapped]")).toHaveTextContent("7");
    expect(screen.getByText("Your captain puts it in on their phone.")).toBeInTheDocument();
    // No drawn people calling out answers any more (Khai, 2026-12-19).
    expect(screen.queryByText("7!")).toBeNull();
  });

  test("S24-AC19: Cut the Ribbon's demo phone is the real phone: the ask, the ribbon tapped where to cut, no buttons and no Sent", () => {
    const ribbon = LIVE_RENDERERS.ribbon;
    if (!ribbon) throw new Error("ribbon");
    setReducedMotion(true);
    wrap(<DemoFrame renderer={ribbon} line="Cut it." />);
    setReducedMotion(false);
    const phone = screen.getByTestId("demo-phone");
    expect(phone).toHaveTextContent("Cut it 1/3 of the way along");
    expect(phone).toHaveTextContent("Tap where to cut. Tap again to move.");
    expect(phone.querySelector("svg")).not.toBeNull();
    expect(phone.querySelector("[data-tapped]")).toBeNull();
    expect(phone).not.toHaveTextContent("Sent");
    expect(phone).not.toHaveTextContent("%");
  });

  const rows = standingsRows(
    active({
      session: { ...active().session, step: "final" },
      teams: [
        { id: "t1", name: "Reds", color: 1, score: 300, roundPoints: null },
        { id: "t2", name: "Blues", color: 2, score: 0, roundPoints: null },
      ],
    }),
    [
      { id: "t1", name: "Reds", color: 1, points: 500 },
      { id: "t2", name: "Blues", color: 2, points: 400 },
      { id: "t3", name: "Greens", color: 3, points: 450 },
    ],
  );

  const order = () =>
    within(screen.getByRole("list", { name: "Team standings" }))
      .getAllByRole("listitem")
      .map((li) => li.getAttribute("aria-label"));

  test("S24-AC10: the standings update starts from before the showdown, then rolls the points on and moves teams up", async () => {
    vi.useFakeTimers();
    expect(rows.find((r) => r.id === "t1")).toMatchObject({ before: 200, after: 500 });
    wrap(<StandingsUpdate rows={rows} />);
    expect(order()).toEqual([
      "1. Greens, 450 points",
      "2. Blues, 400 points",
      "3. Reds, 200 points",
    ]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STANDINGS_HOLD_MS + STANDINGS_ROLL_MS + 10);
    });
    expect(order()).toEqual([
      "1. Reds, 500 points, +300, up 2",
      "2. Greens, 450 points",
      "3. Blues, 400 points",
    ]);
  });

  test("S24-AC10: teams climb past each other as the points roll on, not in one jump", async () => {
    vi.useFakeTimers();
    wrap(<StandingsUpdate rows={rows} />);
    // Halfway through the roll Reds (200 → 500) has passed Blues (400) but not yet Greens (450).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(STANDINGS_HOLD_MS + STANDINGS_ROLL_MS / 2);
    });
    expect(screen.getByRole("list", { name: "Team standings" })).toHaveAttribute(
      "data-phase",
      "rolling",
    );
    const mid = order();
    expect(mid[0]).toBe("1. Greens, 450 points");
    expect(mid[1]).toMatch(/^2\. Reds, 4[0-4]\d points$/);
    expect(mid[2]).toBe("3. Blues, 400 points");
  });

  test("S24-AC10: under reduced motion the new standings show at once", () => {
    setReducedMotion(true);
    wrap(<StandingsUpdate rows={rows} />);
    expect(order()[0]).toBe("1. Reds, 500 points, +300, up 2");
  });
});

describe("Controls (spec 11, spec 24)", () => {
  test("S33-AC20: the Showdowns section shows the Showdown card and no Who's played", async () => {
    const view = adminView({
      played: [
        {
          teamId: "t1",
          name: "Reds",
          color: 1,
          people: [{ id: "c1", name: "Cap", added: false, played: false }],
          done: 0,
          total: 1,
          everyone: false,
        },
      ],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json(view))),
    );
    wrap(<LiveControls slug="holiday-2026" show="showdowns" />);
    expect(await screen.findByRole("region", { name: "Showdown" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Who's played" })).toBeNull();
    vi.unstubAllGlobals();
  });

  test("S11-AC1 S24-AC9: the host switches the TV, picks a showdown and starts it, then steps with Next and ends it", async () => {
    const user = userEvent.setup();
    const act = vi.fn();
    const { rerender } = wrap(<LiveCard view={adminView()} act={act} busy={false} />);
    await user.click(screen.getByRole("button", { name: "Showdown" }));
    expect(act).toHaveBeenLastCalledWith({ action: "screen", screen: "showdown" });
    expect(screen.getByRole("button", { name: "Slideshow" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Start Tap Off" }));
    expect(act).toHaveBeenLastCalledWith({ action: "start", gameId: "g1" });
    const running = { ...adminView(), ...active(), next: "Show results" } as AdminLiveView;
    rerender(
      <PackRoot styleRef={holiday2026.style}>
        <LiveCard view={running} act={act} busy={false} />
      </PackRoot>,
    );
    expect(screen.getByText(/Playing · round 1 of 3/)).toBeInTheDocument();
    // Mid-round the TV can't be switched to the slideshow: the round would vanish from the room.
    rerender(
      <PackRoot styleRef={holiday2026.style}>
        <LiveCard view={{ ...running, screen: "showdown" }} act={act} busy={false} />
      </PackRoot>,
    );
    expect(screen.getByRole("button", { name: "Slideshow" })).toBeDisabled();
    expect(screen.getByText("Slideshow after the round.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show results" }));
    expect(act).toHaveBeenLastCalledWith({ action: "next", at: { step: "play", round: 1 } });
    // End early asks twice, so a slip next to Next can't end the showdown.
    await user.click(screen.getByRole("button", { name: "End early" }));
    expect(act).not.toHaveBeenLastCalledWith({ action: "end" });
    await user.click(screen.getByRole("button", { name: "Yes, end it" }));
    expect(act).toHaveBeenLastCalledWith({ action: "end" });
  });

  test("S24-AC13: before round 1 Controls shows whose captain's phone is on the controller", () => {
    const intro = {
      ...adminView(),
      ...active({ session: { ...active().session, step: "intro", round: 0 } }),
      next: "Start round 1",
      controllers: ["t1"],
    } as AdminLiveView;
    const { rerender } = wrap(<LiveCard view={intro} act={vi.fn()} busy={false} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "1 of 2 captains' phones are on the controller. Waiting for Blues.",
    );
    const teams = screen.getByRole("list", { name: "Teams in the showdown" });
    expect(within(teams).getByText("Phone on")).toBeInTheDocument();
    expect(within(teams).getByText("No phone yet")).toBeInTheDocument();
    rerender(
      <PackRoot styleRef={holiday2026.style}>
        <LiveCard view={{ ...intro, controllers: ["t1", "t2"] }} act={vi.fn()} busy={false} />
      </PackRoot>,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Every captain's phone is on the controller.",
    );
  });

  test("S24-AC11: a showdown that needs more teams can't be started, and says why", () => {
    wrap(<LiveCard view={adminView()} act={vi.fn()} busy={false} />);
    expect(screen.getByRole("button", { name: "Start Pairs" })).toBeDisabled();
    expect(screen.getByText("This game needs at least 3 teams.")).toBeInTheDocument();
  });

  test("S33-AC15: the showdowns are a list that marks the ones played tonight", () => {
    wrap(<LiveCard view={{ ...adminView(), finished: ["g1"] }} act={vi.fn()} busy={false} />);
    const list = within(screen.getByRole("list", { name: "Showdowns" }));
    expect(list.getAllByRole("listitem")[0]).toHaveTextContent("Played");
    expect(list.getAllByRole("listitem")[1]).not.toHaveTextContent("Played");
    expect(screen.getByText("1 of 2 played tonight")).toBeInTheDocument();
  });
});
