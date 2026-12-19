"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { LiveView } from "@/lib/live";
import { cx } from "@/lib/ui";
import { REVEAL_WAIT_MS, RevealWait, Swatch } from "./games/shared";
import { DemoFrame } from "./demo-frame";
import { GameMenu, type MenuGame, type TvHost } from "./game-menu";
import { LIVE_RENDERERS } from "./renderers";
import { StandingsUpdate, type StandingsRow } from "./standings-update";
import type { ActiveLiveView, LiveRenderer } from "./types";

/** The event's team totals, from the display's standings (spec 05). */
export type TeamTotal = { id: string; name: string; color: number; points: number };

/** The update for the final step: the showdown's points rolled onto each team's event total. */
export function standingsRows(view: ActiveLiveView, totals: readonly TeamTotal[]): StandingsRow[] {
  const won = new Map(view.teams.map((t) => [t.id, t.score]));
  const rows: StandingsRow[] = totals.map((t) => {
    const gained = won.get(t.id) ?? 0;
    return { id: t.id, name: t.name, color: t.color, before: t.points - gained, after: t.points };
  });
  // Without event totals (the board hidden), the showdown's own scores stand in.
  for (const t of view.teams)
    if (!rows.some((r) => r.id === t.id))
      rows.push({ id: t.id, name: t.name, color: t.color, before: 0, after: t.score });
  return rows;
}

/** How long each team takes to come on, and how long they all stay before the demo. */
export const TEAM_IN_MS = 600;
export const TEAMS_HOLD_MS = 2500;

/** A team as Meet the teams shows it: no scores. */
type IntroTeam = { id: string; name: string; color: number };

/**
 * Meet the teams (QA, 2026-12-18): every team comes on one at a time, no
 * scores, then what's next. Under reduced motion they are simply there.
 */
function TeamsIntro({
  teams,
  skip,
  children,
}: {
  teams: readonly IntroTeam[];
  skip: boolean;
  children: ReactNode;
}) {
  const total = teams.length * TEAM_IN_MS + TEAMS_HOLD_MS;
  const [done, setDone] = useState(skip);
  // Skipped part way (a round started under it): done for good, never back on (S24-AC16).
  if (skip && !done) setDone(true);
  useEffect(() => {
    if (done) return;
    const id = setTimeout(() => {
      setDone(true);
    }, total);
    return () => {
      clearTimeout(id);
    };
  }, [total, done]);
  if (done || skip) return <>{children}</>;
  return (
    <div className="grid justify-items-center gap-[4vh] py-[4vh]">
      <p className="m-0 font-gm-display text-[clamp(1.8rem,5vh,4rem)] font-bold">Meet the teams</p>
      <ul
        aria-label="Teams in this showdown"
        className="m-0 flex list-none flex-wrap justify-center gap-[3vh] p-0"
      >
        {teams.map((t, i) => (
          <li
            key={t.id}
            style={{ animationDelay: `${String(i * TEAM_IN_MS)}ms` }}
            className="grid min-w-[22vh] justify-items-center gap-[1.5vh] rounded-gm bg-gm-surface px-[3vh] py-[3vh] ring-[0.6vh] ring-gm-border motion-safe:animate-[gm-team-in_700ms_var(--gm-ease-out)_both]"
          >
            <Swatch color={t.color} size="8vh" />
            <span className="max-w-[30vh] truncate font-gm-display text-[clamp(1.6rem,4.4vh,3.4rem)] font-bold">
              {t.name}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A live game on the TV (specs 11, 24): the demo, the game itself, results
 * and the standings update, each step as the host moves it on.
 */
export function LiveTv({
  view,
  serverNow,
  totals = [],
  renderers = LIVE_RENDERERS,
  teamsIntro = false,
  revealWait = REVEAL_WAIT_MS,
  totalsReady = true,
}: {
  view: ActiveLiveView;
  serverNow: () => number;
  totals?: readonly TeamTotal[];
  /**
   * Whether `totals` were fetched since the final step came on: the standings
   * update waits for them, so it never starts from totals without this
   * showdown's points and then jumps (S24-AC17).
   */
  totalsReady?: boolean;
  renderers?: Readonly<Record<string, LiveRenderer>>;
  /** Whether the intro opens on the teams before the demo (the dev gallery's "teams" moment). */
  teamsIntro?: boolean;
  /** How long the answers wait face down before they all flip (0 in the dev gallery). */
  revealWait?: number;
}) {
  const renderer = renderers[view.session.type];
  const { step, round, rounds, title } = view.session;
  const revealed = step === "results";
  return (
    <section
      aria-label={`${title} on the TV`}
      className="grid h-full content-start gap-[3vmin] p-[3vmin]"
    >
      <header
        className={cx(
          "flex items-baseline gap-4",
          // On the intro the name sits centered over the demo (Khai, 2026-11-24).
          step === "intro" ? "justify-center" : "justify-between",
        )}
      >
        <h2
          className={cx(
            "m-0 font-gm-display font-bold",
            step === "intro"
              ? "text-[clamp(2.6rem,7vmin,6rem)]"
              : "text-[clamp(2rem,5vmin,4.5rem)]",
          )}
        >
          {title}
        </h2>
        {round > 0 && step !== "final" && (
          <p className="m-0 font-gm-display text-[clamp(1.4rem,3.6vmin,3rem)] font-bold">
            Round {round} of {rounds}
          </p>
        )}
      </header>
      {step === "intro" && (
        <TeamsIntro key={view.session.id} teams={view.teams} skip={!teamsIntro}>
          <DemoFrame renderer={renderer} line={view.demo} timeout={view.timeout} />
        </TeamsIntro>
      )}
      {(step === "play" || step === "results") && renderer && (
        <RevealWait.Provider value={revealWait}>
          <renderer.Tv view={view} game={view.game} serverNow={serverNow} revealed={revealed} />
        </RevealWait.Provider>
      )}
      {step === "final" && (
        <>
          <p className="m-0 font-gm-display text-[clamp(1.6rem,4vh,3rem)] font-bold">
            Team standings for the whole party
          </p>
          {totalsReady && <StandingsUpdate rows={standingsRows(view, totals)} />}
        </>
      )}
    </section>
  );
}

/** Where a TV remembers it has shown Meet the teams for these teams. */
const metKey = (slug: string) => `gm-met-teams:${slug}`;

/** Teams met on this page load: the fallback for a TV whose browser can't store (S24-AC16). */
const metHere = new Map<string, Set<string>>();

/** The teams this TV has met tonight, from storage and from this page load. */
function metTeams(slug: string): Set<string> {
  const met = new Set(metHere.get(slug) ?? []);
  try {
    for (const id of (localStorage.getItem(metKey(slug)) ?? "").split(",")) if (id) met.add(id);
  } catch {
    // Storage blocked: this page load's memory still counts.
  }
  return met;
}

/**
 * Whether this TV should play Meet the teams for these teams: only the first
 * time it comes to the Showdown screen in the night (Khai, 2026-12-19). It's
 * remembered on the TV, team by team, so only a new team brings it back; it
 * counts as met as soon as it starts, so a reload or a hiccup mid-intro
 * doesn't play it again (S24-AC16). Null while it's still being looked up.
 */
function useMeetTeams(slug: string | undefined, teams: readonly IntroTeam[]) {
  const ids = teams.map((t) => t.id).sort();
  const key = ids.join(",");
  const [meet, setMeet] = useState<boolean | null>(null);
  // Decided once, as soon as the teams are known (the standings may still be loading).
  if (meet === null && key !== "" && typeof window !== "undefined") {
    const met = slug ? metTeams(slug) : null;
    setMeet(met !== null && !ids.every((id) => met.has(id)));
  }
  useEffect(() => {
    if (!slug || meet !== true) return;
    const met = metTeams(slug);
    for (const id of ids) met.add(id);
    metHere.set(slug, met);
    try {
      localStorage.setItem(metKey(slug), [...met].join(","));
    } catch {
      // A TV that can't store remembers for this page load only.
    }
    // Only when the intro starts: `ids` is read fresh from `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, meet, key]);
  return meet;
}

/**
 * The TV's Showdown screen (S24-AC9): the showdown while one runs, and the
 * menu of showdowns with the team standings in between (Khai, 2026-11-24).
 * The first time the TV comes to it in the night, the teams come on first
 * (S24-AC12).
 */
export function ShowdownScreen({
  slug,
  view,
  serverNow,
  totals,
  renderers,
  menu = [],
  host = null,
  totalsReady = true,
}: {
  /** The event, so the TV remembers it has met these teams. */
  slug?: string;
  view: LiveView;
  serverNow: () => number;
  totals: readonly TeamTotal[];
  renderers?: Readonly<Record<string, LiveRenderer>>;
  /** The event's showdowns, for the menu between them. */
  menu?: readonly MenuGame[];
  /** The host's controls, when the TV is signed in as the host. */
  host?: TvHost | null;
  /** Whether `totals` are fresh for the final step (S24-AC17). */
  totalsReady?: boolean;
}) {
  const teams: readonly IntroTeam[] = view.active ? view.teams : totals;
  const meet = useMeetTeams(slug, teams);
  // Never in the middle of a showdown: between rounds the teams aren't met again (S24-AC16).
  const midGame = view.active && view.session.step !== "intro";
  if (meet === null && teams.length > 0) return null;
  // Keyed only on whether the teams come on: once the standings arrive for a TV that
  // has met them, the menu or game already showing stays put, not drawn again (S24-AC16).
  return (
    <TeamsIntro
      key={meet === true ? "meet" : "skip"}
      teams={teams}
      skip={meet !== true || midGame}
    >
      {view.active ? (
        <LiveTv
          view={view}
          serverNow={serverNow}
          totals={totals}
          totalsReady={totalsReady}
          {...(renderers ? { renderers } : {})}
        />
      ) : (
        <GameMenu games={menu} totals={totals} host={host} played={view.finished ?? []} />
      )}
    </TeamsIntro>
  );
}
