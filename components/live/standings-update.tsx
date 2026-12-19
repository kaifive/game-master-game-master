"use client";

import { useEffect, useState } from "react";
import { RiseIcon } from "@/components/icons/game";
import { useFlip, useReducedMotion } from "@/components/motion";
import { useTheme } from "@/components/theme/context";
import { barShare } from "@/lib/motion";
import { readableInk } from "@/lib/themes";
import { cx } from "@/lib/ui";

export type StandingsRow = {
  id: string;
  name: string;
  color: number;
  /** The team's event total before this showdown, and after it. */
  before: number;
  after: number;
};

/** How long the old standings hold before the points roll on (S24-AC10). */
export const STANDINGS_HOLD_MS = 1500;
/** How long the points take to roll on; teams overtake as they go (S24-AC10). */
export const STANDINGS_ROLL_MS = 3000;
/** How often the roll re-scores and re-sorts the rows. */
const ROLL_STEP_MS = 50;

/** A team's total part-way through the roll: eases out, so big gains slow as they land. */
function rollScore(r: StandingsRow, p: number) {
  const eased = 1 - (1 - Math.min(1, Math.max(0, p))) ** 2;
  return Math.round(r.before + (r.after - r.before) * eased);
}

/** Places with ties sharing: 1, 2, 2, 4. Same-score rows keep name order. */
function ranked(rows: StandingsRow[], score: (r: StandingsRow) => number) {
  const sorted = [...rows].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
  const ranks = new Map<string, number>();
  sorted.forEach((r, i) => {
    const prev = sorted[i - 1];
    ranks.set(r.id, prev && score(prev) === score(r) ? (ranks.get(prev.id) ?? i + 1) : i + 1);
  });
  return { sorted, ranks };
}

/**
 * The team leaderboard updating at the end of a showdown (S24-AC10): the old
 * standings, then each team's showdown points rolling onto its total, the rows
 * re-sorting as the totals climb so teams overtake one another mid-roll, with
 * who moved up marked once it lands. Under
 * reduced motion it shows the new standings at once. Lays out for 10 teams.
 */
export function StandingsUpdate({ rows }: { rows: StandingsRow[] }) {
  const still = useReducedMotion();
  // Roll progress: null while the old standings hold, then 0 → 1 as the points roll on.
  const [progress, setProgress] = useState<number | null>(null);
  const p = still ? 1 : progress;
  useEffect(() => {
    if (still) return;
    let tick: ReturnType<typeof setInterval> | undefined;
    const hold = setTimeout(() => {
      const start = Date.now();
      setProgress(0);
      tick = setInterval(() => {
        const next = Math.min(1, (Date.now() - start) / STANDINGS_ROLL_MS);
        setProgress(next);
        if (next >= 1) clearInterval(tick);
      }, ROLL_STEP_MS);
    }, STANDINGS_HOLD_MS);
    return () => {
      clearTimeout(hold);
      clearInterval(tick);
    };
  }, [still]);

  const phase = p === null ? "before" : p < 1 ? "rolling" : "after";
  const after = phase === "after";
  const scoreOf = (r: StandingsRow) => (p === null ? r.before : rollScore(r, p));
  const old = ranked(rows, (r) => r.before);
  const now = ranked(rows, (r) => r.after);
  const { sorted, ranks } = ranked(rows, scoreOf);
  const flip = useFlip(sorted.map((r) => r.id));
  const tokens = useTheme()?.tokens;
  const max = Math.max(1, ...rows.map((r) => r.after));

  return (
    <ol
      aria-label="Team standings"
      data-phase={phase}
      className="m-0 grid list-none content-start gap-[1.2vh] p-0"
    >
      {sorted.map((r) => {
        const score = scoreOf(r);
        const gained = r.after - r.before;
        const moved = (old.ranks.get(r.id) ?? 0) - (now.ranks.get(r.id) ?? 0);
        const ink = readableInk(tokens?.[`team-${String(r.color)}`] ?? "#555555");
        return (
          <li
            key={r.id}
            ref={flip(r.id)}
            aria-label={`${String(ranks.get(r.id) ?? 0)}. ${r.name}, ${String(score)} points${
              after && gained > 0 ? `, +${String(gained)}` : ""
            }${after && moved > 0 ? `, up ${String(moved)}` : ""}`}
            className="grid grid-cols-[3.5rem_1fr_9rem] items-center gap-4"
          >
            <span
              aria-hidden="true"
              className="text-right font-gm-display text-[clamp(1.4rem,4.2vh,3rem)] font-bold text-gm-accent-ink"
            >
              {ranks.get(r.id)}
            </span>
            <div aria-hidden="true" className="min-w-0">
              <div
                className="flex h-[clamp(2.4rem,6.4vh,4.6rem)] min-w-fit items-center justify-between gap-4 rounded-gm px-4 font-bold"
                style={{
                  width: `${String(Math.max(18, Math.round(barShare(score, max) * 100)))}%`,
                  background: `var(--gm-team-${String(r.color)})`,
                  color: ink,
                }}
              >
                <span className="truncate text-[clamp(1.1rem,3.2vh,2.4rem)]">{r.name}</span>
                <span className="font-gm-display text-[clamp(1.3rem,3.8vh,2.8rem)] tabular-nums">
                  {score}
                </span>
              </div>
            </div>
            <span aria-hidden="true" className="flex items-center gap-2 font-gm-display font-bold">
              {gained > 0 && (
                <span
                  className={cx(
                    "text-[clamp(1.1rem,3.2vh,2.4rem)] text-gm-accent-ink tabular-nums",
                    "motion-safe:transition-opacity motion-safe:duration-[var(--gm-motion-base)]",
                    phase === "before" ? "opacity-0" : "opacity-100",
                  )}
                >
                  +{gained}
                </span>
              )}
              {after && moved > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-gm-tile-correct px-2 text-[clamp(0.9rem,2.4vh,1.8rem)] text-gm-tile-correct-ink">
                  <RiseIcon size={20} />
                  {moved}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
