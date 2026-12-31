import { describe, expect, it } from "vitest";
import { LEVELS, type PerceptionCore } from "./core";
import { PERCEPTION_CORES, RIBBON_WORDS, ribbonCore, staffangleCore } from "./games";
import { perceptionSolo } from "./solo";
import { flybyCore, snowsumCore } from "./counts";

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

  it("S28-AC2 S28-AC10: solo is one task at the hardest level; its answer scores its closeness, no answer in time scores 0", () => {
    let s = solo.create({}, 4, { now: T0 });
    expect(s.tasks.map((t) => t.level)).toEqual([3]);
    const target = s.tasks[0]?.target ?? 0;
    const r = solo.move(s, {}, { answer: target }, { now: T0 + 1000 });
    if (!r.ok) throw new Error(r.message);
    s = r.state;
    expect(solo.isOver(s)).toBe(true);
    expect(solo.score(s, 100)).toBe(100);
    expect(solo.view(s, {}, { now: T0 + 1100 })).toMatchObject({
      done: true,
      last: { closeness: 1 },
    });
    const late = solo.tick(solo.create({}, 4, { now: T0 }), {}, { now: T0 + 60_000 });
    expect(late.closeness).toEqual([0]);
    expect(solo.score(late, 100)).toBe(0);
    // The words fit one round: no rounds 2 and 3.
    expect(solo.instructions({}).lines.join(" ")).not.toMatch(/rounds? [123]/i);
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

describe("answer-straight-away games before the start", () => {
  it("S28-AC11: Staff Angle and Cut the Ribbon send their ask with the countdown, so the input shows the moment it ends", () => {
    const T = 1_000_000;
    const early = <Task>(core: PerceptionCore<Task, number>, content: object) => {
      const game = perceptionSolo(core);
      const c = game.content.parse(content);
      const s = game.create(c, 5, { now: T + 3000 });
      const before = game.view(s, c, { now: T });
      expect(before.phase).toBe("between");
      expect(before.scene).toEqual(game.view(s, c, { now: T + 3100 }).scene);
      expect(game.view(s, c, { now: T - 2000 }).scene).toBeNull();
    };
    early(staffangleCore, { look: "candycane" });
    early(ribbonCore, {});
  });
});

describe("the arcade look (spec 37)", () => {
  it("S28-AC12: with look arcade the staff is an arrow, the presents coins and the snowflakes bubbles, in the words and the scene", () => {
    const words = (core: PerceptionCore<never, never>, banned: RegExp, wanted: string) => {
      const game = perceptionSolo(core);
      const c = game.content.parse({ look: "arcade" });
      const lines = game.instructions(c).lines.join(" ");
      expect(lines).not.toMatch(banned);
      expect(lines).toContain(wanted);
      const s = game.create(c, 3, { now: 1_000_000 });
      expect(game.view(s, c, { now: 1_000_100 }).scene).toMatchObject({ look: "arcade" });
    };
    words(staffangleCore as never, /staff/i, "arrow");
    words(flybyCore as never, /present/i, "Coins");
    words(snowsumCore as never, /snowflake/i, "Bubbles");
    // The answer it says afterwards uses the look's words too.
    const fly = perceptionSolo(flybyCore);
    const c = fly.content.parse({ look: "arcade" });
    const s = fly.create(c, 3, { now: 1_000_000 });
    const done = fly.tick(s, c, { now: 1_100_000 });
    expect(fly.view(done, c, { now: 1_100_000 }).last?.truth).toMatch(/coins$/);
  });
});
