import type { ReactNode } from "react";
import type { AdminLiveAct, LiveView } from "@/lib/live";

export type ActiveLiveView = Extract<LiveView, { active: true }>;

/** What a showdown's TV view gets (specs 25 to 27). */
export type LiveTvProps = {
  view: ActiveLiveView;
  /** The game's own view for the TV. */
  game: unknown;
  /** The server's time on this device (S11-AC5). */
  serverNow: () => number;
  revealed: boolean;
};

/** What a showdown's phone controller gets: the captain's view and a way to send a move. */
export type LiveControllerProps = LiveTvProps & {
  /** Sends a move; resolves to the reply's live view, or null if it was refused. */
  send: (move: unknown) => Promise<unknown>;
  busy: boolean;
};

/** What a game's host panel in Controls gets (spec 12): its host view and a way to send a step. */
export type LiveHostProps = {
  view: ActiveLiveView;
  host: unknown;
  act: (a: AdminLiveAct) => void;
  busy: boolean;
};

/**
 * What the captain's phone shows in a demo: a prompt, what's been typed (if
 * the game types an answer), the buttons, and which one gets tapped before
 * the phone says Sent (Khai, 2026-12-19).
 */
export type PhoneDemo = {
  /** One short line at the top of the phone, like "How many?". */
  top: string;
  /** What the answer box says once the button is tapped, like "5"; left out for games that only tap a button. */
  field?: string;
  /** What the answer box says before the tap, like "1" before a 0 makes "10". */
  before?: string;
  /** The buttons; "gift" draws a present. */
  keys: readonly string[];
  /** Which button gets tapped. */
  tap: number;
  /** Buttons per row; all in one row if left out. */
  cols?: number;
  /** How long one loop of the game's demo takes, so the tap lands with it. */
  loopMs?: number;
  /**
   * A phone that answers on a drawing, not buttons: the ribbon tapped where to
   * cut, or the staff turned, as on the real phone, under the ask and over its
   * one line of help; nothing says Sent, as the real one goes in at time's up
   * (Khai, 2026-12-19). `keys` is left empty.
   */
  scene?:
    | { kind: "ribbon"; at: number; line: string }
    | { kind: "staff"; angle: number; max: number; line: string };
};

/** One showdown type's screens. */
export type LiveRenderer = {
  Tv: (props: LiveTvProps) => ReactNode;
  Controller: (props: LiveControllerProps) => ReactNode;
  /** A short looping demo of how it plays, for the TV intro (S24-AC4). */
  Demo?: (props: { still: boolean }) => ReactNode;
  /** The team's phone beside the demo's TV, showing the answer going in on it (Khai, 2026-12-19). */
  phone?: PhoneDemo;
  /** How the answer goes in, said under the demo: on the captain's phone (Khai, 2026-12-18). */
  how?: string;
  /** The same, said to the captain on their own phone at the intro ("Tap Stop here…"). */
  you?: string;
  /** Its own panel in Controls, for games the host steps through (spec 12). */
  Host?: (props: LiveHostProps) => ReactNode;
};
