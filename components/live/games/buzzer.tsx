"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CheckIcon, CrossIcon } from "@/components/icons/game";
import { useSlots } from "@/components/slots/registry";
import type { BuzzerHostView, BuzzerView, PointAt } from "@/lib/live";
import { cx } from "@/lib/ui";
import type {
  ActiveLiveView,
  LiveControllerProps,
  LiveHostProps,
  LiveRenderer,
  LiveTvProps,
} from "../types";
import { PhoneNote, PhoneResult, PRESS_AREA, Swatch, useServerTime } from "./shared";

/**
 * The buzzer round (spec 12): the question on the TV, a red buzzer that turns
 * green when the host opens it, the buzz order for everyone, and the host's
 * panel in Controls with the answer. Red and green always come with words and
 * a mark (a lock, "BUZZ!"), so color is never the only signal.
 */

const seconds = (ms: number) => `+${(ms / 1000).toFixed(2)} s`;
const ordinal = (n: number) =>
  `${String(n)}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

function LockIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2.2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2.2" />
    </svg>
  );
}

type Point = PointAt;
type From = NonNullable<PointAt["from"]>;

/** Where the arrow comes in from: the side with more room, from below if the person is near the top. */
const fromOf = (p: Point): From =>
  p.from ?? (`${p.y < 35 ? "lower" : "upper"}-${p.x >= 50 ? "left" : "right"}` as From);
const TURN: Record<From, string> = {
  "upper-left": "0deg",
  "upper-right": "90deg",
  "lower-left": "-90deg",
  "lower-right": "180deg",
};

/**
 * Who Dis? (Khai, 2026-12-19): a fat hand-drawn arrow whose tip sits on the
 * person. Drawn coming in from the upper left, then turned about its tip to
 * come in from the side with room; it nudges toward the person, and holds
 * still under reduced motion.
 */
function Arrow({ at, size }: { at: Point; size: "tv" | "phone" | "host" }) {
  const from = fromOf(at);
  return (
    <span
      aria-hidden="true"
      data-point-at={from}
      className="pointer-events-none absolute h-0 w-0"
      style={{ left: `${String(at.x)}%`, top: `${String(at.y)}%`, rotate: TURN[from] }}
    >
      <svg
        viewBox="0 0 100 100"
        className={cx(
          "absolute right-0 bottom-0 overflow-visible drop-shadow-[0_0.4vh_0.6vh_rgb(0_0_0/0.45)] motion-safe:animate-[gm-point_900ms_ease-in-out_infinite_alternate]",
          size === "tv" ? "h-[16vh] w-[16vh]" : size === "phone" ? "h-20 w-20" : "h-12 w-12",
        )}
      >
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* A dark outline under the color, so it reads on any photo. */}
          <path
            d="M6 8 C 30 4, 58 22, 64 52 S 80 86, 94 94"
            className="stroke-gm-bg"
            strokeWidth="17"
          />
          <path d="M70 96 L95 95 L92 70" className="stroke-gm-bg" strokeWidth="17" />
          <path
            d="M6 8 C 30 4, 58 22, 64 52 S 80 86, 94 94"
            className="stroke-gm-warning"
            strokeWidth="9"
          />
          <path d="M70 96 L95 95 L92 70" className="stroke-gm-warning" strokeWidth="9" />
        </g>
      </svg>
    </span>
  );
}

/** A photo with the arrow on someone; it sizes the box, so the arrow's percents land on the photo. */
export function PointedPhoto({
  src,
  at,
  size,
  label,
  className,
  fill,
}: {
  src: string;
  at: Point;
  size: "tv" | "phone" | "host";
  label: string;
  className: string;
  /**
   * Grow the photo to fill this box (vh tall, vw wide), even past its own
   * size: old scans are often small. Its shape is read once it loads.
   */
  fill?: { vh: number; vw: number };
}) {
  const [ratio, setRatio] = useState<number | null>(null);
  const measure = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalHeight > 0) setRatio(img.naturalWidth / img.naturalHeight);
  };
  return (
    <span className="relative inline-block">
      {/* eslint-disable-next-line @next/next/no-img-element -- Drive serves the photo (ADR-051). */}
      <img
        src={src}
        alt={label}
        referrerPolicy="no-referrer"
        // A photo already in the cache loads before React is listening: measure it on mount too.
        ref={fill ? measure : undefined}
        onLoad={(e) => {
          measure(e.currentTarget);
        }}
        style={
          fill && ratio
            ? { height: `min(${String(fill.vh)}vh, ${String(fill.vw / ratio)}vw)`, width: "auto" }
            : undefined
        }
        className={cx("block rounded-gm object-contain ring-4 ring-gm-surface-raised", className)}
      />
      <Arrow at={at} size={size} />
    </span>
  );
}

/**
 * The round's later photos, loading out of sight from the first question so
 * each shows at once on Next, even a huge file near the end. Lazy loading is
 * off: a hidden img would otherwise wait to be scrolled to.
 */
function Preload({ srcs }: { srcs: string[] }) {
  return (
    <>
      {srcs.map((src) => (
        // eslint-disable-next-line @next/next/no-img-element -- only here to warm the browser's cache.
        <img
          key={src}
          src={src}
          alt=""
          aria-hidden="true"
          loading="eager"
          referrerPolicy="no-referrer"
          className="hidden"
        />
      ))}
    </>
  );
}

/** The question, as big as the room needs, with its picture. */
function Question({ g, size }: { g: BuzzerView; size: "tv" | "phone" }) {
  const tv = size === "tv";
  return (
    <div className={cx("grid justify-items-center text-center", tv ? "gap-[2vh]" : "gap-2")}>
      <QuestionLine g={g} tv={tv} />
      <p
        className={cx(
          "m-0 font-gm-display font-bold text-balance",
          tv ? "max-w-[85vw] text-[clamp(2rem,7vh,5.5rem)] leading-tight" : "text-2xl",
        )}
      >
        {g.prompt}
      </p>
      {g.picture && (
        // A plain img: event pictures are small and come from /public.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={g.picture}
          alt=""
          className={cx("rounded-gm object-contain", tv ? "max-h-[30vh]" : "max-h-48")}
        />
      )}
      <Preload srcs={g.laterPictures} />
    </div>
  );
}

function QuestionLine({ g, tv }: { g: BuzzerView; tv: boolean }) {
  return (
    <p
      className={cx(
        "m-0 font-bold text-gm-text-muted tabular-nums",
        tv ? "text-[clamp(1rem,2.6vh,1.9rem)]" : "text-base",
      )}
    >
      Question {g.index} of {g.of} · {g.points} points
    </p>
  );
}

/**
 * Who Dis? on the TV (Khai, 2026-12-19): the photo big on the left with its
 * arrow, and on the right the question, then the buzzers, the order or the
 * answer, so a 16:9 screen gives the photo all its height.
 */
function WhoDis({
  g,
  at,
  picture,
  children,
}: {
  g: BuzzerView;
  at: PointAt;
  picture: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-[68vh] grid-cols-[54vw_minmax(0,1fr)] items-center justify-items-center gap-[3vw] px-[2vw]">
      <PointedPhoto
        key={picture}
        src={picture}
        at={at}
        size="tv"
        fill={{ vh: 66, vw: 54 }}
        label="Who dis? A photo with an arrow on someone"
        className="max-h-[66vh] max-w-[54vw] motion-safe:animate-[gm-pop_var(--gm-motion-base)_var(--gm-ease-out)]"
      />
      <div className="grid justify-items-center gap-[3vh] text-center">
        <QuestionLine g={g} tv />
        <p className="m-0 font-gm-display text-[clamp(3rem,13vh,10rem)] leading-none font-bold text-balance text-gm-warning">
          {g.prompt}
        </p>
        {children}
      </div>
      <Preload srcs={g.laterPictures} />
    </div>
  );
}

/** The TV's bar under the question: red and locked, or green and open. */
function StateBar({ open }: { open: boolean }) {
  return (
    <p
      className={cx(
        "m-0 flex items-center justify-center gap-[0.4em] rounded-gm px-[1em] py-[0.4em] font-gm-display text-[clamp(1.8rem,6vh,4.5rem)] font-bold text-gm-bg",
        open
          ? "bg-gm-success motion-safe:animate-[gm-pop_var(--gm-motion-base)_var(--gm-ease-out)]"
          : "bg-gm-danger",
      )}
    >
      {open ? (
        "Buzz now!"
      ) : (
        <>
          <LockIcon size={44} /> Wait…
        </>
      )}
    </p>
  );
}

/** Who buzzed, in order: the team up big, the rest under it; wrong ones crossed out. */
function Order({ view, g }: { view: ActiveLiveView; g: BuzzerView }) {
  const team = (id: string) => view.teams.find((t) => t.id === id);
  const up = g.upNext ? team(g.upNext) : undefined;
  return (
    <div className="grid gap-[2.4vh]">
      {up && (
        <p className="m-0 flex items-center justify-center gap-[0.4em] font-gm-display text-[clamp(2.4rem,9vh,7rem)] leading-none font-bold motion-safe:animate-[gm-pop_var(--gm-motion-base)_var(--gm-ease-out)]">
          <Swatch color={up.color} size="0.8em" />
          {up.name}!
        </p>
      )}
      <ol
        aria-label="Buzz order"
        className="m-0 flex list-none flex-wrap justify-center gap-[1.4vh] p-0"
      >
        {g.buzzes.map((b, i) => {
          const t = team(b.teamId);
          if (!t) return null;
          return (
            <li
              key={b.teamId}
              className={cx(
                "flex items-center gap-3 rounded-gm px-4 py-[1.2vh] text-[clamp(1rem,2.8vh,2rem)] font-bold ring-1",
                b.teamId === g.upNext
                  ? "bg-gm-surface-raised ring-gm-tile-correct"
                  : "bg-gm-surface ring-gm-border",
                b.result === "wrong" && "text-gm-text-muted line-through",
              )}
            >
              <span className="font-gm-display tabular-nums">{ordinal(i + 1)}</span>
              <Swatch color={t.color} />
              <span>{t.name}</span>
              <span className="text-gm-text-muted tabular-nums no-underline">
                {seconds(b.after)}
              </span>
              {b.result === "wrong" && (
                <span className="text-gm-danger" aria-label="wrong">
                  <CrossIcon size={24} />
                </span>
              )}
              {b.result === "right" && (
                <span className="text-gm-tile-correct" aria-label="right">
                  <CheckIcon size={24} />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The answer out: who got it and their points on a card, or just the answer. */
function Answer({ view, g }: { view: ActiveLiveView; g: BuzzerView }) {
  const { ScoreCard } = useSlots();
  const winner = view.teams.find((t) => t.id === g.winner);
  return (
    <div className="grid justify-items-center gap-[2.4vh] text-center">
      <p className="m-0 font-gm-display text-[clamp(1.6rem,4.5vh,3.2rem)] font-bold text-gm-text-muted">
        The answer
      </p>
      <p className="m-0 font-gm-display text-[clamp(3rem,11vh,8rem)] leading-none font-bold text-gm-tile-correct">
        {g.answer}
      </p>
      {winner ? (
        <div className="flex items-center gap-[3vh]">
          <p className="m-0 flex items-center gap-[0.4em] font-gm-display text-[clamp(2rem,6vh,4.5rem)] font-bold">
            <Swatch color={winner.color} size="0.8em" />
            {winner.name}
          </p>
          <ScoreCard
            label={`${winner.name} wins`}
            value={g.points}
            state="highlight"
            size="lg"
            fresh
          />
        </div>
      ) : (
        <p className="m-0 text-[clamp(1.2rem,3vh,2.2rem)] text-gm-text-muted">
          Nobody got it this time.
        </p>
      )}
    </div>
  );
}

/** The question with the buzz order or the answer under it. */
function TvQuestion({ view, g }: { view: ActiveLiveView; g: BuzzerView }) {
  const below =
    g.answer !== null ? (
      <Answer view={view} g={g} />
    ) : g.buzzes.length > 0 ? (
      <Order view={view} g={g} />
    ) : (
      <StateBar open={g.phase === "open"} />
    );
  if (g.picture && g.pointAt)
    return (
      <WhoDis g={g} at={g.pointAt} picture={g.picture}>
        {below}
      </WhoDis>
    );
  return (
    <div className="grid gap-[3vh]">
      <Question g={g} size="tv" />
      {below}
    </div>
  );
}

/** How long the last question takes to fade out under the next. */
export const NEXT_QUESTION_MS = 500;

/**
 * The TV. A new question fades in as the last one fades out on top of it,
 * the old one gone quickly and the new one a beat behind, so the swap is one
 * smooth change: never a hard cut, an empty screen or two questions jumbled
 * together (Khai, 2026-12-19: "next question had a blink").
 */
function Tv({ view, game }: LiveTvProps) {
  const g = game as BuzzerView | null;
  const [shown, setShown] = useState<{ view: ActiveLiveView; g: BuzzerView } | null>(null);
  const [leaving, setLeaving] = useState<{ view: ActiveLiveView; g: BuzzerView } | null>(null);
  // The question that was on screen: kept for the fade when the next one comes.
  if (g && shown?.g !== g) {
    if (shown && shown.g.index !== g.index) setLeaving(shown);
    setShown({ view, g });
  }
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => {
      setLeaving(null);
    }, NEXT_QUESTION_MS);
    return () => {
      clearTimeout(id);
    };
  }, [leaving]);
  if (!g) return null;
  return (
    <div className="grid">
      {leaving && (
        // Keyed by question, so the copy fading out is the element that was on screen,
        // not a fresh one replaying its photo's pop (flash audit, 2026-12-19).
        <div
          key={`q-${String(leaving.g.index)}`}
          aria-hidden="true"
          className="pointer-events-none [grid-area:1/1] motion-safe:animate-[gm-question-out_220ms_ease-in_both] motion-reduce:hidden"
        >
          <TvQuestion view={leaving.view} g={leaving.g} />
        </div>
      )}
      <div
        key={`q-${String(g.index)}`}
        data-question={g.index}
        className={cx(
          "[grid-area:1/1]",
          leaving && "motion-safe:animate-[gm-question-in_350ms_ease-out_150ms_both]",
        )}
      >
        <TvQuestion view={view} g={g} />
      </div>
    </div>
  );
}

/** How long the "Too early!" lockout on this phone has left, on the shared clock. */
function lockedFor(g: BuzzerView, lastEarly: number | null, now: number) {
  const early = Math.max(g.mine?.early ?? 0, lastEarly ?? 0);
  return early > 0 ? Math.max(0, early + g.lockoutMs - now) : 0;
}

/**
 * The buzzer: one huge round button that fires on press. Red with a lock
 * until the host opens it, green and pulsing when open; a red press shakes
 * and locks it out briefly (S12-AC7). Then where the team came in.
 */
function Controller(props: LiveControllerProps) {
  const g = props.game as BuzzerView | null;
  if (!g) return null;
  if (props.revealed) return <PhoneResult view={props.view} />;
  // Each question gets a fresh buzzer.
  return <Buzzer key={g.index} {...props} g={g} />;
}

function Buzzer({ view, g, serverNow, send }: LiveControllerProps & { g: BuzzerView }) {
  const [lastEarly, setLastEarly] = useState<number | null>(null);
  const [pressed, setPressed] = useState<number | null>(null);
  const [shake, setShake] = useState(0);
  const now = useServerTime(serverNow);
  const team = view.teams.find((t) => t.id === view.you?.teamId);
  if (g.mine?.place) {
    const result = g.mine.result;
    return (
      <div className="grid justify-items-center gap-4 py-4 text-center">
        <div
          className={cx(
            PRESS_AREA,
            "h-[max(40dvh,14rem)] border-[14px] bg-gm-tile-present text-8xl text-gm-tile-present-ink",
          )}
          style={{ borderColor: team ? `var(--gm-team-${String(team.color)})` : undefined }}
        >
          {ordinal(g.mine.place)}
        </div>
        <p className="m-0 font-gm-display text-3xl font-bold">
          {result === "right"
            ? "Right! The points are yours."
            : result === "wrong"
              ? "Not this time."
              : g.mine.place === 1
                ? "You're 1st! Answer out loud."
                : `You're ${ordinal(g.mine.place)}!`}
        </p>
      </div>
    );
  }
  if (g.answer !== null) return <PhoneNote title="Look at the TV!">The answer is up.</PhoneNote>;
  const open = g.phase === "open";
  const locked = lockedFor(g, lastEarly, now) > 0;
  const live = open && !locked && pressed === null;
  const press = () => {
    const at = Math.round(serverNow());
    if ("vibrate" in navigator) navigator.vibrate(open ? 40 : [20, 30, 20]);
    if (!open) {
      // A red press: a short lockout, here and on the server (S12-AC7).
      setLastEarly(at);
      setShake((n) => n + 1);
    } else if (locked || pressed !== null) {
      return;
    } else setPressed(at);
    void send({ at });
  };
  return (
    <div className="grid gap-4 py-2">
      <button
        type="button"
        key={shake}
        aria-label={live ? "Buzz" : open ? "Too early, wait a moment" : "Wait for green"}
        onPointerDown={(e) => {
          e.preventDefault();
          press();
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
            e.preventDefault();
            press();
          }
        }}
        className={cx(
          PRESS_AREA,
          "text-gm-bg",
          live
            ? "bg-gm-success text-8xl motion-safe:animate-[gm-pop_var(--gm-motion-base)_var(--gm-ease-out)] motion-safe:active:scale-[0.99]"
            : "bg-gm-danger text-5xl",
          shake > 0 &&
            !open &&
            "motion-safe:animate-[gm-shake_var(--gm-motion-base)_var(--gm-ease-out)]",
        )}
      >
        {live ? (
          "BUZZ!"
        ) : pressed !== null ? (
          "Sent!"
        ) : (
          <span className="grid justify-items-center gap-2">
            <LockIcon size={72} />
            {locked || (lastEarly !== null && !open) ? "Too early!" : "Wait…"}
          </span>
        )}
      </button>
      <p className="m-0 text-center text-lg text-gm-text-muted">
        {live ? "Buzz now! First in answers out loud." : "Wait for green!"}
      </p>
    </div>
  );
}

/** What the host's status line says: what's happening and what to tap next. */
function hostStatus(h: BuzzerHostView, name: (id: string) => string): string {
  if (h.winner) return `+${String(h.points)} to ${name(h.winner)} on Next`;
  if (h.phase === "shown") return "Read it out, then open the buzzers.";
  if (h.phase === "done") return "The answer's out. Next question when you're ready.";
  if (h.upNext) return `${name(h.upNext)} is up. Right or wrong?`;
  if (h.buzzes.length > 0) return "Everyone who buzzed was wrong. Reopen or reveal.";
  return "Buzzers open. Waiting for a buzz…";
}

/**
 * The host's panel in Controls: the question with its answer, the order, and
 * the judging (S12-AC1 to AC5). Its shape never changes as buzzes come in:
 * one status line, the big buttons in one place, a row per team from the
 * start and every other step always there, greyed out until it applies, so a
 * flurry of buzzes can't make it jump under Khai's thumb (S12-AC11).
 */
function Host({ view, host, act, busy }: LiveHostProps) {
  const h = host as BuzzerHostView | null;
  if (!h) return null;
  const team = (id: string) => view.teams.find((t) => t.id === id);
  const name = (id: string) => team(id)?.name ?? "That team";
  const btn =
    "min-h-11 rounded-gm px-4 font-bold ring-1 ring-gm-border disabled:cursor-not-allowed disabled:opacity-40";
  const waiting = Math.max(0, view.teams.length - h.buzzes.length);
  const up = h.upNext;
  return (
    <section aria-label="Buzzer" className="grid gap-3">
      <div className="grid gap-1">
        <p className="m-0 text-sm font-bold text-gm-text-muted">
          Question {h.index} of {h.of} · {h.points} points
        </p>
        <p className="m-0 text-lg font-bold">{h.prompt}</p>
        {h.picture && h.pointAt && (
          // A fixed height, so the photo loading in doesn't push the buttons down.
          <span className="block h-40">
            <PointedPhoto
              src={h.picture}
              at={h.pointAt}
              size="host"
              label="The photo on the TV"
              className="max-h-40 max-w-full"
            />
          </span>
        )}
        <p className="m-0 rounded-gm bg-gm-surface-raised px-3 py-2">
          <span className="text-sm font-bold text-gm-text-muted">Answer: </span>
          <strong>{h.answer}</strong>
        </p>
      </div>
      <p
        role="status"
        className={cx(
          "m-0 min-h-6 truncate font-bold",
          h.winner || up ? "text-gm-success" : "text-gm-text",
        )}
      >
        {hostStatus(h, name)}
      </p>
      {h.phase === "shown" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            act({ action: "host", act: "open" });
          }}
          className={cx(btn, "min-h-14 bg-gm-success text-xl text-gm-bg")}
        >
          Open buzzers
        </button>
      ) : (
        <span className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy || !up}
            onClick={() => {
              if (up) act({ action: "host", act: { act: "right", team: up } });
            }}
            className={cx(btn, "min-h-14 bg-gm-success text-xl text-gm-bg")}
          >
            Right
          </button>
          <button
            type="button"
            disabled={busy || !up}
            onClick={() => {
              if (up) act({ action: "host", act: { act: "wrong", team: up } });
            }}
            className={cx(btn, "min-h-14 bg-gm-danger text-xl text-gm-bg")}
          >
            Wrong
          </button>
        </span>
      )}
      <ol aria-label="Buzz order" className="m-0 grid list-none gap-1.5 p-0">
        {h.buzzes.map((b, i) => {
          const t = team(b.teamId);
          const isUp = b.teamId === up;
          return (
            <li
              key={b.teamId}
              aria-current={isUp ? "true" : undefined}
              className={cx(
                "flex min-h-11 items-center gap-2 rounded-gm border px-3 font-bold",
                isUp ? "border-gm-success bg-gm-surface-raised" : "border-gm-border",
              )}
            >
              <span className="w-8 shrink-0 tabular-nums">{ordinal(i + 1)}</span>
              {t && <Swatch color={t.color} />}
              <span
                className={cx("min-w-0 flex-1 truncate", b.result === "wrong" && "line-through")}
              >
                {t?.name ?? b.teamId}
              </span>
              <span className="text-sm text-gm-text-muted tabular-nums">{seconds(b.after)}</span>
              <span className="w-12 shrink-0 text-right text-sm">
                {b.result === "right" ? "Right" : b.result === "wrong" ? "Wrong" : isUp ? "Up" : ""}
              </span>
            </li>
          );
        })}
        {Array.from({ length: waiting }, (_, i) => (
          <li
            key={`waiting-${String(i)}`}
            className="flex min-h-11 items-center gap-2 rounded-gm border border-dashed border-gm-border px-3 text-gm-text-muted"
          >
            <span className="w-8 shrink-0 tabular-nums">{ordinal(h.buzzes.length + i + 1)}</span>
            <span aria-hidden="true">—</span>
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={busy || !h.canReopen}
          onClick={() => {
            act({ action: "host", act: "reopen" });
          }}
          className={btn}
        >
          Reopen buzzers
        </button>
        <button
          type="button"
          disabled={busy || h.phase === "done"}
          onClick={() => {
            act({ action: "host", act: "reveal" });
          }}
          className={btn}
        >
          Reveal the answer
        </button>
        <button
          type="button"
          disabled={busy || !h.canUndo}
          onClick={() => {
            act({ action: "host", act: "undo" });
          }}
          className={btn}
        >
          Undo
        </button>
      </div>
    </section>
  );
}

/** Red and locked, then green: BUZZ! (S24-AC4). */
function Demo() {
  const look =
    "grid aspect-[3/4] w-[34%] place-items-center rounded-gm font-gm-display text-[clamp(1.2rem,3.6vh,2.6rem)] font-bold text-gm-bg shadow-xl";
  // Sized by the demo screen, so both buttons fit it whatever the TV (layout sweep, 2026-11-25).
  return (
    <div className="flex h-full w-full items-center justify-center gap-[5%] px-[6%]">
      <div className={cx(look, "bg-gm-danger")}>
        <span className="grid justify-items-center gap-2">
          <LockIcon size={36} />
          Wait…
        </span>
      </div>
      <span
        aria-hidden="true"
        className="font-gm-display text-[clamp(2rem,7vh,5rem)] text-gm-text-muted"
      >
        →
      </span>
      <div className={cx(look, "bg-gm-success")}>BUZZ!</div>
    </div>
  );
}

export const buzzerRenderer: LiveRenderer = { Tv, Controller, Demo, Host };
