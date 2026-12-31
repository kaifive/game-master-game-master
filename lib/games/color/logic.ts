import { z } from "zod";
import type { GameLogic, MoveResult } from "../model";

/** Color Matcher (spec 18): pick on a color wheel to match a color from memory. */
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a color like #882E7E.");
export const ColorContent = z
  .object({
    target: Hex,
    prompt: z.string().min(1).max(120).optional(),
    /**
     * Show the color this long first, then hide it for the wheel (spec 37):
     * for a color nobody knows by heart (Khai, 2026-12-31: "a school bus is subjective").
     */
    glimpseMs: z.number().int().min(500).max(5000).optional(),
  })
  .strict();
export type ColorContent = z.infer<typeof ColorContent>;

const prompt = (c: ColorContent) => c.prompt ?? "Match the color";

/**
 * All the points within this distance on the wheel; none at ZERO_AT. Tighter
 * since brightness went (Khai, 2026-12-19: "make it harder"): 10° off in shade
 * earns about 77%, 20° off about 46%, 30° off about 15%, 40° off nothing, and a
 * quarter off on strength about 41%.
 */
export const FULL_AT = 0.03;
export const ZERO_AT = 0.4;

type Rgb = [number, number, number];

/** Hue (0–360), saturation and brightness (0–1) to red, green and blue. */
export function hsvToRgb({ h, s, v }: { h: number; s: number; v: number }): Rgb {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}

export const toHex = ([r, g, b]: Rgb) =>
  `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
const fromHex = (hex: string): Rgb =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

/** Red, green and blue to the wheel's shade (degrees), strength and brightness (0 to 1). */
export function toHsv([r, g, b]: Rgb): { h: number; s: number; v: number } {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const d = max - Math.min(R, G, B);
  let h = 0;
  if (d > 0)
    h =
      max === R
        ? 60 * (((G - B) / d + 6) % 6)
        : max === G
          ? 60 * ((B - R) / d + 2)
          : 60 * ((R - G) / d + 4);
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

/**
 * How far apart two colors are on the color wheel: the distance between the
 * two points (shade around it, strength out from the middle, the wheel's
 * radius being 1). Brightness isn't a control any more: the wheel is drawn at
 * the target's brightness, so it doesn't count (QA F13, 2026-12-18; before
 * that, the gap on a brightness slider counted the same as the wheel).
 */
export function colorDistance(a: string, b: string): number {
  const p = toHsv(fromHex(a));
  const q = toHsv(fromHex(b));
  const rad = Math.PI / 180;
  return Math.hypot(
    p.s * Math.cos(p.h * rad) - q.s * Math.cos(q.h * rad),
    p.s * Math.sin(p.h * rad) - q.s * Math.sin(q.h * rad),
  );
}

/** The color wheel as a CSS background: red at the top, white in the middle. */
export const COLOR_WHEEL =
  "radial-gradient(closest-side, #fff, rgba(255,255,255,0)), conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)";

/** The target's brightness, to two places: the wheel is drawn at it. */
const brightnessOf = (hex: string) => Math.round(toHsv(fromHex(hex)).v * 100) / 100;

/** The share of points for a distance (S18-AC2). */
export const colorShare = (d: number) =>
  d <= FULL_AT ? 1 : Math.max(0, 1 - (d - FULL_AT) / (ZERO_AT - FULL_AT));

export type ColorState = {
  picked: string | null;
  target: string;
  step: number;
  /** When the run started, for the glimpse; missing on runs from before it. */
  shownAt?: number;
};
export type ColorView =
  | {
      kind: "look";
      /** The color to remember, shown for the glimpse only. */
      color: string;
      msLeft: number;
    }
  | {
      kind: "pick";
      prompt: string;
      /** The brightness (0 to 1) the wheel is drawn at: the target's, so only shade and strength are picked. */
      v: number;
    }
  | {
      kind: "done";
      picked: string;
      /** Kept back when the event is replayable, so a replay can't just copy it (S18-AC2). */
      target: string | null;
      match: number;
    };

const Move = z.object({ type: z.literal("pick"), color: Hex });
const fail = (message: string): MoveResult<ColorState> => ({ ok: false, message });

export const color: GameLogic<ColorContent, ColorState, ColorView> = {
  content: ColorContent,
  instructions: (c) => ({
    title: "How to play",
    lines: [
      `${prompt(c)}.`,
      "Tap or drag on the wheel to pick the shade and how strong it is, then lock it in.",
      "The closer you get, the more points.",
    ],
  }),
  create: (c, _seed, { now }) => ({
    picked: null,
    target: c.target.toUpperCase(),
    step: 0,
    shownAt: now,
  }),
  tick: (s) => s,
  view: (s, c, { now, replayable }) =>
    s.picked === null && c.glimpseMs && now < (s.shownAt ?? 0) + c.glimpseMs
      ? { kind: "look", color: s.target, msLeft: (s.shownAt ?? 0) + c.glimpseMs - now }
      : s.picked === null
        ? { kind: "pick", prompt: prompt(c), v: brightnessOf(s.target) }
        : {
            kind: "done",
            picked: s.picked,
            target: replayable === true ? null : s.target,
            match: Math.round(colorShare(colorDistance(s.picked, s.target)) * 100),
          },
  move(s, _c, raw) {
    const parsed = Move.safeParse(raw);
    if (!parsed.success) return fail("Pick a color.");
    if (s.picked !== null) return fail("You've already locked in a color.");
    return { ok: true, state: { ...s, picked: parsed.data.color.toUpperCase(), step: s.step + 1 } };
  },
  isOver: (s) => s.picked !== null,
  score: (s, points) =>
    s.picked === null ? 0 : Math.round(points * colorShare(colorDistance(s.picked, s.target))),
  step: (s) => s.step,
};
