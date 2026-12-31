"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BackIcon } from "@/components/icons/nav";
import { PointsIcon } from "@/components/icons/points";
import { CountUp, useHydrated, useReducedMotion } from "@/components/motion";
import { useSlots } from "@/components/slots/registry";
import {
  previewMove,
  previewStart,
  previewTick,
  type Instructions,
  type PreviewRun,
} from "@/lib/games";
import { flyPoints } from "./fly";
import { CountdownScreen, COUNTDOWN_MS, FLIP_MS } from "./game-player";
import { HowToPlayButton, InstructionsDialog } from "./instructions";
import { rendererFor } from "./renderers";

/**
 * Game previews (spec 37): anyone plays a solo game with no event, no sign-in
 * and nothing saved. The game's own rules run right here in the browser
 * (lib/games/preview.ts), behind the same screens the party used.
 */

export type PreviewItem = { id: string; title: string; pitch: string };

/** Each preview's best score, kept in this browser only (S37-AC7): nothing goes to the server. */
const BEST_KEY = "gm-preview-best";

export function readBests(): Record<string, number> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(BEST_KEY) ?? "{}");
    if (typeof raw !== "object" || raw === null) return {};
    return Object.fromEntries(
      Object.entries(raw).filter((e): e is [string, number] => typeof e[1] === "number"),
    );
  } catch {
    return {};
  }
}

/** The total of this browser's bests: what the corner shows. */
const totalOf = (bests: Record<string, number>) =>
  Object.values(bests).reduce((sum, n) => sum + n, 0);

/** The total in the corner, where a new best flies (S37-AC8), as at an event (S08-AC15). */
function PreviewTotal({ total }: { total: number }) {
  return (
    <span
      data-total-score
      role="img"
      aria-label={`Your total: ${String(total)} points`}
      className="inline-flex min-w-14 items-center justify-center gap-1 rounded-full bg-black/25 px-3 py-1 font-gm-display text-lg font-bold tabular-nums"
    >
      <span className="text-2xl leading-none">
        <PointsIcon />
      </span>
      <CountUp value={total} />
    </span>
  );
}

/** Keeps a run's points if they beat this game's best; says whether they did. */
export function keepBest(id: string, points: number): boolean {
  const bests = readBests();
  if (points <= (bests[id] ?? 0)) return false;
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify({ ...bests, [id]: points }));
  } catch {
    // A browser that can't store (private mode) just doesn't remember.
  }
  return true;
}

const Body = ({ children }: { children: React.ReactNode }) => (
  <main className="mx-auto grid w-full max-w-xl gap-5 px-4 py-5">{children}</main>
);

/** `/games`: every previewable game, one Play each (S37-AC1). */
export function PreviewLibrary({ games }: { games: readonly PreviewItem[] }) {
  const { Banner } = useSlots();
  // Read once hydrated: the server can't know this browser's scores.
  const hydrated = useHydrated();
  const bests = hydrated ? readBests() : {};
  const total = games.reduce((sum, g) => sum + (bests[g.id] ?? 0), 0);
  const corner = hydrated ? { aside: <PreviewTotal total={total} /> } : {};
  return (
    <>
      <Banner
        title="Try the games"
        {...corner}
        lead={
          <Link
            href="/"
            aria-label="Back to the home page"
            className="-my-2 -ml-2 grid size-11 shrink-0 place-items-center rounded-gm text-inherit"
          >
            <BackIcon />
          </Link>
        }
      />
      <Body>
        <p className="m-0 text-gm-text-muted">
          Quick games to play on your own, right in your browser. Your best scores stay on this
          device.
        </p>
        <p aria-label="Your total" className="m-0 flex items-baseline gap-2">
          <span className="font-gm-display text-4xl font-bold tabular-nums">{total}</span>
          <span className="text-gm-text-muted">
            points of {games.length * 100}, your best in each game added up
          </span>
        </p>
        <ul aria-label="Games" className="m-0 grid list-none gap-3 p-0">
          {games.map((g) => (
            <li key={g.id}>
              <Link
                href={`/games/${g.id}`}
                className="grid min-h-16 grid-cols-[1fr_auto] items-center gap-3 rounded-gm bg-gm-surface px-4 py-3 text-gm-text ring-1 ring-gm-border hover:ring-gm-accent"
              >
                <span className="grid gap-0.5">
                  <span className="text-lg font-bold">{g.title}</span>
                  <span className="text-sm text-gm-text-muted">{g.pitch}</span>
                </span>
                <span className="grid justify-items-end gap-0.5">
                  <span className="font-bold text-gm-accent-ink">Play</span>
                  {bests[g.id] !== undefined && (
                    <span className="text-sm text-gm-text-muted tabular-nums">
                      Best {bests[g.id]}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Body>
    </>
  );
}

type Phase = "instructions" | "countdown" | "playing" | "done";

/** `/games/<id>`: a preview run, from the instructions to the score card (S37-AC2, AC3). */
export function PreviewPlayer({
  id,
  type,
  title,
  content,
  instructions,
}: {
  id: string;
  type: string;
  title: string;
  content: unknown;
  instructions: Instructions;
}) {
  const { Banner, Button, ScoreCard } = useSlots();
  const renderer = rendererFor(type);
  const [phase, setPhase] = useState<Phase>("instructions");
  const [run, setRun] = useState<PreviewRun | null>(null);
  const [receivedAt, setReceivedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [howTo, setHowTo] = useState(false);
  const [countdownEnds, setCountdownEnds] = useState(0);
  // Each run gets its own key, so the game's screens start fresh on Play again.
  const [runs, setRuns] = useState(0);
  const [newBest, setNewBest] = useState(false);
  // The corner total, once hydrated; a new best's gain flies to it from the score card.
  const hydrated = useHydrated();
  const [total, setTotal] = useState<number | null>(null);
  const shown = total ?? (hydrated ? totalOf(readBests()) : null);
  const [gain, setGain] = useState(0);
  const scoreRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  const finishIfOver = (next: PreviewRun) => {
    setRun(next);
    if (!next.over) return;
    // A game with a last animation keeps its screen up for it, as on the party phones.
    const hold = renderer?.holdResultMs ?? 0;
    timers.current.push(
      setTimeout(() => {
        const before = readBests()[id] ?? 0;
        // The corner keeps the old total until the gain lands on it.
        setTotal(totalOf(readBests()));
        const best = keepBest(id, next.points) && next.points > 0;
        setNewBest(best);
        setGain(best ? next.points - before : 0);
        setPhase("done");
      }, hold),
    );
  };

  // A new best flies its gain up to the corner, then the total counts up (as at an event).
  useEffect(() => {
    if (phase !== "done" || gain <= 0 || !scoreRef.current) return;
    const base = shown ?? 0;
    const t = setTimeout(
      () => {
        if (!scoreRef.current) return;
        void flyPoints(
          scoreRef.current,
          `+${String(gain)}`,
          reduced,
          iconRef.current?.firstElementChild,
        ).then(() => {
          setTotal(base + gain);
          setGain(0);
        });
      },
      reduced ? 0 : FLIP_MS,
    );
    return () => {
      clearTimeout(t);
    };
    // Once per finished run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, gain]);

  const start = () => {
    setError(null);
    setRuns((n) => n + 1);
    const countdown = renderer?.countdown === true;
    const seed = Math.floor(Math.random() * 2 ** 31);
    // A game with a 3-2-1 starts its clock when the countdown ends, as the server does.
    const next = previewStart(type, content, seed, Date.now(), countdown ? COUNTDOWN_MS : 0);
    setRun(next);
    setReceivedAt(performance.now());
    setCountdownEnds(Date.now() + COUNTDOWN_MS);
    setPhase(countdown ? "countdown" : "playing");
  };

  const onMove = (move: unknown, options: { notBefore?: number } = {}) => {
    if (!run || phase !== "playing") return;
    const res = previewMove(type, content, run.state, move, Date.now());
    const apply = () => {
      setReceivedAt(null);
      if (res.ok) finishIfOver(res.run);
      else setError(res.message);
    };
    // A game can ask for its reply to wait (trivia's answer beat), as on the server.
    const wait = (options.notBefore ?? 0) - Date.now();
    if (wait > 0) timers.current.push(setTimeout(apply, wait));
    else apply();
  };

  const onTimeUp = () => {
    if (!run) return;
    setReceivedAt(null);
    finishIfOver(previewTick(type, content, run.state, Date.now()));
  };

  return (
    <>
      <Banner
        title={title}
        lead={
          <Link
            href="/games"
            aria-label="Back to games"
            className="-my-2 -ml-2 grid size-11 shrink-0 place-items-center rounded-gm text-inherit"
          >
            <BackIcon />
          </Link>
        }
        {...(shown === null ? {} : { aside: <PreviewTotal total={shown} /> })}
        trail={
          <HowToPlayButton
            onClick={() => {
              setHowTo(true);
            }}
          />
        }
      />
      <Body>
        {phase === "instructions" && (
          <InstructionsDialog
            instructions={instructions}
            onStart={start}
            onClose={() => {
              setPhase("instructions");
            }}
          />
        )}
        {howTo && phase !== "instructions" && (
          <InstructionsDialog
            instructions={instructions}
            onClose={() => {
              setHowTo(false);
            }}
          />
        )}
        {phase === "countdown" && (
          <CountdownScreen
            endsAt={countdownEnds}
            waiting={false}
            onDone={() => {
              setPhase("playing");
            }}
          />
        )}
        {phase === "playing" && renderer && run && (
          <renderer.Play
            key={runs}
            view={run.view}
            busy={false}
            onMove={onMove}
            onTimeUp={onTimeUp}
            {...(receivedAt === null ? {} : { receivedAt })}
          />
        )}
        {error && (
          <p role="alert" className="m-0 font-bold text-gm-danger">
            {error}
          </p>
        )}
        {phase === "done" && run && (
          <section
            aria-label="Your score"
            className="grid justify-items-center gap-4 py-6 text-center"
          >
            <span ref={iconRef} hidden>
              <PointsIcon />
            </span>
            <div ref={scoreRef}>
              <ScoreCard
                label={`${title}, your score`}
                value={run.points}
                state={newBest ? "highlight" : "scored"}
                size="xl"
                fresh
              />
            </div>
            {renderer?.summary(run.view) && (
              <p className="m-0 text-xl font-bold">{renderer.summary(run.view)}</p>
            )}
            <p className="m-0 text-gm-text-muted">
              {newBest ? "New best! " : ""}Out of 100. Your best stays on this device.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button size="lg" onClick={start}>
                Play again
              </Button>
              <Link
                href="/games"
                className="font-bold text-gm-accent-ink underline underline-offset-4"
              >
                Back to games
              </Link>
            </div>
          </section>
        )}
      </Body>
    </>
  );
}
