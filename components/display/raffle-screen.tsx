"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/components/motion";
import { fireRaffleConfetti } from "@/components/motion/confetti";
import { useServerTime } from "@/components/live/games/shared";
import { useTheme } from "@/components/theme/context";
import { LAND_MS, type RaffleView } from "@/lib/guests";
import { cx } from "@/lib/ui";

/**
 * The TV's Raffle screen (spec 32): names flip over one by one; after Stop they slow over
 * LAND_MS and land on the winner at `landsAt`, the same moment on every TV.
 * The flipping is decoration: the server drew the winner when Stop was pressed.
 */

/**
 * Names a second while flipping: slow enough that each name flips over on its
 * card, the same motion as after Stop (Khai, 2026-12-18: "i like after click").
 */
const FLIPS_PER_S = 6;
/** Name changes while landing, slowing as it goes. */
const LANDING_FLIPS = 22;

/** Which name shows at `now`: fast while flipping; easing out after Stop; then the winner. */
export function nameAt(r: RaffleView, now: number): string | null {
  const names = r.names;
  if (r.status === "landed") return r.winner;
  if (names.length === 0) return r.winner;
  if (r.status === "flipping")
    return names[Math.floor((now / 1000) * FLIPS_PER_S) % names.length] ?? null;
  if (r.status === "landing" && r.landsAt !== null) {
    const p = Math.min(1, Math.max(0, 1 - (r.landsAt - now) / LAND_MS));
    if (p >= 1) return r.winner;
    // An ease-out: changes come quickly at first and slow towards the end. The
    // winner comes up only as it lands, at landsAt, turning gold in the same
    // flip, so it's never shown as a plain name first and then flipped again
    // (Khai, 2026-12-19: "shows the winner then flips again"). Other names only
    // until then, so the last change is always onto the winner.
    const others = names.filter((n) => n !== r.winner);
    const pool = others.length > 0 ? others : names;
    const step = Math.floor(LANDING_FLIPS * (1 - (1 - p) ** 2));
    return pool[step % pool.length] ?? null;
  }
  return null;
}

type CardLook = "back" | "name" | "winner";

/**
 * The name held up on a score card on its handle (S32-AC15). Keyed by the name,
 * so every change replays the card's motion: a flip over for each name, while
 * flipping and while landing, and a bouncing flip up to gold for the winner.
 */
function RaffleCard({
  look,
  motion,
  children,
}: {
  look: CardLook;
  motion: "flip" | "land" | null;
  children: React.ReactNode;
}) {
  return (
    <div className="grid max-w-full justify-items-center" aria-hidden={look === "back"}>
      <p
        data-raffle-card={look}
        className={cx(
          "m-0 grid min-h-[1.5em] max-w-[min(90vw,72rem)] min-w-[min(60vw,36rem)] place-items-center rounded-[4px] px-[0.6em] py-[0.15em] font-gm-display text-[clamp(3rem,14vh,10rem)] leading-tight font-bold text-balance break-words shadow-2xl ring-1 ring-gm-border",
          look === "back" && "bg-[var(--gm-card-back,var(--gm-surface))] text-gm-text-muted",
          look === "name" &&
            "bg-[var(--gm-card,var(--gm-surface-raised))] text-[var(--gm-card-ink,var(--gm-text))]",
          look === "winner" && "bg-gm-tile-correct text-gm-tile-correct-ink",
          motion === "flip" &&
            "motion-safe:origin-top motion-safe:animate-[gm-raffle-flip_220ms_var(--gm-ease-out)]",
          motion === "land" &&
            "motion-safe:origin-top motion-safe:animate-[gm-raffle-land_900ms_var(--gm-ease-emphasized)]",
        )}
      >
        {children}
      </p>
      <span
        aria-hidden="true"
        className={cx(
          "h-[8vh] w-[1.2vh] min-w-2 rounded-b-[2px]",
          look === "back" ? "bg-[var(--gm-card-back,var(--gm-border))]" : "bg-gm-accent",
        )}
      />
    </div>
  );
}

/** Confetti once per draw, when its card lands, in the event's colors (S32-AC15). */
export function useWinnerConfetti(landedDraw: string | null, reduced: boolean) {
  const tokens = useTheme()?.tokens ?? {};
  const colors = [tokens.accent, tokens["tile-correct"], tokens.text, tokens["team-1"]].filter(
    (c): c is string => Boolean(c),
  );
  const colorsRef = useRef(colors);
  useEffect(() => {
    colorsRef.current = colors;
  });
  const fired = useRef<string | null>(null);
  useEffect(() => {
    if (reduced || landedDraw === null || fired.current === landedDraw) return;
    fired.current = landedDraw;
    void fireRaffleConfetti({ colors: colorsRef.current });
  }, [landedDraw, reduced]);
}

export function RaffleScreen({
  raffle,
  serverNow,
}: {
  raffle: RaffleView;
  serverNow: () => number;
}) {
  const reduced = useReducedMotion();
  const moving = !reduced && (raffle.status === "flipping" || raffle.status === "landing");
  const now = useServerTime(serverNow, moving);
  // Landing ends by the clock here, so every TV lands at landsAt (S32-AC9).
  const status =
    raffle.status === "landing" && raffle.landsAt !== null && now >= raffle.landsAt
      ? "landed"
      : raffle.status;
  const view = { ...raffle, status };
  const name = reduced ? (status === "landed" ? raffle.winner : null) : nameAt(view, now);
  useWinnerConfetti(status === "landed" ? (raffle.drawId ?? "draw") : null, reduced);
  const title =
    status === "landed" ? "Winner!" : status === "landing" ? "And the winner is…" : "Raffle";
  return (
    <section
      aria-label="Raffle"
      className="grid h-full content-center justify-items-center gap-[4vh] px-[4vw] text-center"
    >
      <p
        key={title}
        className={cx(
          "m-0 font-gm-display font-bold text-gm-tile-correct",
          status === "landed"
            ? "text-[clamp(3rem,10vh,7rem)] leading-none motion-safe:animate-[gm-raffle-title_600ms_var(--gm-ease-emphasized)_250ms_both]"
            : "text-[clamp(2rem,6vh,4.5rem)]",
        )}
      >
        {title}
      </p>
      {status === "idle" ? (
        <>
          <RaffleCard look="back" motion={null}>
            ???
          </RaffleCard>
          <p className="m-0 font-gm-display text-[clamp(2rem,7vh,5rem)] leading-none font-bold">
            Get ready…
          </p>
          <p className="m-0 text-[clamp(1.4rem,4vh,3rem)] text-gm-text-muted">
            {raffle.people} {raffle.people === 1 ? "person" : "people"} · {raffle.tickets}{" "}
            {raffle.tickets === 1 ? "entry" : "entries"}
          </p>
        </>
      ) : (
        <div aria-live={status === "landed" ? "assertive" : "off"} data-raffle-name={status}>
          <RaffleCard
            key={`${status === "landed" ? "won" : "name"}:${name ?? ""}`}
            look={status === "landed" ? "winner" : "name"}
            motion={reduced ? null : status === "landed" ? "land" : "flip"}
          >
            {name ?? "Drawing…"}
          </RaffleCard>
        </div>
      )}
    </section>
  );
}
