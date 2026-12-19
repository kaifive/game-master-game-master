"use client";

import { useHydrated } from "@/components/motion";
import { cx } from "@/lib/ui";
import { useFrame } from "../use-live";

/**
 * Bits the showdown demos share (S24-AC4): a clock that loops while the demo
 * plays, and a small team chip, so a demo can show turns passing between teams.
 */

/** How long one loop of a demo takes, unless the game says otherwise. */
export const DEMO_LOOP_MS = 5000;

const pageClock = () => performance.now();

/**
 * Where the demo is in its loop, in ms: runs every frame while it plays, and
 * holds at `at` when still (reduced motion) or before the page has hydrated.
 */
export function useDemoClock(still: boolean, at: number, period = DEMO_LOOP_MS) {
  const hydrated = useHydrated();
  useFrame(!still && hydrated);
  return still || !hydrated ? at : pageClock() % period;
}

/** A team's color dot and short name, as the demos show whose turn it is. */
export function DemoTeam({
  color,
  name,
  className,
}: {
  color: number;
  name: string;
  className?: string;
}) {
  return (
    <span
      className={cx("inline-flex items-center gap-[0.3em] font-gm-display font-bold", className)}
    >
      <span
        aria-hidden="true"
        className="inline-block size-[0.8em] rounded-full ring-2 ring-gm-text"
        style={{ background: `var(--gm-team-${String(color)})` }}
      />
      {name}
    </span>
  );
}
