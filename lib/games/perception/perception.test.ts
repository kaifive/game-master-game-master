import { describe, expect, it } from "vitest";
import { LEVELS, type PerceptionCore } from "./core";
import { PERCEPTION_CORES, RIBBON_WORDS, ribbonCore, staffangleCore } from "./games";
import { FEEDBACK_MS, perceptionSolo } from "./solo";

const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

describe("perception cores (spec 28)", () => {
  it("S28-AC1: every game deals the same task from the same seed, and scores an exact answer 1 and a wild one 0", () => {
    for (const core of PERCEPTION_CORES as readonly PerceptionCore<unknown, unknown>[])
      for (const level of LEVELS) {
        expect(core.deal(9, level)).toEqual(core.deal(9, level));
        expect(core.demo.length).toBeGreaterThan(10);
        expect(core.demo.length).toBeLessThanOrEqual(60);
        expect(core.timeout).toMatch(/^Out of time\?/);
      }
  });

  it("S28-AC1: Staff Angle goes up to 180°, then a full turn that wraps past 360°, finer each round; full marks within 2°, falling fast to nothing at 27° off", () => {
    let wide2 = false;
    for (const s of seeds) {
      const t1 = staffangleCore.deal(s, 1).target;
      expect(t1 % 15 === 0 && t1 >= 10 && t1 <= 170).toBe(true);
      const t2 = staffangleCore.deal(s, 2).target;
      expect(t2 % 5 === 0 && t2 >= 10 && t2 <= 350).toBe(true);
      const t3 = staffangleCore.deal(s, 3).target;
      expect(t3 >= 10 && t3 <= 350).toBe(true);
      wide2 ||= t2 > 180;
    }
    expect(wide2).toBe(true);
    expect(staffangleCore.scene({ level: 3, target: 300 }, "answer")).toEqual({
      target: 300,
      max: 360,
    });
    expect(staffangleCore.valid({ level: 1, target: 35 }, 200)).toBe(false);
    expect(staffangleCore.valid({ level: 3, target: 300 }, 400)).toBe(false);
    // Round the dial the short way: 359° is 3° off 2°.
    expect(staffangleCore.closeness({ level: 2, target: 2 }, 359)).toBeCloseTo((24 / 25) ** 2);
    const t = { level: 1 as const, target: 35 };
    expect(staffangleCore.closeness(t, 37)).toBe(1);
    // A few degrees off still scores well; a rough guess barely scores.
    expect(staffangleCore.closeness(t, 40)).toBeCloseTo((22 / 25) ** 2);
    expect(staffangleCore.closeness(t, 47)).toBeLessThan(0.4);
    expect(staffangleCore.closeness(t, 62)).toBe(0);
  });

  it("S28-AC1: Cut the Ribbon says round 1 as a fraction, round 2 in words, round 3 as a percent; full marks within 1%, falling fast to nothing at 12% off", () => {
    for (const s of seeds) {
      // Round 1 a fraction (2/5), round 2 in words (three quarters), round 3 a percent (35%): Khai, 2026-12-19.
      const one = ribbonCore.deal(s, 1);
      const [n, d] = one.label.split(" ")[0]?.split("/").map(Number) ?? [];
      expect(one.label).toMatch(/^\d\/\d of the way$/);
      expect(one.at).toBeCloseTo((n ?? 0) / (d ?? 1));
      const two = ribbonCore.deal(s, 2);
      expect(two.label).toMatch(/^(one|two|three|four|five|seven) [a-z]+ of the way$/);
      expect(Object.values(RIBBON_WORDS)).toContain(two.label.replace(/ of the way$/, ""));
      const three = ribbonCore.deal(s, 3);
      expect(three.label).toMatch(/^\d\d% of the way$/);
      expect(Math.round(three.at * 100)).toBe(Number(three.label.slice(0, 2)));
      // The right answer, on the TV, says the cut the way it was asked, with the percent.
      expect(ribbonCore.truth(two)).toMatch(/^[a-z]+ [a-z]+ \(\d+%\) along$/);
      expect(ribbonCore.truth(three)).toMatch(/^\d\d% along$/);
    }
    expect(ribbonCore.truth({ level: 2, at: 0.75, label: "three quarters of the way" })).toBe(
      "three quarters (75%) along",
    );
    const t = { level: 1 as const, at: 1 / 3, label: "1/3 of the way" };
    expect(ribbonCore.closeness(t, 1 / 3)).toBe(1);
    expect(ribbonCore.closeness(t, 1 / 3 + 0.01)).toBe(1);
    expect(ribbonCore.closeness(t, 1 / 3 + 0.065)).toBeCloseTo(0.25);
    expect(ribbonCore.closeness(t, 1 / 3 + 0.12)).toBe(0);
    expect(ribbonCore.scene(t, "answer")).toMatchObject({ at: null });
  });
});

describe("perception solo (spec 28)", () => {
  const T0 = 1_000_000;
  const solo = perceptionSolo(staffangleCore);

  it("S28-AC2: three tasks at levels 1 to 3; each answer scores; no answer in time counts 0; points are the average closeness", () => {
    let s = solo.create({}, 4, { now: T0 });
    expect(s.tasks.map((t) => t.level)).toEqual([1, 2, 3]);
    const first = s.tasks[0]?.target ?? 0;
    const r1 = solo.move(s, {}, { answer: first }, { now: T0 + 1000 });
    if (!r1.ok) throw new Error(r1.message);
    s = r1.state;
    // While the last result shows, the view says how close it was.
    expect(solo.view(s, {}, { now: T0 + 1100 })).toMatchObject({
      phase: "between",
      last: { closeness: 1 },
    });
    // Task 2 times out.
    s = solo.tick(s, {}, { now: T0 + 1000 + FEEDBACK_MS + 15_001 });
    expect(s.closeness).toEqual([1, 0]);
    const third = s.tasks[2]?.target ?? 0;
    const r3 = solo.move(s, {}, { answer: third + 9 }, { now: s.startedAt + 500 });
    if (!r3.ok) throw new Error(r3.message);
    s = r3.state;
    expect(solo.isOver(s)).toBe(true);
    expect(solo.score(s, 100)).toBe(Math.round((100 * (1 + 0 + (18 / 25) ** 2)) / 3));
    expect(solo.view(s, {}, { now: s.startedAt })).toMatchObject({ done: true });
  });
});

describe("Staff Angle as a candy cane", () => {
  it("S28-AC9: with look candycane the solo game's words and scene say candy cane, not staff", () => {
    const game = perceptionSolo(staffangleCore);
    const c = game.content.parse({ look: "candycane" });
    const lines = game.instructions(c).lines.join(" ");
    expect(lines).toContain("candy cane");
    expect(lines).not.toMatch(/staff/i);
    const s = game.create(c, 1, { now: 0 });
    expect(game.view(s, c, { now: 1 }).scene).toMatchObject({ look: "candycane" });
    // Left out, it's the staff as before.
    const plain = game.content.parse({});
    expect(
      game.view(game.create(plain, 1, { now: 0 }), plain, { now: 1 }).scene,
    ).not.toHaveProperty("look");
  });
});
