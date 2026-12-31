import { describe, expect, it } from "vitest";
import { dealFormation, FLYBY_ROUNDS } from "../counts";
import { gameLogic } from "../registry";
import { LEVELS } from "./core";
import { countCloseness, flybyCore, snowsumCore, type FlybyTask } from "./counts";

const T0 = 1_000_000;

describe("the counting games solo (spec 30)", () => {
  it("S30-AC2: Fly-by Count and Snow Sum each run solo: three rounds at the showdown's levels, scored by its own rule", () => {
    // Exact is 1; it falls away to 0 at a miss of half the number (at least 5).
    expect(countCloseness(12, 12)).toBe(1);
    expect(countCloseness(9, 12)).toBe(0.5);
    expect(countCloseness(18, 12)).toBe(0);
    expect(countCloseness(-1, 2)).toBeCloseTo(0.4);
    for (const type of ["flyby", "snowsum"]) {
      const logic = gameLogic(type);
      if (!logic) throw new Error(type);
      const c = logic.content.parse({});
      const s = logic.create(c, 5, { now: T0 }) as { tasks: { level: number }[] };
      // One round, the hardest (S28-AC10).
      expect(s.tasks.map((t) => t.level)).toEqual([3]);
    }
    // The solo deal is the showdown's: the same rounds.
    for (const level of LEVELS)
      expect(flybyCore.deal(9, level).count).toBe(
        dealFormation(9, FLYBY_ROUNDS[level - 1] ?? FLYBY_ROUNDS[0]!).count,
      );
    const snow = snowsumCore.deal(4, 3);
    expect(snowsumCore.closeness(snow, snow.total + 1)).toBe(
      countCloseness(snow.total + 1, snow.total),
    );
    expect(snowsumCore.valid(snow, -51)).toBe(false);
    // Fly-by's later rounds ask about one kind of present.
    const kind = flybyCore.deal(4, 3);
    expect(kind.ask).not.toBeNull();
    expect(flybyCore.truth(kind)).toMatch(/^\d+ (red|white|green) presents$/);
    // Solo Fly-by is round 3's crowd, but counting them all (Khai, 2026-12-20).
    for (let seed = 1; seed <= 40; seed++) {
      const task = (gameLogic("flyby")?.create({}, seed, { now: T0 }) as { tasks: FlybyTask[] })
        .tasks[0];
      expect(task?.ask).toBeNull();
      // Five fewer than round 3 (Khai, 2026-12-20: "too many items maybe like 5 less").
      expect(task?.count).toBeGreaterThanOrEqual(FLYBY_ROUNDS[2]!.min - 5);
      expect(task?.count).toBeLessThanOrEqual(FLYBY_ROUNDS[2]!.max - 5);
    }
  });

  it("S30-AC2: points are the game's points times the closeness; no answer counts 0", () => {
    const logic = gameLogic("flyby");
    if (!logic) throw new Error("flyby");
    const c = logic.content.parse({});
    const s = logic.create(c, 2, { now: T0 }) as never;
    const task = (s as unknown as { tasks: FlybyTask[] }).tasks[0] as FlybyTask;
    const r = logic.move(s, c, { answer: task.count + 1 }, { now: T0 + task.ms + 100 });
    if (!r.ok) throw new Error(r.message);
    expect(logic.isOver(r.state)).toBe(true);
    expect(logic.score(r.state, 90)).toBe(
      Math.round(90 * countCloseness(task.count + 1, task.count)),
    );
  });

  it("S28-AC11: before the start, the show's picture comes up to 4 s early, never the question or the count", () => {
    const logic = gameLogic("flyby");
    if (!logic) throw new Error("flyby");
    const c = logic.content.parse({});
    const s = logic.create(c, 3, { now: T0 + 3000 });
    const task = (s as { tasks: FlybyTask[] }).tasks[0] as FlybyTask;
    expect(logic.view(s, c, { now: T0 })).toMatchObject({
      phase: "between",
      scene: { cells: task.cells },
    });
    expect(JSON.stringify(logic.view(s, c, { now: T0 }))).not.toContain('"count"');
    expect(logic.view(s, c, { now: T0 - 2000 })).toMatchObject({ phase: "between", scene: null });
  });

  it("S30-AC3: nothing that gives the answer away shows outside the show", () => {
    const fly = flybyCore.deal(1, 1);
    expect(flybyCore.scene(fly, "show")).toMatchObject({ cells: fly.cells });
    expect(flybyCore.scene(fly, "answer")).toEqual({ ask: null });
    expect(flybyCore.scene(fly, "reveal")).toEqual({ count: fly.count, ask: null });
    const snow = snowsumCore.deal(1, 1);
    expect(snowsumCore.scene(snow, "answer")).toBeNull();
    // Which kind Fly-by asks about comes only after the show.
    const later = flybyCore.deal(2, 2);
    expect(flybyCore.scene(later, "show")).not.toHaveProperty("ask");
    expect(flybyCore.scene(later, "answer")).toEqual({ ask: later.ask });
    const solo = gameLogic("snowsum");
    if (!solo) throw new Error("snowsum");
    const c = solo.content.parse({});
    const s = solo.create(c, 3, { now: T0 });
    // 5 flakes of 1.4 s: at 10 s the flakes are gone and the answer is open.
    expect(solo.view(s, c, { now: T0 + 10_000 })).toMatchObject({ phase: "answer", scene: null });
  });
});
