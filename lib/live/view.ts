import { nextLabel, type Machine } from "./machine";
import type { RaffleView } from "@/lib/guests";
import type { Role, Screen, Session } from "./model";

/** What a phone, the TV or Controls sees of the live session (S11-AC3). */
export type LiveTeamView = {
  id: string;
  name: string;
  color: number;
  /** Points won in this showdown so far. */
  score: number;
  /** Points from the round just shown; null while a round is on. */
  roundPoints: number | null;
};

export type LiveView =
  | {
      active: false;
      serverNow: number;
      screen: Screen;
      finished?: string[];
      /** The TV's raffle, while it's on screen (spec 32). */
      raffle?: RaffleView;
    }
  | {
      active: true;
      serverNow: number;
      screen: Screen;
      raffle?: RaffleView;
      /** The showdowns already played tonight, by game id, for the TV's menu. */
      finished?: string[];
      session: {
        id: string;
        gameId: string;
        type: string;
        title: string;
        step: Session["step"];
        round: number;
        rounds: number;
        revision: number;
      };
      demo: string;
      /** What happens if a team runs out of time. */
      timeout?: string;
      teams: LiveTeamView[];
      /** The game's own view for this role (specs 25 to 27). */
      game: unknown;
      /** On a phone: your team, and whether you're its proven captain (S24-AC3). */
      you: { teamId: string; captain: boolean } | null;
    };

export type ActiveView = Extract<LiveView, { active: true }>;

/** Builds one role's view; the game decides what of its state that role may see. */
export function liveView(
  m: Machine | null,
  s: Session | null,
  role: Role,
  now: number,
  screen: Screen = "showdown",
  finished: readonly string[] = [],
): LiveView {
  if (!m || !s) return { active: false, serverNow: now, screen, finished: [...finished] };
  const revealed = s.step === "results" || s.step === "final";
  const teamIds = s.teams.map((t) => t.id);
  const game =
    s.step === "play" || s.step === "results"
      ? m.game.view(s.state, m.content, { role, revealed, now, teams: teamIds })
      : null;
  const you =
    role.kind !== "tv" && s.teams.some((t) => t.id === role.teamId)
      ? { teamId: role.teamId, captain: role.kind === "captain" }
      : null;
  return {
    active: true,
    serverNow: now,
    screen,
    finished: [...finished],
    session: {
      id: s.id,
      gameId: s.gameId,
      type: s.type,
      title: s.title,
      step: s.step,
      round: s.round,
      rounds: s.rounds,
      revision: s.revision,
    },
    demo: m.game.demoFor?.(m.content) ?? m.game.demo,
    ...(m.game.timeout ? { timeout: m.game.timeout } : {}),
    teams: s.teams.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      score: s.scores[t.id] ?? 0,
      roundPoints: s.step === "results" ? (s.roundPoints?.[t.id] ?? 0) : null,
    })),
    game,
    you,
  };
}

/** Controls' view of the session: the TV's, plus what Next will do. */
export type ControlsSessionView = LiveView & {
  next: string | null;
  /** How long Next waits while the round counts down, so a double tap can't close it (QA, 2026-11-25). */
  nextInMs: number | null;
  /** The game's view for the host, with what only Controls sees (spec 12: the answer). */
  host: unknown;
  /** The teams whose captain's phone has checked in as the controller (QA, 2026-12-18). */
  controllers: string[];
};

function countdownLeft(s: Session, now: number): number | null {
  const startsAt = (s.state as { startsAt?: unknown } | null)?.startsAt;
  return s.step === "play" && typeof startsAt === "number" && startsAt > now
    ? startsAt - now
    : null;
}

export const controlsView = (
  m: Machine | null,
  s: Session | null,
  now: number,
  screen: Screen,
  finished: readonly string[] = [],
): ControlsSessionView =>
  m && s
    ? {
        ...liveView(m, s, { kind: "tv" }, now, screen, finished),
        next: nextLabel(m, s),
        nextInMs: countdownLeft(s, now),
        host:
          s.step === "play" && m.game.hostView
            ? m.game.hostView(s.state, m.content, { now, teams: s.teams.map((t) => t.id) })
            : null,
        controllers: s.teams.map((t) => t.id).filter((id) => id in s.captainDevices),
      }
    : {
        active: false,
        serverNow: now,
        screen,
        finished: [...finished],
        next: null,
        nextInMs: null,
        host: null,
        controllers: [],
      };

/** The moments in a round's timeline where its view changes by itself. */
// Memory Path's step closing and next team starting too (S27-AC6), so a crossing never lags a poll behind.
const BOUNDARIES = ["startsAt", "showEndsAt", "closesAt", "stepEndsAt", "nextAt"] as const;

/**
 * When a screen should fetch again without waiting for its next poll: the
 * next start, end of the show or close in the game's view, so the TV and
 * phones move on the moment the scene or question becomes theirs to show
 * (Khai, 2026-11-24: the TV crashed showing the question from a view fetched
 * before the start). Null when nothing is due.
 */
export function wakeAt(view: LiveView): number | null {
  if (!view.active || view.session.step !== "play") return null;
  const g = view.game as Record<string, unknown> | null;
  if (!g || typeof g !== "object") return null;
  let next: number | null = null;
  for (const key of BOUNDARIES) {
    const at = g[key];
    if (typeof at === "number" && at > view.serverNow && (next === null || at < next)) next = at;
  }
  return next;
}
