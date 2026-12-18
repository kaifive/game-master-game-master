"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "@/components/motion";
import { Swatch } from "@/components/live/games/shared";
import { useSlots } from "@/components/slots/registry";
import type { DisplayStandings } from "@/lib/points";
import { cx } from "@/lib/ui";
import { useWinnerConfetti } from "./raffle-screen";

/** How long the top players take to come in before the first team is announced. */
export const PLAYERS_MS = 4000;
/** The wait between one team's announcement and the next. */
export const REVEAL_MS = 3500;

const PLACE = ["1st place", "2nd place", "3rd place"] as const;
const CALL = ["And the winners are…", "In second place…", "In third place…"] as const;

type Team = DisplayStandings["teams"][number];

/**
 * One podium spot: face down until its turn, then it flips up with the team's
 * color, name and points (QA, 2026-12-18: "a more announcement style").
 */
function Plaque({ team, place, shown }: { team: Team; place: 0 | 1 | 2; shown: boolean }) {
  const first = place === 0;
  return (
    <li
      aria-label={
        shown ? `${PLACE[place]}: ${team.name}, ${String(team.points)} points` : PLACE[place]
      }
      data-place={place + 1}
      className={cx(
        "grid content-end",
        place === 0 && "col-start-2 row-start-1",
        place === 1 && "col-start-1 row-start-1",
        place === 2 && "col-start-3 row-start-1",
      )}
    >
      <div
        className={cx(
          "grid content-center justify-items-center gap-[1.4vh] rounded-gm p-[2.4vh] text-center shadow-2xl",
          first ? "min-h-[46vh]" : place === 1 ? "min-h-[38vh]" : "min-h-[32vh]",
          shown
            ? cx(
                "motion-safe:animate-[gm-raffle-land_900ms_cubic-bezier(0.2,0.9,0.3,1)_both]",
                first
                  ? "bg-gm-tile-correct text-gm-tile-correct-ink"
                  : "bg-gm-surface text-gm-text ring-1 ring-gm-border",
              )
            : "bg-gm-surface-raised text-gm-text-muted ring-1 ring-gm-border",
        )}
      >
        <p className="m-0 font-gm-display text-[3.2vh] font-bold tracking-[0.12em] uppercase">
          {PLACE[place]}
        </p>
        {shown ? (
          <>
            <Swatch color={team.color} size="7vh" />
            <p
              className={cx(
                "m-0 font-gm-display leading-tight font-bold text-balance",
                first ? "text-[7vh]" : "text-[5vh]",
              )}
            >
              {team.name}
            </p>
            <p className="m-0 font-gm-display text-[4vh] font-bold tabular-nums">
              {team.points.toLocaleString("en-US")} pts
            </p>
          </>
        ) : (
          <p aria-hidden="true" className="m-0 font-gm-display text-[14vh] leading-none font-bold">
            ?
          </p>
        )}
      </div>
    </li>
  );
}

/**
 * The TV's leaderboard is the end-of-night reveal (Khai, 2026-12-18): the top
 * players come in from the bottom up, then the teams are announced third,
 * second, then first, each card flipping up in turn. It starts over each time
 * the TV switches to it. Under reduced motion it shows everything at once.
 */
export function Reveal({ data }: { data: DisplayStandings }) {
  const { LeaderboardRow } = useSlots();
  const reduced = useReducedMotion();
  const podium = data.teams.slice(0, 3);
  const others = data.teams.slice(3);
  // How many podium teams are shown, from the bottom spot up.
  const [shown, setShown] = useState(0);
  const all = reduced ? podium.length : shown;
  useEffect(() => {
    if (reduced || shown >= podium.length) return;
    const t = setTimeout(
      () => {
        setShown(shown + 1);
      },
      shown === 0 ? PLAYERS_MS : REVEAL_MS,
    );
    return () => {
      clearTimeout(t);
    };
  }, [reduced, shown, podium.length]);
  // Spot i is shown once the spots below it are: 3rd first, 1st last.
  const isShown = (i: number) => all >= podium.length - i;
  useWinnerConfetti(podium.length > 0 && isShown(0) ? "reveal" : null, reduced);
  const players = data.players.slice(0, 10);
  const call = all === 0 ? "Tonight's results" : (CALL[podium.length - all] ?? "Tonight's results");
  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-[4vmin] px-8 py-6">
      <section aria-labelledby="top-players-title" className="grid min-h-0 content-start gap-4">
        <h2 id="top-players-title" className="m-0 font-gm-display text-3xl font-bold">
          Top players
        </h2>
        <ol aria-label="Top players" className="gm-reveal-rows m-0 grid list-none p-0">
          {players.map((p) => (
            <LeaderboardRow key={p.id} rank={p.rank} name={p.nickname} score={p.points} size="tv" />
          ))}
        </ol>
      </section>
      <section aria-labelledby="teams-title" className="grid min-h-0 content-start gap-[3vh]">
        <h2
          id="teams-title"
          aria-live="polite"
          key={call}
          className="m-0 text-center font-gm-display text-[6vh] font-bold motion-safe:animate-[gm-raffle-title_700ms_cubic-bezier(0.2,0.9,0.3,1)_both]"
        >
          {call}
        </h2>
        <ol
          aria-label="Team podium"
          className="m-0 grid list-none grid-cols-3 items-end gap-[2.4vh] p-0"
        >
          {podium.map((t, i) => (
            <Plaque key={t.id} team={t} place={i as 0 | 1 | 2} shown={isShown(i)} />
          ))}
        </ol>
        {others.length > 0 && (
          <ol
            aria-label="Places 4 and below"
            className="m-0 grid list-none grid-cols-2 gap-x-10 p-0"
          >
            {others.map((t) => (
              <LeaderboardRow
                key={t.id}
                rank={t.rank}
                name={t.name}
                score={t.points}
                team={t.color}
                size="tv"
              />
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
