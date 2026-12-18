import { describe, expect, it } from "vitest";
import { startSession } from "./machine";
import { playtestTeams } from "./playtest";
import { tapShowdown } from "./testing";
import { controlsView, wakeAt, type LiveView } from "./view";

const active = (game: unknown, step = "play", serverNow = 1000): LiveView =>
  ({
    active: true,
    serverNow,
    screen: "showdown",
    session: {
      id: "s",
      gameId: "g",
      type: "x",
      title: "X",
      step,
      round: 1,
      rounds: 3,
      revision: 1,
    },
    demo: "",
    teams: [],
    game,
    you: null,
  }) as unknown as LiveView;

describe("when a live screen fetches again (spec 11)", () => {
  it("S11-AC4: a screen fetches again at the round's next start, end of show or close, and not otherwise", () => {
    expect(wakeAt(active({ startsAt: 3000, showEndsAt: 5000, closesAt: 9000 }))).toBe(3000);
    expect(wakeAt(active({ startsAt: 500, showEndsAt: 5000, closesAt: 9000 }))).toBe(5000);
    expect(wakeAt(active({ startsAt: 500, closesAt: 900 }))).toBeNull();
    expect(wakeAt(active({ startsAt: 3000 }, "results"))).toBeNull();
    expect(wakeAt(active(null))).toBeNull();
    expect(wakeAt({ active: false, serverNow: 1, screen: "leaderboard" })).toBeNull();
  });
});

describe("Controls' view of a showdown (spec 24)", () => {
  it("S24-AC13: lists the teams whose captain's phone is on the controller", () => {
    const m = { game: tapShowdown, content: { rounds: 2 } };
    const teams = playtestTeams(3);
    const s = startSession(m, {
      id: "s",
      gameId: "g",
      type: "tap",
      title: "Tap",
      teams,
      seed: 1,
      now: 0,
    });
    const second = teams[1]?.id ?? "";
    expect(controlsView(m, s, 0, "showdown").controllers).toEqual([]);
    const ready = { ...s, captainDevices: { [second]: "uid-2" } };
    expect(controlsView(m, ready, 0, "showdown").controllers).toEqual([second]);
    expect(controlsView(null, null, 0, "showdown").controllers).toEqual([]);
  });
});
