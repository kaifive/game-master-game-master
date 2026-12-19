import { z } from "zod";
import { seededRandom } from "../random";
import { clamp01, type Level, type PerceptionCore } from "./core";

const pick = <T>(random: () => number, list: readonly T[]): T =>
  list[Math.floor(random() * list.length)] as T;
const between = (random: () => number, lo: number, hi: number) =>
  lo + Math.floor(random() * (hi - lo + 1));

// ---- Staff Angle: set the staff to an angle.

export type AngleTask = { level: Level; target: number };

/**
 * How far the staff can turn, by level: half a turn, then a full turn. Past
 * 360° it starts again from 0°, so going all the way round is never an
 * answer of its own (Khai, 2026-12-18, replacing round 3's 540°).
 */
export const STAFF_MAX: Record<Level, number> = { 1: 180, 2: 360, 3: 360 };

/** Degrees between two angles the short way round on a full dial, straight across on the half one. */
export const angleOff = (a: number, b: number, max: number) => {
  const d = Math.abs(a - b);
  return max >= 360 ? Math.min(d % 360, 360 - (d % 360)) : d;
};

/**
 * Closeness that rewards skill: full marks within `exact`, falling off
 * steeply to nothing at `zero`, so a rough guess scores little (Khai, 2026-11-25).
 */
export const sharp = (off: number, exact: number, zero: number) =>
  off <= exact + 1e-9 ? 1 : clamp01((zero - off) / (zero - exact)) ** 2;

/** Seconds to set the staff, by level: less each round. */
export const STAFF_ANSWER_MS: Record<Level, number> = { 1: 15_000, 2: 12_000, 3: 9_000 };

export const staffangleCore: PerceptionCore<AngleTask, number> = {
  type: "staffangle",
  name: "Staff Angle",
  demo: "Turn the staff to the angle on the screen, by eye!",
  timeout: "Out of time? What's on your phone goes in.",
  instructions: [
    "The screen says an angle, like 35°.",
    "Drag the staff round until you think it's right.",
    "Round 1 goes up to 180°, rounds 2 and 3 a full turn (360°). Past 360° it starts again from 0°.",
    "Within 2° scores full points; a few more off and they drop fast.",
  ],
  deal(seed, level) {
    const random = seededRandom(seed);
    const step = level === 1 ? 15 : level === 2 ? 5 : 1;
    const top = STAFF_MAX[level] - 10;
    const target = step * between(random, Math.ceil(10 / step), Math.floor(top / step));
    return { level, target };
  },
  showMs: () => 0,
  // Less time each round: 15 s, then 12, then 9 (Khai, 2026-11-24).
  answerMs: (t) => STAFF_ANSWER_MS[t.level],
  answer: z.number(),
  valid: (t, a) => a >= 0 && a <= STAFF_MAX[t.level],
  closeness: (t, a) => sharp(angleOff(a, t.target, STAFF_MAX[t.level]), 2, 27),
  scene: (t) => ({ target: t.target, max: STAFF_MAX[t.level] }),
  truth: (t) => `${String(t.target)}°`,
  said: (_t, a) => `${String(Math.round(a))}°`,
};

// ---- Cut the Ribbon: how far along?

export type RibbonTask = { level: Level; at: number; label: string };

/** Where to cut, written as numbers, like 3/8, never in words (Khai, 2026-12-18). */
const FRACTIONS: Record<1 | 2, [number, number][]> = {
  1: [
    [1, 2],
    [1, 3],
    [2, 3],
    [1, 4],
    [3, 4],
  ],
  2: [
    [1, 5],
    [2, 5],
    [3, 5],
    [4, 5],
    [1, 8],
    [3, 8],
    [5, 8],
    [7, 8],
  ],
};

export const ribbonCore: PerceptionCore<RibbonTask, number> = {
  type: "ribbon",
  name: "Cut the Ribbon",
  demo: "Cut the ribbon where the screen says, by eye!",
  timeout: "Out of time? What's on your phone goes in.",
  instructions: [
    "The screen says how far along to cut, like 1/3.",
    "Tap the ribbon where you'd cut it; tap again to move it.",
    "Lock it in. Spot on scores full points; a little off and they drop fast. Three cuts, each trickier.",
  ],
  deal(seed, level) {
    const random = seededRandom(seed);
    if (level === 3) {
      const tenths = pick(random, [1, 2, 3, 4, 6, 7, 8, 9]);
      return { level, at: tenths / 10, label: `${String(tenths * 10)}% of the way` };
    }
    const [n, d] = pick(random, FRACTIONS[level]);
    return { level, at: n / d, label: `${String(n)}/${String(d)} of the way` };
  },
  showMs: () => 0,
  answerMs: () => 10_000,
  answer: z.number(),
  valid: (_t, a) => a >= 0 && a <= 1,
  closeness: (t, a) => sharp(Math.abs(a - t.at), 0.01, 0.12),
  scene: (t, phase) => ({ label: t.label, at: phase === "reveal" ? t.at : null }),
  truth: (t) => `${String(Math.round(t.at * 100))}% along`,
  said: (_t, a) => `${String(Math.round(a * 100))}% along`,
};

export const PERCEPTION_CORES = [staffangleCore, ribbonCore] as const;
