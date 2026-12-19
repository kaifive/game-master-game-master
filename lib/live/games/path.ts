import { z } from "zod";
import { seededRandom } from "@/lib/games";
import { lapRounds, leadOrder } from "../fairness";
import { defineShowdown, type Role, type ShowdownGame, type TurnInfo } from "../model";
import { roundShare } from "./scoring";

/**
 * Memory Path (spec 27, S27-AC1): a path lights up on the TV and hides;
 * teams take turns crossing it from memory. A wrong square or a slow step
 * knocks a team out; the squares it got right stay lit for the teams after.
 * Crossing scores most, getting part way less, and every team something.
 */
/**
 * Each round is harder than the last: a clearly longer path each round
 * (Khai, 2026-12-18). Squares light one at a time over `showMs`, a little
 * under half a second each, and then the whole path holds for PATH_HOLD_MS.
 * Round n uses level n, the last level repeating.
 */
const Level = z
  .object({
    minLength: z.number().int().min(4).max(40),
    maxLength: z.number().int().min(4).max(40),
    showMs: z.number().int().min(2000).max(20_000),
  })
  .refine((l) => l.minLength <= l.maxLength, "minLength must not be above maxLength");

export const PATH_LEVELS = [
  // At most 4 squares in a line, so even the shortest crossing turns twice: 11 squares.
  { minLength: 11, maxLength: 11, showMs: 5200 },
  { minLength: 14, maxLength: 14, showMs: 6200 },
  { minLength: 17, maxLength: 17, showMs: 7400 },
  // About as long as a clean path on the 5 by 9 board gets.
  { minLength: 18, maxLength: 19, showMs: 7600 },
  { minLength: 19, maxLength: 20, showMs: 7800 },
  { minLength: 19, maxLength: 20, showMs: 7800 },
];

/** How long the whole path stays up once every square has lit (Khai, 2026-12-18). */
export const PATH_HOLD_MS = 3000;

/** How long "Time's up" or "Off the path" shows before the next team starts (Khai, 2026-12-18). */
export const OUT_MS = 2500;

const Content = z
  .object({
    cols: z.number().int().min(3).max(8).default(5),
    rows: z.number().int().min(4).max(12).default(9),
    levels: z.array(Level).min(1).max(10).default(PATH_LEVELS),
    stepMs: z.number().int().min(2000).max(20_000).default(5000),
    /** A crossing's points; left out, the round's share of 150 (ADR-045). */
    points: z.number().int().min(1).max(500).optional(),
  })
  .refine(
    (c) => c.levels.every((l) => l.minLength >= c.rows),
    "a path crosses every row, so every minLength must be at least rows",
  );

/** The level for a round: harder each round, the last one repeating. */
export const levelFor = (levels: readonly z.infer<typeof Level>[], round: number) =>
  levels[Math.min(round, levels.length) - 1] ?? levels[0] ?? PATH_LEVELS[0];

export type Square = [number, number]; // [col, row], row 0 at the top

/**
 * The most squares a path has in a straight line, the square it turns on
 * counted in both lines (Khai, 2026-12-19: "no more than 4 in the same
 * direction"; he counts the squares, so 4 squares is 3 steps the same way).
 */
export const MAX_LINE = 4;
const MAX_RUN = MAX_LINE - 1;

/**
 * A path from the seed: starts on the bottom row, moves one square up, left
 * or right at a time, never onto a square it's been, never more than
 * MAX_LINE squares in a straight line, and ends on the top row, with a length
 * in range (S27-AC1).
 */
export function dealPath(
  seed: number,
  c: { cols: number; rows: number; minLength: number; maxLength: number },
): Square[] {
  const random = seededRandom(seed);
  let best: Square[] = [];
  for (let attempt = 0; attempt < 2000; attempt++) {
    const path: Square[] = [[Math.floor(random() * c.cols), c.rows - 1]];
    const seen = new Set([String(path[0])]);
    let lastSide = 0;
    // How many steps in a row have gone the same way (up, or the same side).
    let run = 0;
    let stuck = false;
    while ((path[path.length - 1]?.[1] ?? 0) > 0) {
      const [col, row] = path[path.length - 1] ?? [0, 0];
      // A step may not touch any earlier square but the one it came from, so the
      // path is one clean line with no blocks or forks to puzzle over.
      const touches = (x: number, y: number) =>
        path.slice(0, -1).some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) === 1);
      const sides = [-1, 1].filter(
        (d) =>
          d !== -lastSide &&
          !(d === lastSide && run >= MAX_RUN) &&
          col + d >= 0 &&
          col + d < c.cols &&
          !seen.has(String([col + d, row])) &&
          !touches(col + d, row),
      );
      // Sideways now and then, to wind the path; never so often it can't fit the length.
      const roomLeft = c.maxLength - path.length - row;
      // After MAX_RUN steps up it must turn; with nowhere to turn, this try is no good.
      const mustTurn = lastSide === 0 && run >= MAX_RUN;
      if (mustTurn && sides.length === 0) {
        stuck = true;
        break;
      }
      const side =
        sides.length > 0 && (mustTurn || (roomLeft > 0 && random() < 0.42))
          ? sides[Math.floor(random() * sides.length)]
          : undefined;
      // Going up onto a square beside an earlier one would fork too: go up only where it's clear.
      const next: Square = side !== undefined ? [col + side, row] : [col, row - 1];
      run = (side ?? 0) === lastSide ? run + 1 : 1;
      lastSide = side ?? 0;
      path.push(next);
      seen.add(String(next));
    }
    if (stuck) continue;
    if (path.length >= c.minLength && path.length <= c.maxLength) return path;
    if (
      Math.abs(path.length - c.minLength) < Math.abs(best.length - c.minLength) ||
      best.length === 0
    )
      best = path;
  }
  return best;
}

export type PathState = {
  path: Square[];
  cols: number;
  rows: number;
  order: string[];
  startsAt: number;
  showEndsAt: number;
  stepMs: number;
  /** Which team in `order` is crossing; order.length once everyone has gone. */
  at: number;
  /** Squares the crossing team has got right, counting the start square it's given. */
  progress: number;
  stepEndsAt: number;
  /** The most squares any team got right before going out: lit for the rest. */
  lit: number;
  /**
   * Each team's turn: the squares right when it ended, from the square it
   * started on (S27-AC6). `from` is missing on states from before it was kept.
   */
  results: Record<string, { reached: number; from?: number; crossed: boolean }>;
  /** Where the crossing team started: the last right square of the team before it. */
  from?: number;
  lastMiss: { teamId: string; square: Square } | null;
  winner: string | null;
  /** When the lighting up ends; the whole path then holds until showEndsAt. */
  revealEndsAt: number;
  /** The team that just went out and why, shown until the next team starts at `nextAt`. */
  lastOut: { teamId: string; why: "time" | "miss" } | null;
  nextAt: number;
};

const crossing = (s: PathState) => (s.winner === null ? (s.order[s.at] ?? null) : null);

/**
 * Each team starts on the path's first square, given (so the phone only needs
 * arrows, Khai 2026-11-24), and steps up, left or right from there.
 */
export const START = 1;

/** What a team that goes out scores of a crossing: a little for playing, the rest by squares (Khai, 2026-11-25). */
export const TAKING_PART = 0.1;
export const ALONG = 0.6;

/** Where a step from the crossing team's square lands: up, left or right. */
export function stepFrom(square: Square, dir: "up" | "left" | "right"): Square {
  const [col, row] = square;
  return dir === "up" ? [col, row - 1] : dir === "left" ? [col - 1, row] : [col + 1, row];
}

/**
 * The crossing team goes out (wrong or slow). The next team carries on from
 * its last right square, not from the bottom (Khai, 2026-12-19; S27-AC6).
 */
function out(s: PathState, now: number, miss: Square | null): PathState {
  const teamId = s.order[s.at] ?? "";
  return {
    ...s,
    results: {
      ...s.results,
      [teamId]: { reached: s.progress, from: s.from ?? START, crossed: false },
    },
    lit: Math.max(s.lit, s.progress),
    lastMiss: miss ? { teamId, square: miss } : null,
    at: s.at + 1,
    progress: s.progress,
    from: s.progress,
    // A beat to say who went out before the next team starts.
    lastOut: { teamId, why: miss ? "miss" : "time" },
    nextAt: now + OUT_MS,
    stepEndsAt: now + OUT_MS + s.stepMs,
  };
}

type C = z.infer<typeof Content>;
type ViewCtx = { role: Role; revealed: boolean; now: number };

function view(s: PathState, _c: unknown, { role, revealed, now }: ViewCtx) {
  const showing = now < s.showEndsAt;
  // While it shows, only the TV gets the path; it lights one square at a time on
  // the TV's own clock, every frame, so nothing jumps between polls (Khai, 2026-12-18).
  // The TV gets it ahead of the start too, so the first square lights on time, not a
  // poll late; it draws nothing before the start (S27-AC7).
  const shown = revealed ? s.path : showing && role.kind === "tv" ? s.path : [];
  const team = crossing(s);
  const between = now < s.nextAt;
  return {
    cols: s.cols,
    rows: s.rows,
    length: s.path.length,
    order: s.order,
    startsAt: s.startsAt,
    showEndsAt: s.showEndsAt,
    revealEndsAt: s.revealEndsAt,
    shown,
    /** Squares earlier teams got right: lit for everyone. */
    lit: s.path.slice(0, s.lit),
    /** The squares the crossing team has got right so far. */
    progress: s.path.slice(0, s.progress),
    crossing: now >= s.showEndsAt && !between ? team : null,
    /** Who just went out, while the room takes it in. */
    out: between ? s.lastOut : null,
    nextAt: s.nextAt,
    stepEndsAt: s.stepEndsAt,
    stepMs: s.stepMs,
    results: s.results,
    lastMiss: s.lastMiss,
    winner: s.winner,
    myTurn: role.kind !== "tv" && now >= s.showEndsAt && !between && team === role.teamId,
  };
}

/** How many squares are lit at `now` while the path shows: one more at a time, then all. */
export function litCount(
  g: { startsAt: number; revealEndsAt: number; length: number },
  now: number,
): number {
  if (now < g.startsAt) return 0;
  const each = (g.revealEndsAt - g.startsAt) / g.length;
  return Math.min(g.length, Math.floor((now - g.startsAt) / each) + 1);
}

const game: ShowdownGame<C, PathState> = {
  content: Content,
  demo: "Watch the path light up, then cross it one step at a time!",
  timeout: "Out of time? 5 seconds a step, or you're out.",
  rounds: (_c, teams) => lapRounds(teams),
  deal: (c, { seed, round, teams, startsAt }) => {
    const level = levelFor(c.levels, round) ?? { minLength: 12, maxLength: 16, showMs: 6000 };
    return {
      path: dealPath(seed, { cols: c.cols, rows: c.rows, ...level }),
      cols: c.cols,
      rows: c.rows,
      // Who crosses first rotates so every team goes first once (S24-AC6).
      order: leadOrder(teams, round - 1),
      startsAt,
      showEndsAt: startsAt + level.showMs + PATH_HOLD_MS,
      revealEndsAt: startsAt + level.showMs,
      stepMs: c.stepMs,
      at: 0,
      progress: START,
      from: START,
      stepEndsAt: startsAt + level.showMs + PATH_HOLD_MS + c.stepMs,
      lit: 0,
      results: {},
      lastMiss: null,
      winner: null,
      lastOut: null,
      nextAt: 0,
    };
  },
  move(s, _c, { teamId, move, now }) {
    const parsed = z
      .union([
        z.object({ dir: z.enum(["up", "left", "right"]) }),
        z.object({ square: z.tuple([z.number().int(), z.number().int()]) }),
      ])
      .safeParse(move);
    if (!parsed.success) return { ok: false, message: "Pick a way to go." };
    if (now < s.showEndsAt) return { ok: false, message: "Watch the path first!" };
    if (crossing(s) !== teamId || now < s.nextAt)
      return { ok: false, message: "It isn't your turn." };
    const here = s.path[s.progress - 1] ?? s.path[0] ?? [0, 0];
    const [col, row] = "dir" in parsed.data ? stepFrom(here, parsed.data.dir) : parsed.data.square;
    const want = s.path[s.progress];
    if (!want || want[0] !== col || want[1] !== row)
      return { ok: true, state: out(s, now, [col, row]) };
    const progress = s.progress + 1;
    if (progress === s.path.length)
      return {
        ok: true,
        state: {
          ...s,
          progress,
          winner: teamId,
          results: {
            ...s.results,
            [teamId]: { reached: progress, from: s.from ?? START, crossed: true },
          },
        },
      };
    return { ok: true, state: { ...s, progress, stepEndsAt: now + s.stepMs, lastMiss: null } };
  },
  // Too slow on a step is out, like a wrong one (A38).
  tick(s, _c, now) {
    let st = s;
    while (crossing(st) !== null && now >= st.showEndsAt && now > st.stepEndsAt)
      st = out(st, st.stepEndsAt, null);
    return st;
  },
  over: (s) => s.winner !== null || s.at >= s.order.length,
  // Crossing scores the round's share. Going out scores 10% for taking part plus up to
  // 60% for the squares it got itself, of those left when it started, so a team
  // carrying on from another's squares isn't paid for them (Khai, 2026-11-25; S27-AC6).
  score: (s, c, teams) => {
    const full = c.points ?? roundShare(lapRounds(teams.length));
    return Object.fromEntries(
      teams.map((t) => {
        const r = s.results[t];
        const from = r?.from ?? START;
        const got = r ? Math.max(0, r.reached - from) / Math.max(1, s.path.length - from) : 0;
        const share = t === s.winner ? 1 : TAKING_PART + ALONG * Math.min(1, got);
        return [t, Math.round(full * share)];
      }),
    );
  },
  turn: (s, _c, now): TurnInfo => {
    const team = crossing(s);
    return team && now >= s.showEndsAt && now >= s.nextAt ? { teamId: team, turnNo: s.at } : null;
  },
  view,
};

export const path = defineShowdown(game);
export type PathView = ReturnType<typeof view>;
