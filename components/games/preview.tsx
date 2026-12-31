"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BackIcon } from "@/components/icons/nav";
import { useSlots } from "@/components/slots/registry";
import {
  previewMove,
  previewStart,
  previewTick,
  type Instructions,
  type PreviewRun,
} from "@/lib/games";
import { CountdownScreen, COUNTDOWN_MS } from "./game-player";
import { HowToPlayButton, InstructionsDialog } from "./instructions";
import { rendererFor } from "./renderers";

/**
 * Game previews (spec 37): anyone plays a solo game with no event, no sign-in
 * and nothing saved. The game's own rules run right here in the browser
 * (lib/games/preview.ts), behind the same screens the party used.
 */

export type PreviewItem = { id: string; title: string; pitch: string };

const Body = ({ children }: { children: React.ReactNode }) => (
  <main className="mx-auto grid w-full max-w-xl gap-5 px-4 py-5">{children}</main>
);

/** `/games`: every previewable game, one Play each (S37-AC1). */
export function PreviewLibrary({ games }: { games: readonly PreviewItem[] }) {
  const { Banner } = useSlots();
  return (
    <>
      <Banner
        title="Try the games"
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
          Quick games to play on your own, right in your browser. Nothing is saved.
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
                <span className="font-bold text-gm-accent-ink">Play</span>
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
  type,
  title,
  content,
  instructions,
}: {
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
        setPhase("done");
      }, hold),
    );
  };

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
            <ScoreCard
              label={`${title}, your score`}
              value={run.points}
              state="scored"
              size="xl"
              fresh
            />
            {renderer?.summary(run.view) && (
              <p className="m-0 text-xl font-bold">{renderer.summary(run.view)}</p>
            )}
            <p className="m-0 text-gm-text-muted">Out of 100. Just for fun: nothing is saved.</p>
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
