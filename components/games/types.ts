import type { PlayResponse } from "@/lib/games";

/** What every game renderer gets from the game page (spec 08). */
export type GameRendererProps = {
  view: unknown;
  /** `notBefore` (epoch ms): hold the reply until then, so a request can go out early (S10-AC14). */
  onMove: (move: unknown, options?: { notBefore?: number }) => void;
  /** The local timer ran out: the page asks the server for the timed-out view (games other than trivia). */
  onTimeUp: () => void;
  busy: boolean;
  /** The game's id, for games that send more than moves (photos, spec 20). */
  gameId?: string;
  /** Shows a play the server returned outside a move, such as after a photo upload. */
  onPlay?: (play: PlayResponse) => void;
  /** When `view` arrived (performance.now()): a timed game counts from then, not from when it shows (S28-AC11). */
  receivedAt?: number;
};

export type GameRenderer = {
  Play: (props: GameRendererProps) => React.ReactNode;
  /** A line for the result screen, such as "4 of 5 right". */
  summary: (view: unknown) => string | null;
  /** A clock runs on the server mid-run, so leaving costs time: ask first (S08-AC14). */
  warnOnLeave?: boolean;
  /** Keep the game on screen this long after the move that finishes it, so its last animation plays (spec 19). */
  holdResultMs?: number;
  /**
   * A game scored on time: it starts after a 3-2-1, with its clock starting
   * then, and a run left midway starts over on return in a replayable event
   * (S08-AC18, Khai 2026-11-14).
   */
  countdown?: boolean;
};
