import { beforeEach, describe, expect, it } from "vitest";
import { MemoryGuestRepo } from "@/lib/guests";
import { holiday2026 } from "@/content/events/holiday-2026";
import { isAppError } from "@/lib/errors";
import { MemoryEventRuntimeRepo } from "@/lib/events";
import { keepDrawing, MemoryDrawingFiles, MemoryDrawingRepo } from "@/lib/drawings";
import { MemoryPlayRepo, type PlayRecord } from "@/lib/games";
import { MemoryPlayerRepo } from "@/lib/players";
import { awardGame, MemoryBoardRepo, MemoryPointsRepo } from "@/lib/points";
import { MemoryTeamRepo, MemoryTeamSummaryRepo, makeCaptain } from "@/lib/teams";
import {
  adjustPoints,
  banPlayer,
  changeStatus,
  clearTestData,
  controlsView,
  giveRestart,
  rebuildPoints,
  ratePhoto,
  removePlayer,
  resetGame,
  scoreJar,
  type AdminDeps,
} from "./service";

const event = holiday2026;
const SLUG = event.slug;
let deps: AdminDeps;
let ids = 0;

async function failure(promise: Promise<unknown>) {
  const err: unknown = await promise.catch((e: unknown) => e);
  if (!isAppError(err)) throw new Error("expected an AppError");
  return { status: err.status, message: err.message };
}

const play = (playerId: string, best: number): PlayRecord => ({
  gameId: "trivia",
  playerId,
  deviceUid: "x",
  seed: 1,
  state: {},
  status: "finished",
  points: best,
  best,
  runs: 1,
  scored: true,
});

let mai: { id: string; nickname: string };
let bao: { id: string; nickname: string };

beforeEach(async () => {
  ids = 0;
  deps = {
    teams: new MemoryTeamRepo(),
    summary: new MemoryTeamSummaryRepo(),
    events: new MemoryEventRuntimeRepo(),
    players: new MemoryPlayerRepo(),
    plays: new MemoryPlayRepo(),
    points: { points: new MemoryPointsRepo(), board: new MemoryBoardRepo(), now: () => 1 },
    id: () => `id${String(++ids)}`,
  };
  mai = await deps.players.join(SLUG, "phoneA1", { nickname: "Mai", key: "mai" });
  bao = await deps.players.join(SLUG, "phoneB1", { nickname: "Bao", key: "bao" });
});

const total = (id: string) => deps.points.points.total(SLUG, id);
const board = async () =>
  (await deps.points.board.read(SLUG)).players.map((p) => [p.nickname, p.points]);

describe("controls", () => {
  it("S07-AC3: shows the status and every active player, newest first, with points", async () => {
    await awardGame(deps.points, SLUG, mai, {
      gameId: "trivia",
      title: "Trivia",
      run: 1,
      gain: 60,
      replay: false,
    });
    const view = await controlsView(deps, event);
    expect(view.status).toBe("live");
    expect(view.players.map((p) => [p.nickname, p.points, p.restarts])).toEqual([
      ["Bao", 0, 0],
      ["Mai", 60, 0],
    ]);
  });

  it("S07-AC2 S33-AC7: live from the outset; End and Reopen move the status, and only from the right one", async () => {
    expect(await deps.events.status(SLUG)).toBe("live");
    expect((await failure(changeStatus(deps, event, "reopen"))).status).toBe(409);
    await changeStatus(deps, event, "end");
    expect(await deps.events.status(SLUG)).toBe("ended");
    await changeStatus(deps, event, "reopen");
    expect(await deps.events.status(SLUG)).toBe("live");
    expect((await failure(changeStatus(deps, event, "reopen"))).status).toBe(409);
  });

  it("S07-AC4: change points adds a manual award with a reason and updates the board", async () => {
    await adjustPoints(deps, event, mai.id, 50, "Best costume");
    await adjustPoints(deps, event, mai.id, -20, "");
    expect(await total(mai.id)).toBe(30);
    expect(await board()).toEqual([["Mai", 30]]);
    const reasons = (await deps.points.points.entries(SLUG)).map((e) => [e.reason, e.createdBy]);
    expect(reasons).toEqual([
      ["Best costume", "admin"],
      ["Taken away by the host", "admin"],
    ]);
    for (const bad of [0, 1.5])
      expect((await failure(adjustPoints(deps, event, mai.id, bad, "x"))).status).toBe(400);
    expect((await failure(adjustPoints(deps, event, "nobody", 5, "x"))).status).toBe(404);
  });

  it("S07-AC5: give another restart lets the phone start over again", async () => {
    const lan = await deps.players.restart(SLUG, "phoneA1", { nickname: "Lan", key: "lan" }, 1);
    await giveRestart(deps, event, lan.id);
    await expect(
      deps.players.restart(SLUG, "phoneA1", { nickname: "Vy", key: "vy" }, 1),
    ).resolves.toBeTruthy();
  });

  it("S07-AC6: reset a game deletes the play and voids the points it gave", async () => {
    await deps.plays.update(SLUG, "trivia", mai.id, () => play(mai.id, 80));
    await awardGame(deps.points, SLUG, mai, {
      gameId: "trivia",
      title: "Trivia",
      run: 1,
      gain: 60,
      replay: false,
    });
    await awardGame(deps.points, SLUG, mai, {
      gameId: "trivia",
      title: "Trivia",
      run: 2,
      gain: 20,
      replay: true,
    });
    await adjustPoints(deps, event, mai.id, 10, "Bonus");
    await resetGame(deps, event, mai.id, "trivia");
    expect(await deps.plays.get(SLUG, "trivia", mai.id)).toBeNull();
    expect(await total(mai.id)).toBe(10); // the bonus stays
    await resetGame(deps, event, mai.id, "trivia"); // twice: nothing more is voided
    expect(await total(mai.id)).toBe(10);
    expect((await failure(resetGame(deps, event, mai.id, "nope"))).status).toBe(404);
  });

  it("S07-AC7: remove takes a player off; ban also stops the phone joining", async () => {
    await adjustPoints(deps, event, mai.id, 50, "x");
    await adjustPoints(deps, event, bao.id, 40, "x");
    await removePlayer(deps, event, mai.id);
    await banPlayer(deps, event, bao.id);
    expect((await controlsView(deps, event)).players).toEqual([]);
    expect(await board()).toEqual([]);
    await expect(
      deps.players.join(SLUG, "phoneA1", { nickname: "Mai", key: "mai" }),
    ).resolves.toBeTruthy();
    expect((await deps.players.device(SLUG, "phoneB1")).banned).toBe(true);
  });

  it("S07-AC8: rebuild points restores awards from finished plays", async () => {
    await deps.plays.update(SLUG, "trivia", mai.id, () => play(mai.id, 70));
    await rebuildPoints(deps, event);
    expect(await total(mai.id)).toBe(70);
    expect(await board()).toEqual([
      ["Mai", 70],
      ["Bao", 0],
    ]);
  });

  it("S03-AC4: Controls shows teams and each player's team; removing a player takes them off their team", async () => {
    await makeCaptain(deps, event, mai.id);
    const view = await controlsView(deps, event);
    expect(view.teams?.teams.map((t) => t.name)).toEqual(["Team Mai"]);
    expect(view.players.find((p) => p.id === mai.id)?.teamId).toBe(view.teams?.teams[0]?.id);
    await removePlayer(deps, event, mai.id);
    expect((await deps.teams.list(SLUG))[0]?.memberIds).toEqual([]);
  });

  it("S03-AC5: rebuild restores team plays to the team", async () => {
    await makeCaptain(deps, event, mai.id);
    const teamId = (await controlsView(deps, event)).teams?.teams[0]?.id ?? "";
    await deps.plays.update(SLUG, "team-trivia", teamId, () => ({
      ...play(teamId, 55),
      gameId: "team-trivia",
    }));
    await rebuildPoints(deps, event);
    expect(await deps.points.points.teamTotal(SLUG, teamId)).toBe(55);
    expect(await total(mai.id)).toBe(0);
  });

  it("S33-AC18: the solo games dashboard counts players and runs, and ranks games by players", async () => {
    const put = (id: string, gameId: string, over: Partial<PlayRecord>) =>
      deps.plays.update(SLUG, gameId, id, () => ({ ...play(id, 0), gameId, ...over }));
    await put(mai.id, "trivia", { best: 80, runs: 3 });
    await put(bao.id, "trivia", { best: 40, runs: 1 });
    await put(mai.id, "color-matcher", {
      state: { picked: "#8A307F", target: "#882E7E", step: 1 },
    });
    await put(bao.id, "color-matcher", {
      state: { picked: null, target: "#882E7E", step: 0 },
      status: "playing",
      scored: false,
    });
    const stats = (await controlsView(deps, event, { stats: true })).stats;
    expect(stats).toMatchObject({ players: 2, playing: 2, runs: 6, scored: 3 });
    expect(stats?.games.slice(0, 2)).toEqual([
      expect.objectContaining({
        gameId: "trivia",
        players: 2,
        runs: 4,
        scored: 2,
        average: 60,
        top: 80,
      }),
      expect.objectContaining({ gameId: "color-matcher", players: 2, runs: 2, scored: 1 }),
    ]);
    // Every solo game is listed, played or not; nothing is read unless asked.
    expect(stats?.games.length).toBe(event.games.filter((g) => g.mode === "solo").length);
    expect((await controlsView(deps, event)).stats).toBeUndefined();
  });

  it("S17-AC3: scoring the jar pays each guess by how close it is, and re-scoring replaces it", async () => {
    const guess = (id: string, value: number) =>
      deps.plays.update(SLUG, "guessing-jar", id, () => ({
        ...play(id, 0),
        gameId: "guessing-jar",
        state: { guess: value, actual: null, points: null, step: 1 },
      }));
    await guess(mai.id, 300);
    await guess(bao.id, 400);
    expect((await controlsView(deps, event, { jars: true })).jars).toEqual([
      {
        gameId: "guessing-jar",
        title: "Guessing Jar",
        guesses: 2,
        actual: null,
        // The event file's answer (183) ranks the guesses before the reveal; phones never get it.
        answer: 183,
        ranked: [
          { nickname: "Mai", guess: 300, off: 117, points: null },
          { nickname: "Bao", guess: 400, off: 217, points: null },
        ],
      },
    ]);
    await scoreJar(deps, event, "guessing-jar", 300);
    expect(await total(mai.id)).toBe(100);
    expect(await total(bao.id)).toBe(33);
    const jars = (await controlsView(deps, event, { jars: true })).jars;
    expect(jars?.[0]).toMatchObject({ actual: 300 });
    expect(jars?.[0]?.ranked).toEqual([
      { nickname: "Mai", guess: 300, off: 0, points: 100 },
      { nickname: "Bao", guess: 400, off: 100, points: 33 },
    ]);
    expect((await deps.plays.get(SLUG, "guessing-jar", mai.id))?.best).toBe(100);
    // The host miscounted: scoring again replaces the old points.
    await scoreJar(deps, event, "guessing-jar", 400);
    expect(await total(mai.id)).toBe(50);
    expect(await total(bao.id)).toBe(100);
    await scoreJar(deps, event, "guessing-jar", 400);
    expect(await total(bao.id)).toBe(100);
    expect((await failure(scoreJar(deps, event, "trivia", 3))).status).toBe(404);
    expect((await failure(scoreJar(deps, event, "guessing-jar", -1))).status).toBe(400);
  });

  it("S07-AC9 S33-AC8: clear test data deletes everything while live after typing CLEAR, and is refused once ended", async () => {
    await deps.plays.update(SLUG, "trivia", mai.id, () => play(mai.id, 70));
    await adjustPoints(deps, event, mai.id, 50, "x");
    expect((await failure(clearTestData(deps, event, "clear it"))).status).toBe(400);
    await clearTestData(deps, event, " CLEAR ");
    expect((await controlsView(deps, event)).players).toEqual([]);
    expect(await deps.plays.all(SLUG)).toEqual([]);
    expect(await deps.points.points.entries(SLUG)).toEqual([]);
    expect(await deps.points.board.read(SLUG)).toEqual({ players: [], teams: [], recent: [] });
    await changeStatus(deps, event, "end");
    expect(await failure(clearTestData(deps, event, "CLEAR"))).toEqual({
      status: 409,
      message: "Test data can't be cleared once the night has ended.",
    });
  });
});

describe("clearing test data keeps the RSVP list (Khai, 2026-12-19)", () => {
  it("S07-AC13: check-ins, extra and won tickets and walk-ins go; the RSVP guests stay", async () => {
    const guests = new MemoryGuestRepo();
    deps.guests = guests;
    const guest = (id: string, source: "list" | "door") => ({
      id,
      name: id,
      family: "F",
      key: `f|${id}`,
      checkedIn: true,
      checkedInAt: 5,
      source,
      extra: 2,
      won: 1,
      allergies: id === "ann" ? "nuts" : null,
    });
    await guests.update(SLUG, () => ({
      guests: [guest("ann", "list"), guest("walkin", "door")],
      updatedAt: 1,
      sheetHash: "h",
    }));
    await clearTestData(deps, event, "CLEAR");
    const after = await guests.read(SLUG);
    expect(after.guests).toEqual([
      { ...guest("ann", "list"), checkedIn: false, checkedInAt: null, extra: 0, won: 0 },
    ]);
    expect(after.sheetHash).toBe("h");
  });
});

describe("kept drawings in Controls (ADR-032)", () => {
  const withDrawings = (files: MemoryDrawingFiles | null) => {
    let n = 0;
    deps.drawings = {
      drawings: new MemoryDrawingRepo(),
      files,
      now: () => ++n * 1000,
      id: () => `d${String(n)}`,
    };
    return deps.drawings;
  };
  const strokes: [number, number][][] = [
    [
      [0, 0],
      [1, 1],
    ],
  ];

  it("S18-AC8: lists kept drawings on request, newest first, with the name and points", async () => {
    const d = withDrawings(new MemoryDrawingFiles());
    await keepDrawing(d, SLUG, {
      gameId: "quick-draw",
      playerId: mai.id,
      run: 1,
      points: 40,
      strokes,
    });
    await keepDrawing(d, SLUG, {
      gameId: "quick-draw",
      playerId: bao.id,
      run: 2,
      points: 90,
      strokes,
    });
    expect((await controlsView(deps, event)).drawings).toBeUndefined();
    const shown = (await controlsView(deps, event, { drawings: true })).drawings;
    expect(shown?.keeping).toBe(true);
    expect(shown?.list.map((x) => [x.nickname, x.title, x.points, x.run])).toEqual([
      ["Bao", "Quick Draw", 90, 2],
      ["Mai", "Quick Draw", 40, 1],
    ]);
    expect(shown?.list[0]?.url).toMatch(/^data:image\/svg\+xml/);
  });

  it("S18-AC8: says so when no Blob store is connected", async () => {
    withDrawings(null);
    expect((await controlsView(deps, event, { drawings: true })).drawings).toEqual({
      keeping: false,
      list: [],
    });
  });

  it("S18-AC8: clearing test data deletes the drawings and their files", async () => {
    const files = new MemoryDrawingFiles();
    const d = withDrawings(files);
    const kept = await keepDrawing(d, SLUG, {
      gameId: "quick-draw",
      playerId: mai.id,
      run: 1,
      points: 40,
      strokes,
    });
    await clearTestData(deps, event, "CLEAR");
    expect(await d.drawings.list(SLUG)).toEqual([]);
    expect(files.removed).toEqual([kept?.url]);
  });
});

describe("rating photos (spec 20)", () => {
  const snapped = (
    playerId: string,
    photos: { id: string; rating: number | null; at: number }[],
  ): PlayRecord => ({
    gameId: "spot-and-snipe",
    playerId,
    deviceUid: "x",
    seed: 1,
    state: {
      photos: photos.map((p) => ({ ...p, url: `https://blob.test/${p.id}.jpg` })),
      max: 3,
      step: photos.length,
    },
    status: "playing",
    points: 0,
    best: 0,
    runs: 1,
    scored: false,
  });

  it("S20-AC4: lists photos unrated first, then newest; the best rating sets the points; re-rating voids the old award", async () => {
    await deps.plays.update(SLUG, "spot-and-snipe", mai.id, () =>
      snapped(mai.id, [
        { id: "m1", rating: null, at: 1 },
        { id: "m2", rating: null, at: 3 },
      ]),
    );
    await deps.plays.update(SLUG, "spot-and-snipe", bao.id, () =>
      snapped(bao.id, [{ id: "b1", rating: 70, at: 2 }]),
    );
    const list = (await controlsView(deps, event, { photos: true })).photos?.[0];
    expect(list?.title).toBe("Spot and Snipe");
    expect(list?.photos.map((p) => [p.nickname, p.photoId, p.rating])).toEqual([
      ["Mai", "m2", null],
      ["Mai", "m1", null],
      ["Bao", "b1", 70],
    ]);
    await ratePhoto(deps, event, {
      gameId: "spot-and-snipe",
      playerId: mai.id,
      photoId: "m1",
      rating: 40,
    });
    expect(await total(mai.id)).toBe(40);
    // A better photo raises the points; the old award is voided, not added to.
    await ratePhoto(deps, event, {
      gameId: "spot-and-snipe",
      playerId: mai.id,
      photoId: "m2",
      rating: 90,
    });
    expect(await total(mai.id)).toBe(90);
    expect((await deps.plays.get(SLUG, "spot-and-snipe", mai.id))?.best).toBe(90);
    // Lowering the best lowers the points.
    await ratePhoto(deps, event, {
      gameId: "spot-and-snipe",
      playerId: mai.id,
      photoId: "m2",
      rating: 20,
    });
    expect(await total(mai.id)).toBe(40);
    expect(
      (
        await failure(
          ratePhoto(deps, event, {
            gameId: "spot-and-snipe",
            playerId: mai.id,
            photoId: "nope",
            rating: 50,
          }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await failure(
          ratePhoto(deps, event, {
            gameId: "spot-and-snipe",
            playerId: mai.id,
            photoId: "m1",
            rating: 101,
          }),
        )
      ).status,
    ).toBe(400);
  });

  it("S20-AC5: clearing test data deletes the photo files", async () => {
    const files = new MemoryDrawingFiles();
    deps.drawings = { drawings: new MemoryDrawingRepo(), files, now: () => 1, id: () => "d" };
    await deps.plays.update(SLUG, "spot-and-snipe", mai.id, () =>
      snapped(mai.id, [{ id: "m1", rating: null, at: 1 }]),
    );
    await clearTestData(deps, event, "CLEAR");
    expect(files.removed).toEqual(["https://blob.test/m1.jpg"]);
  });
});
