"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useReducedMotion } from "@/components/motion";
import { NumberEntry } from "@/components/games/number-entry";
import { CheckIcon } from "@/components/icons/game";
import { useSlots } from "@/components/slots/registry";
import { fmtSeconds, type WindowView } from "@/lib/live";
import { cx } from "@/lib/ui";
import type { ActiveLiveView } from "../types";
import { useFrame } from "../use-live";

/**
 * Pieces every spec 25 showdown shares: the server clock ticking on screen,
 * the "get ready" count before a shared start, who has locked in, the reveal
 * held up as judges' score cards, a number pad and a big Stop button.
 */

/** The server's time, re-read every frame while `on` (S11-AC5). */
export function useServerTime(serverNow: () => number, on = true) {
  useFrame(on);
  return serverNow();
}

/** A team's square swatch beside its name: color is never the only signal. */
export const Swatch = ({ color, size = "1em" }: { color: number; size?: string }) => (
  <span
    aria-hidden="true"
    className="inline-block shrink-0 rounded-[3px]"
    style={{ width: size, height: size, background: `var(--gm-team-${String(color)})` }}
  />
);

/** The seconds until a shared start, as the room counts it: 3, 2, 1. */
export function GetReady({ startsAt, now, line }: { startsAt: number; now: number; line: string }) {
  const left = Math.max(1, Math.ceil((startsAt - now) / 1000));
  return (
    <div className="grid justify-items-center gap-[2vh] py-[6vh] text-center">
      <p className="m-0 font-gm-display text-[clamp(1.6rem,4.5vh,3.2rem)] font-bold">{line}</p>
      <p
        key={left}
        aria-live="off"
        className="m-0 font-gm-display text-[clamp(6rem,30vh,20rem)] leading-none font-bold text-gm-accent-ink tabular-nums motion-safe:animate-[gm-pop_var(--gm-motion-base)_var(--gm-ease-out)]"
      >
        {left}
      </p>
    </div>
  );
}

/** Seconds left to answer, as a draining bar and a number. */
export function TimeLeft({
  closesAt,
  now,
  total,
}: {
  closesAt: number;
  now: number;
  total: number;
}) {
  const left = Math.max(0, closesAt - now);
  return (
    <div
      className="grid grid-cols-[1fr_auto] items-center gap-3"
      aria-label={`${String(Math.ceil(left / 1000))} seconds left`}
    >
      <div className="h-[1.2vh] min-h-2 overflow-hidden rounded-full bg-gm-tile-absent">
        <div
          className="h-full origin-left bg-gm-tile-correct"
          style={{ transform: `scaleX(${String(Math.min(1, left / total))})` }}
        />
      </div>
      <span
        aria-hidden="true"
        className="min-w-[2.5ch] text-right font-gm-display text-[clamp(1.1rem,3vh,2.2rem)] font-bold tabular-nums"
      >
        {Math.ceil(left / 1000)}
      </span>
    </div>
  );
}

/** Who has locked in, without what they said (S24-AC7). */
export function LockedIn({ view, locked }: { view: ActiveLiveView; locked: readonly string[] }) {
  return (
    <ul aria-label="Locked in" className="m-0 grid list-none grid-cols-3 gap-[1.4vh] p-0">
      {view.teams.map((t) => {
        const done = locked.includes(t.id);
        return (
          <li
            key={t.id}
            className={cx(
              "flex items-center gap-3 rounded-gm px-4 py-[1.2vh] ring-1",
              done ? "bg-gm-surface-raised ring-gm-tile-correct" : "bg-gm-surface ring-gm-border",
            )}
          >
            <Swatch color={t.color} />
            <span className="min-w-0 flex-1 truncate text-[clamp(1rem,2.6vh,1.9rem)] font-bold">
              {t.name}
            </span>
            <span
              className={cx(
                "flex items-center gap-1 text-[clamp(0.9rem,2.2vh,1.6rem)] font-bold",
                done ? "text-gm-tile-correct" : "text-gm-text-muted",
              )}
            >
              {done ? (
                <>
                  <CheckIcon size={22} /> In
                </>
              ) : (
                "Thinking"
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** How long the round's answers wait face down before they all flip together (QA, 2026-12-18). */
export const REVEAL_WAIT_MS = 1000;
/** How long the teams' answers show before the right answer joins them (Khai, 2026-12-19). */
export const ANSWERS_MS = 1200;
/** How long the right answer shows before the points come up. */
export const TRUTH_MS = 1000;
/** The gap between one team's points coming up and the next's. */
export const POINTS_STAGGER_MS = 250;

/**
 * The wait before a reveal. 0 (the default, for a renderer on its own) shows
 * the answers at once; the TV's showdown screen sets REVEAL_WAIT_MS.
 */
export const RevealWait = createContext(0);

/**
 * The reveal's beats (Khai, 2026-12-19: "show the loading then what teams
 * submitted, then the answer, then +points"): every card face down, then each
 * team's answer, then the right answer, then the points.
 */
export type RevealStage = "wait" | "answers" | "truth" | "points";

/**
 * Which beat the reveal is on: all of it at once under reduced motion or with
 * no wait (a renderer on its own). A beat with nothing to show is skipped.
 */
export function useRevealStage({
  answers,
  truth,
}: {
  answers: boolean;
  truth: boolean;
}): RevealStage {
  const wait = useContext(RevealWait);
  const still = useReducedMotion();
  const instant = still || wait <= 0;
  const [stage, setStage] = useState<RevealStage>(instant ? "points" : "wait");
  useEffect(() => {
    if (instant) return;
    const next: Record<RevealStage, [RevealStage, number] | null> = {
      wait: [answers ? "answers" : "points", wait],
      answers: [truth ? "truth" : "points", ANSWERS_MS],
      truth: ["points", TRUTH_MS],
      points: null,
    };
    const step = next[stage];
    if (!step) return;
    const id = setTimeout(() => {
      setStage(step[0]);
    }, step[1]);
    return () => {
      clearTimeout(id);
    };
  }, [stage, instant, wait, answers, truth]);
  return instant ? "points" : stage;
}

const AT: Record<RevealStage, number> = { wait: 0, answers: 1, truth: 2, points: 3 };

/** A part of a card that keeps its room from the start and shows when its beat comes. */
function Beat({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      aria-hidden={on ? undefined : true}
      className={cx(
        "grid max-w-full min-w-0 justify-items-center",
        on
          ? "motion-safe:animate-[gm-pop_var(--gm-motion-base)_var(--gm-ease-out)_both]"
          : "invisible",
      )}
    >
      {children}
    </span>
  );
}

/**
 * The reveal, in beats on the TV (S24-AC14): every team's card face down
 * under "Every answer is in…", then each card flips to the team's answer,
 * then `truth` (the right answer) comes up above them with each card's
 * `note`, then each team's points are held up on a score card, one team
 * after another, with a "+N" rising off it. Every part keeps its room from
 * the start, so nothing on the screen moves as the beats come. Cards stay in
 * team order. `answer` is what to print for a team (or null for no answer).
 */
export function Reveal({
  view,
  answer,
  note,
  truth,
}: {
  view: ActiveLiveView;
  /** What a team answered; leave out for games with no one answer per team. */
  answer?: (teamId: string) => string | null;
  note?: (teamId: string) => string | null;
  /** The right answer, shown once every team's answer is up. */
  truth?: ReactNode;
}) {
  const { ScoreCard } = useSlots();
  const stage = useRevealStage({ answers: answer !== undefined, truth: truth !== undefined });
  const at = AT[stage];
  const best = Math.max(0, ...view.teams.map((t) => t.roundPoints ?? 0));
  const heading = (show: boolean, children: ReactNode) => (
    <div
      aria-hidden={show ? undefined : true}
      className={cx(
        "grid justify-items-center [grid-area:1/1]",
        show
          ? "motion-safe:animate-[gm-pop_var(--gm-motion-base)_var(--gm-ease-out)_both]"
          : "invisible",
      )}
    >
      {children}
    </div>
  );
  const headingText = "m-0 text-center font-gm-display text-[clamp(1.6rem,4.5vh,3.4rem)] font-bold";
  return (
    <div className="grid gap-[2vh]" data-stage={stage}>
      <div className="grid items-center">
        {heading(stage === "wait", <p className={headingText}>Every answer is in…</p>)}
        {truth !== undefined && (
          <>
            {heading(
              stage === "answers",
              <p className={headingText}>Here&apos;s what everyone said…</p>,
            )}
            {heading(at >= AT.truth, truth)}
          </>
        )}
        {truth === undefined && heading(at > AT.wait, <p className={headingText}>This round</p>)}
      </div>
      <ol
        aria-label={stage === "wait" ? "Answers coming up" : "Answers"}
        className="m-0 grid list-none gap-[1.6vh] p-0"
        style={{
          gridTemplateColumns: `repeat(${String(Math.max(1, view.teams.length))}, minmax(0, 1fr))`,
        }}
      >
        {view.teams.map((t, i) => {
          const said = answer ? answer(t.id) : undefined;
          const extra = note?.(t.id) ?? null;
          const points = t.roundPoints ?? 0;
          const pointsOn = at >= AT.points;
          return (
            <li
              key={t.id}
              // min-w-0 all the way down, so a long name ends in "…" in its own card (layout sweep).
              className="relative grid min-w-0 content-start justify-items-center gap-[1.2vh] rounded-gm bg-gm-surface px-3 py-[2.4vh] text-center ring-1 ring-gm-border"
            >
              <span className="flex max-w-full min-w-0 items-center gap-2 text-[clamp(1rem,2.6vh,1.9rem)] font-bold">
                <Swatch color={t.color} />
                <span className="min-w-0 truncate" title={t.name}>
                  {t.name}
                </span>
              </span>
              <span className="relative grid max-w-full min-w-0 justify-items-center gap-[1.2vh]">
                {said !== undefined && (
                  <span
                    key={at >= AT.answers ? "up" : "down"}
                    aria-hidden={at >= AT.answers ? undefined : true}
                    className={cx(
                      // A fixed height, so every card's score lines up across the row.
                      "grid h-[9vh] max-w-full place-items-center font-gm-display leading-none font-bold text-balance tabular-nums",
                      at >= AT.answers
                        ? "motion-safe:animate-[gm-card-flip_600ms_var(--gm-ease-out)_both]"
                        : "invisible",
                      said === null
                        ? "text-[clamp(1.2rem,3.4vh,2.4rem)] text-gm-text-muted"
                        : // A long answer ("29% along") in a narrow card steps down a size.
                          said.length > 4 && view.teams.length > 3
                          ? "text-[clamp(1.6rem,4.6vh,3.4rem)]"
                          : "text-[clamp(2.4rem,8.5vh,6rem)]",
                    )}
                  >
                    {said ?? "No answer"}
                  </span>
                )}
                {note && (
                  // Every card keeps a line for its note, so the scores line up.
                  <Beat on={extra !== null && at >= (truth !== undefined ? AT.truth : AT.answers)}>
                    <span className="min-h-[1.3em] text-[clamp(0.9rem,2.2vh,1.6rem)] text-gm-text-muted">
                      {extra ?? "\u00a0"}
                    </span>
                  </Beat>
                )}
                <span className="relative grid justify-items-center">
                  {pointsOn ? (
                    <span
                      className="grid justify-items-center motion-safe:animate-[gm-pop_var(--gm-motion-base)_var(--gm-ease-out)_both]"
                      style={{ animationDelay: `${String(i * POINTS_STAGGER_MS)}ms` }}
                    >
                      <ScoreCard
                        label={`${t.name} this round`}
                        value={points}
                        state={points > 0 && points === best ? "highlight" : "scored"}
                        size="lg"
                        fresh
                      />
                      {points > 0 && (
                        <span
                          aria-hidden="true"
                          data-allow-overlap=""
                          className="pointer-events-none absolute -top-[2vh] font-gm-display text-[clamp(1.6rem,4.6vh,3.4rem)] font-bold text-gm-tile-correct opacity-0 motion-safe:animate-[gm-burst_1400ms_var(--gm-ease-out)_both]"
                          style={{ animationDelay: `${String(300 + i * POINTS_STAGGER_MS)}ms` }}
                        >
                          +{points}
                        </span>
                      )}
                    </span>
                  ) : (
                    // The score card's room, kept until the points come up.
                    <span aria-hidden="true" className="invisible">
                      <ScoreCard label="" value={points} state="scored" size="lg" />
                    </span>
                  )}
                </span>
                <Beat on={pointsOn}>
                  <span className="text-[clamp(0.9rem,2.2vh,1.6rem)] font-bold text-gm-text-muted tabular-nums">
                    This showdown: {t.score}
                  </span>
                </Beat>
                {stage === "wait" && (
                  // The card face down over the room the answer will take, wobbling.
                  <span
                    aria-hidden="true"
                    style={{
                      borderColor: `var(--gm-team-${String(t.color)})`,
                      animationDelay: `${String(i * 120)}ms`,
                    }}
                    className="absolute inset-x-0 top-0 mx-auto grid aspect-[3/4] h-[16vh] place-items-center rounded-gm border-[0.8vh] bg-gm-surface-raised font-gm-display text-[clamp(3rem,10vh,7rem)] font-bold text-gm-text shadow-lg motion-safe:animate-[gm-card-wait_700ms_ease-in-out_infinite]"
                  >
                    ?
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The phone's word for where things stand, big and centered. */
export function PhoneNote({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="grid gap-2 py-6 text-center">
      <p className="m-0 font-gm-display text-3xl font-bold text-balance">{title}</p>
      {children && <div className="text-lg text-pretty text-gm-text-muted">{children}</div>}
    </div>
  );
}

/** What a captain's phone shows once the reveal is on the TV. */
export function PhoneResult({ view }: { view: ActiveLiveView }) {
  const mine = view.teams.find((t) => t.id === view.you?.teamId);
  return (
    <PhoneNote title="Look at the TV!">
      {mine && (
        <span className="font-gm-display text-2xl font-bold text-gm-text">
          +{mine.roundPoints ?? 0} this round
        </span>
      )}
    </PhoneNote>
  );
}

/**
 * The number pad for the counting showdowns: a white card shows the number
 * as it's typed. Each change is sent, and the last one before time's up counts;
 * a reloaded phone shows what it sent. `negative` adds a minus key.
 */
export function NumberPad({
  prompt,
  window: w,
  now,
  send,
  busy,
  negative = false,
  max = 99,
}: {
  prompt: ReactNode;
  window: WindowView;
  now: number;
  send: (move: unknown) => Promise<unknown>;
  busy: boolean;
  negative?: boolean;
  max?: number;
}) {
  const draft = useDraftAnswer(send);
  if (now > w.closesAt)
    return (
      <PhoneNote title={w.mine === null ? "Time's up" : `You said ${String(w.mine)}`}>
        Watch the TV for the answer.
      </PhoneNote>
    );
  return (
    <NumberEntry
      initial={w.mine}
      onChange={draft}
      prompt={prompt}
      closesIn={w.closesAt - now}
      timer={<TimeLeft closesAt={w.closesAt} now={now} total={w.closesAt - w.showEndsAt} />}
      busy={busy}
      negative={negative}
      max={max}
      lockButton={false}
      onLock={(value) => void send({ answer: value })}
    />
  );
}

/**
 * One huge Stop button. The phone times the stop from the shared start, on
 * the server's clock, at the moment of the press (spec 25).
 */
export function StopButton({
  startsAt,
  serverNow,
  send,
  label = "Stop",
  showTime = false,
}: {
  startsAt: number;
  serverNow: () => number;
  send: (move: unknown) => Promise<unknown>;
  label?: string;
  /** Show the time stopped on the button at once (Last Second); Blind Stop keeps it hidden. */
  showTime?: boolean;
}) {
  const [stopped, setStopped] = useState<number | null>(null);
  // Timed on this phone the moment it's touched, so network lag never changes the
  // time; the button answers at once with a buzz and the time (Khai, 2026-11-24).
  const press = () => {
    if (stopped !== null) return;
    const elapsedMs = Math.max(0, Math.round(serverNow() - startsAt));
    setStopped(elapsedMs);
    if ("vibrate" in navigator) navigator.vibrate(30);
    void send({ elapsedMs });
  };
  return (
    <button
      type="button"
      disabled={stopped !== null}
      onPointerDown={press}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          press();
        }
      }}
      className={cx(
        PRESS_AREA,
        "bg-gm-buzzer text-7xl text-gm-buzzer-ink disabled:bg-gm-buzzer-locked motion-safe:active:scale-[0.99]",
      )}
    >
      {stopped === null ? label : showTime ? fmtSeconds(stopped) : "Stopped!"}
    </button>
  );
}

/**
 * The shape of every big press on a phone (the buzzer, Stop): the whole
 * screen below the header, not a circle, so it can't be missed (Khai,
 * 2026-11-25).
 */
export const PRESS_AREA =
  "grid h-[max(62dvh,18rem)] w-full touch-none place-items-center rounded-gm font-gm-display font-bold shadow-xl select-none";

/** Whose turn it is, on the TV: the team, big, and the time it has left. */
export function TurnBanner({
  view,
  team,
  endsAt,
  total,
  now,
  doing,
}: {
  view: ActiveLiveView;
  team: string | null;
  endsAt: number;
  total: number;
  now: number;
  /** What the team is doing, after its name: "is up", "is crossing". */
  doing: string;
}) {
  const t = view.teams.find((x) => x.id === team);
  if (!t) return null;
  return (
    <div className="grid gap-[1.2vh]">
      <p className="m-0 flex items-center justify-center gap-[0.4em] font-gm-display text-[clamp(1.8rem,5vh,3.8rem)] font-bold">
        <Swatch color={t.color} />
        <span>
          {t.name} {doing}
        </span>
      </p>
      <TimeLeft closesAt={endsAt} now={now} total={total} />
    </div>
  );
}

/** How long a showdown phone waits after a change before sending it. */
export const DRAFT_MS = 400;

/**
 * Sends a showdown answer shortly after each change, so the server always has
 * the latest: the last one before time's up counts. A request lost on slow
 * wifi is made good by the next change or by the send as time runs out (QA,
 * 2026-11-25: answers sent only at the end were lost on a slow network).
 */
export function useDraftAnswer(send: (move: unknown) => Promise<unknown>) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return useCallback(
    (answer: unknown) => {
      if (timer.current) clearTimeout(timer.current);
      if (answer === null || answer === undefined) return;
      timer.current = setTimeout(() => {
        void send({ answer });
      }, DRAFT_MS);
    },
    [send],
  );
}
