import { z } from "zod";
import type { GameLogic, MoveResult } from "../model";
import { type Level, type Phase, type PerceptionCore } from "./core";

const HARDEST: Level = 3;
/** How early a show's picture comes, so the phone has it when the countdown ends (S28-AC11). */
export const SHOW_AHEAD_MS = 4000;

/**
 * A perception game as a solo game (spec 28, S28-AC2): three tasks, levels 1
 * to 3, each shown then answered on the phone. Points: the game's points times
 * the average closeness. No answer in time counts 0.
 */

/** How long the phone shows how close an answer was before the next task. */
export const FEEDBACK_MS = 1800;
/** How much later than the server's clock a phone-timed answer may claim (network both ways). */
export const CLAIM_SLACK_MS = 1000;

export type SoloState<T, A> = {
  tasks: T[];
  /** Which task is on, 0 to 2; 3 once done. */
  at: number;
  /** When the current task started (may be ahead, while the last one's result shows). */
  startedAt: number;
  answers: (A | null)[];
  closeness: number[];
  step: number;
};

export type SoloView = {
  task: number;
  of: number;
  level: Level | null;
  /** Ms since the task started (negative while the last result shows), so the phone can anchor its clock. */
  elapsed: number;
  showMs: number;
  answerMs: number;
  phase: Phase | "between" | "done";
  scene: unknown;
  /** The last answer's result, while it shows. */
  last: { closeness: number; said: string | null; truth: string } | null;
  closeness: number[];
  done: boolean;
};

/**
 * What the solo game can be dressed as: Staff Angle's staff as a candy cane,
 * for crowds who don't know wushu (S28-AC9).
 */
const SoloContent = z
  .object({ look: z.enum(["staff", "candycane", "arcade"]).optional() })
  .strict();
type SoloContent = z.infer<typeof SoloContent>;
/** The words each look swaps in (S28-AC9, S28-AC12): the candy cane, or the arcade's arrow, coins and bubbles. */
const WORDS: Record<"candycane" | "arcade", [RegExp, string][]> = {
  candycane: [
    [/staff/g, "candy cane"],
    [/Staff/g, "Candy cane"],
  ],
  arcade: [
    [/staff/g, "arrow"],
    [/Staff/g, "Arrow"],
    [/presents/g, "coins"],
    [/Presents/g, "Coins"],
    [/present/g, "coin"],
    [/snowflakes/g, "bubbles"],
    [/Snowflakes/g, "Bubbles"],
    [/snowflake/g, "bubble"],
    [/fall one at a time/g, "pop up one at a time"],
  ],
};
const lookOf = (c: SoloContent) => (c.look === "staff" ? undefined : c.look);
const dressed = (c: SoloContent, line: string) => {
  const look = lookOf(c);
  return look ? WORDS[look].reduce((s, [from, to]) => s.replace(from, to), line) : line;
};

export function perceptionSolo<T, A>(
  core: PerceptionCore<T, A>,
): GameLogic<SoloContent, SoloState<T, A>, SoloView> {
  const Move = z.object({ answer: core.answer });

  /** Records the current task's answer (or none) and starts the next after a pause. */
  const finish = (s: SoloState<T, A>, answer: A | null, at: number): SoloState<T, A> => {
    const task = s.tasks[s.at];
    if (!task) return s;
    return {
      ...s,
      answers: [...s.answers, answer],
      closeness: [...s.closeness, answer === null ? 0 : core.closeness(task, answer)],
      at: s.at + 1,
      startedAt: at + FEEDBACK_MS,
      step: s.step + 1,
    };
  };

  const deadline = (s: SoloState<T, A>) => {
    const task = s.tasks[s.at];
    return task ? s.startedAt + core.showMs(task) + core.answerMs(task) : Infinity;
  };

  return {
    content: SoloContent,
    instructions: (c) => ({
      title: "How to play",
      lines: (core.solo?.instructions ?? core.instructions).map((line) => dressed(c, line)),
    }),
    create: (_c, seed, { now }) => ({
      // One task, the hardest (Khai, 2026-12-20; S28-AC10).
      tasks: [core.solo?.deal?.(seed) ?? core.deal(seed, HARDEST)],
      at: 0,
      startedAt: now,
      answers: [],
      closeness: [],
      step: 0,
    }),
    tick(s, _c, { now }) {
      let out = s;
      while (out.at < out.tasks.length && now > deadline(out))
        out = finish(out, null, deadline(out));
      return out;
    },
    view(s, c, { now }) {
      const task = s.tasks[s.at];
      const prevTask = s.tasks[s.at - 1];
      const prev = s.answers[s.at - 1];
      const showingLast =
        s.at > 0 && (now < s.startedAt || s.at >= s.tasks.length) && prevTask !== undefined;
      const last = showingLast
        ? {
            closeness: s.closeness[s.at - 1] ?? 0,
            said:
              prev === null || prev === undefined ? null : dressed(c, core.said(prevTask, prev)),
            truth: dressed(c, core.truth(prevTask)),
          }
        : null;
      if (!task)
        return {
          task: s.tasks.length,
          of: s.tasks.length,
          level: null,
          elapsed: 0,
          showMs: 0,
          answerMs: 0,
          phase: "done",
          scene: null,
          last,
          closeness: s.closeness,
          done: true,
        };
      const elapsed = now - s.startedAt;
      const phase: SoloView["phase"] =
        elapsed < 0 ? "between" : elapsed < core.showMs(task) ? "show" : "answer";
      return {
        task: s.at + 1,
        of: s.tasks.length,
        level: HARDEST,
        elapsed,
        showMs: core.showMs(task),
        answerMs: core.answerMs(task),
        phase,
        // Only what this moment may show (S28-AC4).
        scene: (() => {
          // Before the start, a show's picture comes early (never the question or the
          // answer), so the phone draws it the moment the countdown ends (S28-AC11).
          // A game answered straight away sends its ask early too (S28-AC11).
          if (phase === "between" && elapsed < -SHOW_AHEAD_MS) return null;
          const upNext = core.showMs(task) > 0 ? "show" : "answer";
          const scene = core.scene(
            task,
            phase === "between" ? upNext : phase === "show" ? "show" : "answer",
          );
          const look = lookOf(c);
          return look && scene ? { ...scene, look } : scene;
        })(),
        last,
        closeness: s.closeness,
        done: false,
      };
    },
    move(s, _c, raw, { now }): MoveResult<SoloState<T, A>> {
      const parsed = Move.safeParse(raw);
      const task = s.tasks[s.at];
      if (!parsed.success || !task)
        return { ok: false, message: "That answer isn't part of this game." };
      const answer = parsed.data.answer;
      const elapsed = now - s.startedAt;
      if (elapsed < core.showMs(task) && !core.claims)
        return { ok: false, message: "Watch first!" };
      if (elapsed < 0) return { ok: false, message: "Not yet!" };
      if (!core.valid(task, answer)) return { ok: false, message: "That answer doesn't fit." };
      // Phone-timed answers can't claim a moment that hasn't happened yet (S28-AC5).
      if (core.claims && core.claims(answer) > elapsed + CLAIM_SLACK_MS)
        return { ok: false, message: "Those taps aren't possible." };
      return { ok: true, state: finish(s, answer, now) };
    },
    isOver: (s) => s.at >= s.tasks.length,
    score: (s, points) =>
      Math.round((points * s.closeness.reduce((a, b) => a + b, 0)) / Math.max(1, s.tasks.length)),
    step: (s) => s.step,
  };
}
