import { MemoryGuestRepo } from "@/lib/guests";
import { beforeEach, describe, expect, it } from "vitest";
import { holiday2026 } from "@/content/events/holiday-2026";
import { isAppError } from "@/lib/errors";
import type { EventConfig } from "@/lib/events";
import { MemoryBoardRepo, MemoryPointsRepo } from "@/lib/points";
import type { TeamsSummary } from "@/lib/teams";
import { defineShowdown, LATE_MS, START_LEAD_MS } from "./model";
import { MemoryLiveRepo } from "./repo.memory";
import {
  adminLiveAction,
  adminLiveView,
  finishLive,
  followCaptain,
  keepEarned,
  phaseChangeProblem,
  teamDeleteProblem,
  phoneLiveView,
  playerLiveAction,
  type LiveDeps,
} from "./service";
import { buzzer } from "./games/buzzer";
import { passShowdown, TAP_WINDOW_MS, tapShowdown } from "./testing";

const event: EventConfig = {
  ...holiday2026,
  games: [
    ...holiday2026.games,
    {
      id: "tap-off",
      type: "jeopardy",
      title: "Tap Off",
      mode: "live",
      phase: "team",
      visibility: "listed",
      content: { rounds: 1 },
      scoring: { awardTo: "team" },
    },
    {
      id: "pairs",
      type: "cache",
      title: "Pairs",
      mode: "live",
      phase: "team",
      visibility: "listed",
      content: {},
      scoring: { awardTo: "team" },
    },
    {
      id: "quiz",
      type: "buzzer",
      title: "Quiz",
      mode: "live",
      phase: "team",
      visibility: "listed",
      content: { questions: [{ id: "q1", prompt: "Name the staff", answer: "Gun" }] },
      scoring: { awardTo: "team" },
    },
    {
      id: "pass-on",
      type: "trivia",
      title: "Pass On",
      mode: "live",
      phase: "team",
      visibility: "listed",
      content: {},
      scoring: { awardTo: "team" },
    },
  ],
};

const summary: TeamsSummary = {
  phase: "team",
  maxTeamSize: 6,
  board: { phones: true, tv: true },
  teams: [
    {
      id: "t1",
      name: "Snow",
      named: true,
      color: 1,
      captain: { id: "c1", nickname: "Cap One" },
      members: [
        { id: "c1", nickname: "Cap One" },
        { id: "m1", nickname: "Mo" },
      ],
      room: 4,
    },
    {
      id: "t2",
      name: "Ice",
      named: true,
      color: 2,
      captain: { id: "c2", nickname: "Cap Two" },
      members: [{ id: "c2", nickname: "Cap Two" }],
      room: 5,
    },
  ],
};

const pairsShowdown = defineShowdown({ ...tapShowdown, minTeams: 3 });

let clock = 0;
let ownsCalls = 0;
let deps: LiveDeps;
let points: MemoryPointsRepo;

beforeEach(() => {
  clock = 1_000_000;
  ownsCalls = 0;
  points = new MemoryPointsRepo();
  deps = {
    live: new MemoryLiveRepo(),
    teams: () => Promise.resolve(summary),
    owns: (_slug, uid, playerId) => {
      ownsCalls++;
      return Promise.resolve(uid === `dev-${playerId}`);
    },
    points: { points, board: new MemoryBoardRepo(), now: () => clock },
    // The stand-ins play the parts of real showdown types here.
    showdown: (type) =>
      type === "jeopardy"
        ? tapShowdown
        : type === "trivia"
          ? passShowdown
          : type === "cache"
            ? pairsShowdown
            : type === "buzzer"
              ? buzzer
              : undefined,
    now: () => clock,
    id: () => "sess1",
    seed: () => 42,
    guests: new MemoryGuestRepo(),
    randomInt: () => 0,
  };
});

async function failure(p: Promise<unknown>) {
  const err: unknown = await p.catch((e: unknown) => e);
  if (!isAppError(err)) throw new Error("expected an AppError");
  return { status: err.status, message: err.message };
}

describe("live service (spec 11)", () => {
  it("S11-AC1: the host starts a live game, a second start is refused, and End stops it", async () => {
    const view = await adminLiveView(deps, event);
    expect(view.active).toBe(false);
    expect(view.games.map((g) => g.id)).toEqual([
      "buzzer-round",
      "tap-off",
      "pairs",
      "quiz",
      "pass-on",
    ]);
    const started = await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    expect(started).toMatchObject({ active: true, next: "Start round 1" });
    expect(
      await failure(adminLiveAction(deps, event, { action: "start", gameId: "pass-on" })),
    ).toEqual({
      status: 409,
      message: "A live game is already running. End it first.",
    });
    expect(
      (await failure(adminLiveAction(deps, event, { action: "start", gameId: "trivia" }))).status,
    ).toBe(404);
    const ended = await adminLiveAction(deps, event, { action: "end" });
    expect(ended.active).toBe(false);
  });

  it("S11-AC3 S24-AC3: the TV, a member and a proven captain get their own views; the captain proves their phone once", async () => {
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    await adminLiveAction(deps, event, { action: "next" });
    const tv = await phoneLiveView(deps, event, null, null);
    expect(tv.active && tv.you).toBeNull();
    const member = await phoneLiveView(deps, event, "m1", "dev-m1");
    expect(member.active && member.you).toEqual({ teamId: "t1", captain: false });
    // Someone else's phone claiming to be the captain gets the member view.
    const imposter = await phoneLiveView(deps, event, "c1", "dev-someone");
    expect(imposter.active && imposter.you?.captain).toBe(false);
    const captain = await phoneLiveView(deps, event, "c1", "dev-c1");
    expect(captain.active && captain.you).toEqual({ teamId: "t1", captain: true });
    const calls = ownsCalls;
    await phoneLiveView(deps, event, "c1", "dev-c1");
    expect(ownsCalls).toBe(calls); // no Firestore read on later polls
    expect(tv.serverNow).toBe(clock);
  });

  it("S11-AC6: only the captain moves, for the current round; an old round changes nothing", async () => {
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    await adminLiveAction(deps, event, { action: "next" });
    clock += START_LEAD_MS + 100;
    expect(
      (
        await failure(
          playerLiveAction(deps, event, "dev-m1", {
            action: "move",
            playerId: "m1",
            round: 1,
            move: "tap",
          }),
        )
      ).status,
    ).toBe(403);
    const stale = await playerLiveAction(deps, event, "dev-c1", {
      action: "move",
      playerId: "c1",
      round: 0,
      move: "tap",
    });
    expect(stale.active && (stale.game as { tapped: boolean }).tapped).toBe(false);
    const moved = await playerLiveAction(deps, event, "dev-c1", {
      action: "move",
      playerId: "c1",
      round: 1,
      move: "tap",
    });
    expect(moved.active && (moved.game as { tapped: boolean }).tapped).toBe(true);
    // Outside its window, by the server clock, a move is refused.
    clock += 10_000;
    expect(
      (
        await failure(
          playerLiveAction(deps, event, "dev-c2", {
            action: "move",
            playerId: "c2",
            round: 1,
            move: "tap",
          }),
        )
      ).message,
    ).toBe("Time's up.");
  });

  it("S24-AC1 S11-AC7: once a round's time is up the next read shows its results and pays them once, without the host's Next", async () => {
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    await adminLiveAction(deps, event, { action: "next" });
    clock += START_LEAD_MS + 50;
    await playerLiveAction(deps, event, "dev-c2", {
      action: "move",
      playerId: "c2",
      round: 1,
      move: "tap",
    });
    // Time's up, but a late answer could still land: the round waits.
    clock += TAP_WINDOW_MS;
    expect(await phoneLiveView(deps, event, null, null)).toMatchObject({
      session: { step: "play" },
    });
    clock += LATE_MS;
    expect(await phoneLiveView(deps, event, null, null)).toMatchObject({
      session: { step: "results" },
    });
    await phoneLiveView(deps, event, null, null);
    expect((await points.entries(event.slug)).map((e) => [e.id, e.points])).toEqual([
      ["live_sess1_1_t2", 20],
    ]);
  });

  it("S24-AC1: a Next pressed as the round closes itself doesn't skip its results", async () => {
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    await adminLiveAction(deps, event, { action: "next", at: { step: "intro", round: 0 } });
    // The round runs out and a read closes it while the host taps Show results.
    clock += START_LEAD_MS + TAP_WINDOW_MS + LATE_MS + 10;
    await phoneLiveView(deps, event, null, null);
    const late = await adminLiveAction(deps, event, {
      action: "next",
      at: { step: "play", round: 1 },
    });
    expect(late).toMatchObject({ session: { step: "results", round: 1 } });
    // Pressed on the results, it goes on as usual (Tap Off has one round).
    const on = await adminLiveAction(deps, event, {
      action: "next",
      at: { step: "results", round: 1 },
    });
    expect(on).toMatchObject({ session: { step: "final" } });
  });

  it("S11-AC7 S24-AC5: round points go to teams through the ledger once, even if results are reached twice", async () => {
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    await adminLiveAction(deps, event, { action: "next" });
    clock += START_LEAD_MS + 50;
    await playerLiveAction(deps, event, "dev-c2", {
      action: "move",
      playerId: "c2",
      round: 1,
      move: "tap",
    });
    const results = await adminLiveAction(deps, event, { action: "next" });
    expect(results.active && results.teams.map((t) => [t.id, t.roundPoints])).toEqual([
      ["t1", 0],
      ["t2", 20],
    ]);
    const ledger = await points.entries(event.slug);
    expect(ledger.map((e) => [e.id, e.points, e.to])).toEqual([
      ["live_sess1_1_t2", 20, { kind: "team", id: "t2" }],
    ]);
    // Paying the same round again is a no-op in the ledger.
    await deps.points.points.award(event.slug, {
      id: "live_sess1_1_t2",
      points: 20,
      reason: "x",
      source: { kind: "game", id: "tap-off" },
      createdBy: "server",
      to: { kind: "team", id: "t2" },
    });
    expect((await points.entries(event.slug)).length).toBe(1);
  });

  it("S24-AC5: running a showdown again adds its points on top; nothing from the first run is taken away", async () => {
    // Each start gets a fresh session id, as on the server (randomUUID).
    let n = 0;
    deps.id = () => `run${String(++n)}`;
    const playTapOff = async () => {
      await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
      await adminLiveAction(deps, event, { action: "next" });
      clock += START_LEAD_MS + 50;
      await playerLiveAction(deps, event, "dev-c2", {
        action: "move",
        playerId: "c2",
        round: 1,
        move: "tap",
      });
      await adminLiveAction(deps, event, { action: "next" });
      await adminLiveAction(deps, event, { action: "end" });
    };
    await playTapOff();
    await playTapOff();
    const ledger = (await points.entries(event.slug)).filter((e) => e.to.id === "t2");
    // Two runs, two payouts (Khai, 2026-12-17: team scores are additive).
    expect(ledger.map((e) => e.points)).toEqual([20, 20]);
    expect(new Set(ledger.map((e) => e.id)).size).toBe(2);
  });
});

describe("showdown screen and Who's played (spec 24)", () => {
  it("S24-AC9 S35-AC10: the TV starts on the slideshow; the host switches the TV between the leaderboard and the showdown; starting a showdown switches to it", async () => {
    expect((await phoneLiveView(deps, event, null, null)).screen).toBe("slideshow");
    await adminLiveAction(deps, event, { action: "screen", screen: "showdown" });
    expect(await phoneLiveView(deps, event, null, null)).toMatchObject({
      active: false,
      screen: "showdown",
    });
    await adminLiveAction(deps, event, { action: "screen", screen: "leaderboard" });
    const started = await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    expect(started.screen).toBe("showdown");
    // The host can still show the leaderboard mid-game; the game keeps its place.
    const back = await adminLiveAction(deps, event, { action: "screen", screen: "leaderboard" });
    expect(back).toMatchObject({ active: true, screen: "leaderboard" });
    expect((await phoneLiveView(deps, event, null, null)).screen).toBe("leaderboard");
  });

  it("S35-AC1 S35-AC2: the TV can show the slideshow, but not leave a showdown round while it's being played", async () => {
    const slides = await adminLiveAction(deps, event, { action: "screen", screen: "slideshow" });
    expect(slides.screen).toBe("slideshow");
    expect((await phoneLiveView(deps, event, null, null)).screen).toBe("slideshow");
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    const playing = await adminLiveAction(deps, event, { action: "next" });
    expect(playing).toMatchObject({ active: true, screen: "showdown" });
    expect(playing.active && playing.session.step).toBe("play");
    for (const screen of ["slideshow", "leaderboard", "raffle"] as const)
      await expect(adminLiveAction(deps, event, { action: "screen", screen })).rejects.toThrow(
        "Wait for this round to finish.",
      );
  });

  it("S24-AC9: Next puts the showdown back on the TV; ending the night ends a showdown, shows the leaderboard and allows no more", async () => {
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    await adminLiveAction(deps, event, { action: "screen", screen: "leaderboard" });
    const next = await adminLiveAction(deps, event, { action: "next" });
    expect(next.screen).toBe("showdown");
    await finishLive(deps.live, event.slug);
    const after = await adminLiveView(deps, event);
    expect(after).toMatchObject({ active: false, screen: "leaderboard" });
    const ended = { ...deps, teams: () => Promise.resolve({ ...summary, ended: true }) };
    expect(
      await failure(adminLiveAction(ended, event, { action: "start", gameId: "tap-off" })),
    ).toEqual({ status: 409, message: "The party has ended." });
  });

  it("S24-AC3: when the host hands a team to a new captain mid-showdown, the new captain's phone is the controller", async () => {
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    const you = async (id: string) => {
      const v = await phoneLiveView(deps, event, id, `dev-${id}`);
      return v.active ? v.you : null;
    };
    expect(await you("m1")).toMatchObject({
      captain: false,
    });
    await followCaptain(deps.live, event.slug, "t1", "m1");
    expect(await you("m1")).toMatchObject({ captain: true });
    expect(await you("c1")).toMatchObject({
      captain: false,
    });
  });

  it("S24-AC11: showdowns need the team phase, and the host can't leave it while one runs", async () => {
    const individual = { ...summary, phase: "individual" as const };
    const solo = { ...deps, teams: () => Promise.resolve(individual) };
    expect(
      await failure(adminLiveAction(solo, event, { action: "start", gameId: "tap-off" })),
    ).toEqual({ status: 409, message: "Start the team phase first." });
    expect(await phaseChangeProblem(deps.live, event.slug, "individual")).toBeNull();
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    expect(await phaseChangeProblem(deps.live, event.slug, "individual")).toBe(
      "End the showdown first.",
    );
    expect(await phaseChangeProblem(deps.live, event.slug, "team")).toBeNull();
  });

  it("S03-AC13: a team can't be deleted while it plays in a running showdown", async () => {
    expect(await teamDeleteProblem(deps.live, event.slug, "t1")).toBeNull();
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    expect(await teamDeleteProblem(deps.live, event.slug, "t1")).toBe(
      "That team is in the showdown. End the showdown first.",
    );
    expect(await teamDeleteProblem(deps.live, event.slug, "t9")).toBeNull();
  });

  it("S24-AC9: the menu marks a showdown played once it has shown a round's results, not when it's started and ended at once", async () => {
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    let view = await adminLiveAction(deps, event, { action: "end" });
    expect(view.finished).toEqual([]);
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    await adminLiveAction(deps, event, { action: "next" });
    await adminLiveAction(deps, event, { action: "next" });
    view = await adminLiveAction(deps, event, { action: "end" });
    expect(view.finished).toEqual(["tap-off"]);
    expect((await phoneLiveView(deps, event, null, null)).finished).toEqual(["tap-off"]);
  });

  it("S24-AC2: Who's played lists joined players and added names per team, and keeps them across showdowns", async () => {
    let view = await adminLiveView(deps, event);
    expect(view.played.map((r) => [r.teamId, r.people.map((p) => p.name)])).toEqual([
      ["t1", ["Cap One", "Mo"]],
      ["t2", ["Cap Two"]],
    ]);
    view = await adminLiveAction(deps, event, { action: "add", teamId: "t2", name: " Grandma " });
    const grandma = view.played[1]?.people[1];
    expect(grandma).toMatchObject({ name: "Grandma", added: true, played: false });
    view = await adminLiveAction(deps, event, {
      action: "played",
      teamId: "t2",
      personId: grandma?.id ?? "",
      played: true,
    });
    view = await adminLiveAction(deps, event, {
      action: "played",
      teamId: "t2",
      personId: "c2",
      played: true,
    });
    expect(view.played[1]).toMatchObject({ done: 2, total: 2, everyone: true });
    // A showdown starting and ending leaves the list alone.
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    view = await adminLiveAction(deps, event, { action: "end" });
    expect(view.played[1]?.done).toBe(2);
    view = await adminLiveAction(deps, event, { action: "reset", teamId: "t2" });
    expect(view.played[1]).toMatchObject({ done: 0, total: 2 });
    // Joined players can't be removed; added names can; bad input is refused.
    expect(
      (
        await failure(
          adminLiveAction(deps, event, { action: "remove", teamId: "t2", personId: "c2" }),
        )
      ).message,
    ).toBe("Only names you added can be removed.");
    view = await adminLiveAction(deps, event, {
      action: "remove",
      teamId: "t2",
      personId: grandma?.id ?? "",
    });
    expect(view.played[1]?.total).toBe(1);
    expect(
      (await failure(adminLiveAction(deps, event, { action: "add", teamId: "t2", name: "  " })))
        .message,
    ).toBe("Type a name.");
    expect(
      (await failure(adminLiveAction(deps, event, { action: "add", teamId: "nope", name: "A" })))
        .status,
    ).toBe(404);
  });

  it("S24-AC11: a game needing more teams than are playing can't start, and Controls says why", async () => {
    const view = await adminLiveView(deps, event);
    expect(view.games.find((g) => g.id === "pairs")?.blocked).toBe(
      "This game needs at least 3 teams.",
    );
    expect(view.games.find((g) => g.id === "tap-off")?.blocked).toBeNull();
    expect(
      (await failure(adminLiveAction(deps, event, { action: "start", gameId: "pairs" }))).message,
    ).toBe("This game needs at least 3 teams.");
    // Only teams with a captain play; more than 6 is refused.
    const many: TeamsSummary = {
      ...summary,
      teams: Array.from({ length: 7 }, (_, i) => ({
        ...summary.teams[1],
        id: `t${String(i)}`,
        name: `T${String(i)}`,
        named: true,
        color: 1,
        captain: { id: `c${String(i)}`, nickname: `C${String(i)}` },
        members: [{ id: `c${String(i)}`, nickname: `C${String(i)}` }],
        room: 5,
      })),
    };
    deps.teams = () => Promise.resolve(many);
    expect(
      (await failure(adminLiveAction(deps, event, { action: "start", gameId: "tap-off" }))).message,
    ).toBe("Showdowns are built for up to 6 teams.");
  });
});

describe("buzzer round through the service (spec 12)", () => {
  it("S12-AC1 S12-AC3: the host opens, a captain buzzes, the host marks it right, and Next pays the team", async () => {
    await adminLiveAction(deps, event, { action: "start", gameId: "quiz" });
    let view = await adminLiveAction(deps, event, { action: "next" });
    expect(view.host).toMatchObject({ answer: "Gun", phase: "shown" });
    view = await adminLiveAction(deps, event, { action: "host", act: "open" });
    clock += 300;
    await playerLiveAction(deps, event, "dev-c2", {
      action: "move",
      playerId: "c2",
      round: 1,
      move: { at: clock - 40 },
    });
    view = await adminLiveAction(deps, event, { action: "host", act: "right" });
    expect(view.host).toMatchObject({ winner: "t2" });
    expect(
      (await failure(adminLiveAction(deps, event, { action: "host", act: "open" }))).status,
    ).toBe(409);
    view = await adminLiveAction(deps, event, { action: "next" });
    expect(view.active && view.session.step).toBe("final");
    const ledger = await points.entries(event.slug);
    expect(ledger.map((e) => [e.points, e.to])).toEqual([[100, { kind: "team", id: "t2" }]]);
  });
});

describe("the raffle on the live screen (spec 32)", () => {
  const seed = async (names: string[]) => {
    const { adminGuestAction, checkinAction } = await import("@/lib/guests");
    const gdeps = { guests: deps.guests, now: () => clock, id: () => `g${String(clock++)}` };
    await adminGuestAction(gdeps, event, { action: "upload", csv: names.join("\n") });
    const list = await deps.guests.read(event.slug);
    await checkinAction(gdeps, event, {
      action: "checkIn",
      ids: list.guests.map((g) => g.id),
      checkedIn: true,
    });
  };

  it("S32-AC10 S32-AC12: Start puts the raffle on the TV; Claimed uses up the winner's ticket; phones never get the raffle", async () => {
    await seed(["Mai", "Bao"]);
    let view = await adminLiveAction(deps, event, { action: "raffle", step: "start" });
    expect(view.screen).toBe("raffle");
    expect(view.raffle).toMatchObject({ status: "flipping", people: 2, tickets: 2 });
    const tv = await phoneLiveView(deps, event, null, null, true);
    expect(tv.raffle?.names.length).toBe(2);
    // A phone's view, even the TV-style one the banner polls, carries no raffle.
    expect((await phoneLiveView(deps, event, null, null)).raffle).toBeUndefined();
    expect((await phoneLiveView(deps, event, "m1", "dev-m1", true)).raffle).toBeUndefined();
    const drawId = view.raffle.drawId ?? "";
    view = await adminLiveAction(deps, event, { action: "raffle", step: "stop", drawId });
    expect(view.raffle.status).toBe("landing");
    clock += 4000;
    view = await adminLiveAction(deps, event, {
      action: "raffle",
      step: "claim",
      drawId: view.raffle.drawId ?? "",
    });
    expect(view.raffle).toMatchObject({ status: "idle", people: 1, tickets: 1 });
    const won = (await deps.guests.read(event.slug)).guests.filter((g) => g.won === 1);
    expect(won).toHaveLength(1);
  });

  it("S32-AC11: Start is refused with nobody to draw, or while a showdown runs", async () => {
    expect(
      await failure(adminLiveAction(deps, event, { action: "raffle", step: "start" })),
    ).toEqual({
      status: 409,
      message: "Nobody left to draw.",
    });
    await seed(["Mai"]);
    await adminLiveAction(deps, event, { action: "start", gameId: "tap-off" });
    expect(
      await failure(adminLiveAction(deps, event, { action: "raffle", step: "start" })),
    ).toEqual({
      status: 409,
      message: "End the showdown first.",
    });
  });
});

describe("raffle entries from games on the live screen (spec 34)", () => {
  it("S34-AC1 S34-AC4: a player with 1,000 points is in the TV's draw twice under their nickname; under 500, not at all", async () => {
    await deps.points.board.upsert(event.slug, {
      id: "m1",
      nickname: "Mai",
      teamId: null,
      points: 1000,
    });
    await deps.points.board.upsert(event.slug, {
      id: "m2",
      nickname: "Bao",
      teamId: null,
      points: 450,
    });
    const view = await adminLiveAction(deps, event, { action: "raffle", step: "start" });
    expect(view.raffle).toMatchObject({ people: 1, tickets: 2 });
    expect(view.earned).toEqual([{ name: "Mai", points: 1000, entries: 2 }]);
    const tv = await phoneLiveView(deps, event, null, null, true);
    expect(tv.raffle?.names).toEqual(["Mai"]);
  });

  it("S34-AC8: a player who starts over keeps their earned entries in the draw under the old nickname", async () => {
    await keepEarned(deps.live, event.slug, { id: "m1", nickname: "Mai", points: 1000 });
    // Under 500 points: nothing to keep.
    await keepEarned(deps.live, event.slug, { id: "m2", nickname: "Bao", points: 450 });
    const view = await adminLiveAction(deps, event, { action: "raffle", step: "start" });
    expect(view.raffle).toMatchObject({ people: 1, tickets: 2 });
    expect(view.earned).toEqual([{ name: "Mai", points: 1000, entries: 2 }]);
  });

  it("S32-AC18: switching the TV away from a landed raffle claims it; coming back shows a fresh raffle", async () => {
    await deps.points.board.upsert(event.slug, {
      id: "m1",
      nickname: "Mai",
      teamId: null,
      points: 1000,
    });
    const start = await adminLiveAction(deps, event, { action: "raffle", step: "start" });
    const drawId = start.raffle.drawId ?? undefined;
    await adminLiveAction(deps, event, {
      action: "raffle",
      step: "stop",
      ...(drawId ? { drawId } : {}),
    });
    clock += 1_000_000;
    await adminLiveAction(deps, event, { action: "screen", screen: "slideshow" });
    const back = await adminLiveAction(deps, event, { action: "screen", screen: "raffle" });
    expect(back.raffle.status).toBe("idle");
    // The win used up one of Mai's two earned entries.
    expect(back.earned).toEqual([{ name: "Mai", points: 1000, entries: 1 }]);
  });
});
