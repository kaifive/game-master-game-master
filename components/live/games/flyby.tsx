"use client";

import { GiftWrap, type Wrap } from "@/components/games/gift";
import { PRESENT_KINDS } from "@/lib/games";
import type { FlybyView } from "@/lib/live";
import { cx } from "@/lib/ui";
import type { LiveControllerProps, LiveRenderer, LiveTvProps } from "../types";
import {
  GetReady,
  LockedIn,
  NumberPad,
  PhoneNote,
  PhoneResult,
  Reveal,
  TimeLeft,
  useServerTime,
} from "./shared";

/** Fly-by Count (spec 25): presents fly across the TV; teams count them. */

const WRAPS: Wrap[] = [
  { paper: "var(--gm-accent)", ribbon: "var(--gm-tile-correct)", bow: "var(--gm-tile-correct)" },
  { paper: "var(--gm-tile-present)", ribbon: "var(--gm-accent)", bow: "var(--gm-accent)" },
  { paper: "var(--gm-team-4)", ribbon: "var(--gm-tile-present)", bow: "var(--gm-tile-present)" },
];

/**
 * One present, sized by its grid square: red with a gold bow, white with a red
 * ribbon, or green with white stripes. Fly-by Count asks about these kinds by
 * name, and each has a mark besides its color (PRESENT_KINDS).
 */
export function Present({
  i,
  className,
  coin = false,
}: {
  i: number;
  className?: string;
  /** The arcade look: a gold coin with a star (S28-AC12). */
  coin?: boolean;
}) {
  if (coin)
    return (
      <span
        aria-hidden="true"
        className={cx(
          "ring-gm-gold-line relative grid aspect-square place-items-center rounded-full bg-gm-tile-correct text-gm-tile-correct-ink shadow-md ring-[0.12em]",
          className,
        )}
      >
        <svg viewBox="0 0 24 24" className="w-[55%]" fill="currentColor" aria-hidden="true">
          <path d="M12 2l2.9 6.9 7.1.6-5.4 4.7 1.7 7.3L12 17.8 5.7 21.5l1.7-7.3L2 9.5l7.1-.6z" />
        </svg>
      </span>
    );
  const kind = i % WRAPS.length;
  const wrap = WRAPS[kind] ?? WRAPS[0];
  if (!wrap) return null;
  return (
    <span
      aria-hidden="true"
      className={cx(
        "relative block aspect-square overflow-hidden rounded-[0.15em] shadow-md",
        className,
      )}
      style={{
        background:
          kind === 2
            ? `repeating-linear-gradient(135deg, ${wrap.paper} 0 0.18em, var(--gm-tile-present) 0.18em 0.26em)`
            : wrap.paper,
      }}
    >
      <GiftWrap wrap={wrap} />
    </span>
  );
}

/** The question once a kind is known: "How many [present] red presents?". */
function KindAsk({ ask, size }: { ask: number; size: "tv" | "phone" }) {
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-[0.3em]">
      How many
      <Present i={ask} className={size === "tv" ? "w-[1.2em]" : "w-9"} />
      <strong>{PRESENT_KINDS[ask] ?? ""} presents?</strong>
    </span>
  );
}

/** The kind whose name takes the most room, to size the question before it's known. */
const WIDEST_KIND = PRESENT_KINDS.reduce(
  (w, k, i) => (k.length > (PRESENT_KINDS[w]?.length ?? 0) ? i : w),
  0,
);

/**
 * "How many presents?", or "How many [present] red presents?" once it's asked.
 * A round that asks about one kind never says "How many presents?" while the
 * kind is on its way: it says the kind is coming (Khai, 2026-12-18: the
 * question changed under the room). Its box is sized for the longest
 * question from the start, so nothing jumps when the kind comes in (Khai,
 * 2026-12-19).
 */
export function PresentAsk({
  ask,
  size,
  byKind = false,
  coins = false,
}: {
  ask: number | null;
  size: "tv" | "phone";
  byKind?: boolean;
  /** The arcade look (S28-AC12). */
  coins?: boolean;
}) {
  if (!byKind && ask === null) return <>{coins ? "How many coins?" : "How many presents?"}</>;
  return (
    <span className="inline-grid place-items-center">
      <span data-sizer aria-hidden="true" className="invisible [grid-area:1/1]">
        <KindAsk ask={WIDEST_KIND} size={size} />
      </span>
      <span className="[grid-area:1/1]">
        {ask === null ? (
          "Which kind? Here it comes…"
        ) : (
          <span
            key={ask}
            className="inline-block motion-safe:animate-[gm-pop_var(--gm-motion-base)_var(--gm-ease-out)]"
          >
            <KindAsk ask={ask} size={size} />
          </span>
        )}
      </span>
    </span>
  );
}

export type Fly = NonNullable<FlybyView["fly"]>;

/** The presents in their gappy grid; rows shift by half a square so they don't line up. */
function Formation({
  fly,
  numbered = false,
  coins = false,
}: {
  fly: Fly;
  numbered?: boolean;
  coins?: boolean;
}) {
  return (
    <div
      className="grid gap-[0.6em]"
      style={{ gridTemplateRows: `repeat(${String(fly.rows)}, 1fr)` }}
    >
      {Array.from({ length: fly.rows }, (_, row) => (
        <div
          key={row}
          className="grid gap-[0.6em]"
          style={{
            gridTemplateColumns: `repeat(${String(fly.cols)}, 2.4em)`,
            transform: `translateX(${String((fly.offsets[row] ?? 0) * 3)}em)`,
          }}
        >
          {Array.from({ length: fly.cols }, (_, col) => {
            const at = fly.cells.findIndex(([r, c]) => r === row && c === col);
            const kind = fly.cells[at]?.[2] ?? 0;
            return at === -1 ? (
              <span key={col} />
            ) : (
              <span key={col} className="relative">
                <Present i={kind} coin={coins} />
                {numbered && (
                  <span className="absolute inset-0 grid place-items-center font-gm-display text-[0.9em] font-bold text-gm-tile-present-ink">
                    <span className="rounded-[0.2em] bg-gm-tile-present px-[0.15em]">{at + 1}</span>
                  </span>
                )}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/**
 * The presents flying in from the right and out to the left over `fly.ms`,
 * on whichever clock is given: the TV's shared one, or a solo phone's (spec 30).
 */
export function FlyingPresents({
  fly,
  elapsed,
  className,
  coins = false,
}: {
  fly: Fly;
  elapsed: number;
  className?: string;
  /** The arcade look: coins instead of presents (S28-AC12). */
  coins?: boolean;
}) {
  const p = Math.min(1, Math.max(0, elapsed / fly.ms));
  return (
    <div
      role="img"
      aria-label={coins ? "Coins flying past" : "Presents flying past"}
      className={cx("[container-type:size] relative overflow-hidden", className)}
    >
      <div
        className="absolute top-1/2 left-0 w-max will-change-transform"
        style={{
          transform: `translate(calc(100cqw - ${String(p * 100)}cqw - ${String(p * 100)}%), -50%)`,
          // Each row is a present and a gap, about 3em: every row fits the height (Khai, 2026-11-24).
          fontSize: `min(1em, ${String(Math.floor(9000 / (fly.rows * 3.3)) / 100)}cqh)`,
        }}
      >
        <Formation fly={fly} coins={coins} />
      </div>
    </div>
  );
}

function Tv({ view, game, serverNow, revealed }: LiveTvProps) {
  const g = game as FlybyView | null;
  const now = useServerTime(serverNow, !revealed);
  if (!g) return null;
  if (revealed)
    return (
      <Reveal
        view={view}
        truth={
          <p className="m-0 text-center font-gm-display text-[clamp(2rem,6vh,4.5rem)] font-bold">
            There were <span className="text-gm-tile-correct">{g.count}</span>
            {g.ask !== null ? ` ${PRESENT_KINDS[g.ask] ?? ""}` : ""} presents
          </p>
        }
        answer={(t) => (g.answers?.[t] === undefined ? null : String(g.answers[t]))}
        note={(t) => {
          const a = g.answers?.[t];
          if (a === undefined || g.count === null) return null;
          return a === g.count ? "Exactly right!" : Math.abs(a - g.count) === 1 ? "One off" : null;
        }}
      />
    );
  if (now < g.startsAt)
    return (
      <GetReady
        startsAt={g.startsAt}
        now={now}
        line={g.byKind ? "Count every kind of present!" : "Count the presents!"}
      />
    );
  if (now < g.showEndsAt && g.fly) {
    // The instruction stays up while they fly, so the room knows what to watch (Khai, 2026-11-24).
    return (
      <div className="grid gap-[1vh]">
        <p className="m-0 text-center font-gm-display text-[clamp(1.8rem,5vh,3.6rem)] font-bold">
          {g.byKind ? "Count every kind!" : "Count the presents!"}
        </p>
        <FlyingPresents
          fly={g.fly}
          elapsed={now - g.startsAt}
          className="h-[54vh] text-[clamp(2rem,7vh,5rem)]"
        />
      </div>
    );
  }
  return (
    <div className="grid gap-[3vh]">
      <p className="m-0 text-center font-gm-display text-[clamp(2.4rem,8vh,6rem)] font-bold">
        <PresentAsk ask={g.ask} size="tv" byKind={g.byKind} />
      </p>
      <TimeLeft closesAt={g.closesAt} now={now} total={g.closesAt - g.showEndsAt} />
      <LockedIn view={view} locked={g.lockedIn} />
    </div>
  );
}

function Controller({ view, game, serverNow, revealed, send, busy }: LiveControllerProps) {
  const g = game as FlybyView | null;
  const now = useServerTime(serverNow, !revealed);
  if (!g) return null;
  if (revealed) return <PhoneResult view={view} />;
  if (now < g.showEndsAt)
    return (
      <PhoneNote title="Watch the TV and count!">
        {g.byKind
          ? "Count every kind: you'll find out which one at the end."
          : "Type your number when they've flown by."}
      </PhoneNote>
    );
  return (
    <NumberPad
      prompt={<PresentAsk ask={g.ask} size="phone" byKind={g.byKind} />}
      window={g}
      now={now}
      send={send}
      busy={busy}
    />
  );
}

/** Five presents drift across, then the TV asks how many (S24-AC4). */
function Demo({ still }: { still: boolean }) {
  return (
    // The presents fly in and out past the demo screen's edges: clipped on purpose.
    <div
      data-allow-clip
      className="relative grid h-full w-full place-items-center overflow-hidden text-[clamp(1.6rem,6vh,4rem)]"
    >
      <div
        className={cx(
          "flex gap-[0.5em]",
          !still && "motion-safe:animate-[gm-demo-fly_5s_linear_infinite]",
        )}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <Present
            key={i}
            i={i}
            className={cx("w-[1.4em]", i % 2 === 1 && "translate-y-[0.6em]")}
          />
        ))}
      </div>
      {/* Once they've flown past, the TV asks, as the real round does. */}
      <span
        className={cx(
          "absolute inset-0 grid place-items-center font-gm-display text-[0.8em] font-bold",
          still ? "hidden" : "opacity-0 motion-safe:animate-[gm-demo-answer_5s_linear_infinite]",
        )}
      >
        How many presents?
      </span>
    </div>
  );
}

export const flybyRenderer: LiveRenderer = { Tv, Controller, Demo };
