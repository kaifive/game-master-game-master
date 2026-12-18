"use client";

import { CrossIcon } from "@/components/icons/game";
import { Present } from "./flyby";
import { litCount, type PathView, type ShuffleView, type Square, type To21View } from "@/lib/live";
import { cx } from "@/lib/ui";
import type { ActiveLiveView, LiveControllerProps, LiveRenderer, LiveTvProps } from "../types";
import {
  GetReady,
  PhoneNote,
  PhoneResult,
  Reveal,
  Swatch,
  TimeLeft,
  TurnBanner,
  useServerTime,
} from "./shared";

/** Memory Path, Present Shuffle, Snowball to 21 and Land Mass (spec 27): teams take turns. */

const nameOf = (view: ActiveLiveView, id: string | null) =>
  view.teams.find((t) => t.id === id)?.name ?? "";
const colorOf = (view: ActiveLiveView, id: string | null) =>
  view.teams.find((t) => t.id === id)?.color ?? 8;
const team = (color: number) => `var(--gm-team-${String(color)})`;
const bigButton =
  "min-h-20 rounded-gm font-gm-display text-4xl font-bold motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40";

/** Who goes in what order this round, the current team picked out. */
function Order({
  view,
  order,
  current,
  note,
}: {
  view: ActiveLiveView;
  order: string[];
  current: string | null;
  note?: (id: string) => string | null;
}) {
  return (
    <ol
      aria-label="Turn order"
      className="m-0 flex list-none flex-wrap justify-center gap-[1vw] p-0"
    >
      {order.map((id) => (
        <li
          key={id}
          aria-current={id === current ? "step" : undefined}
          className={cx(
            "flex items-center gap-2 rounded-gm px-3 py-[0.8vh] text-[clamp(0.9rem,2.2vh,1.6rem)] font-bold ring-1",
            id === current
              ? "bg-gm-surface-raised ring-gm-tile-correct"
              : "bg-gm-surface ring-gm-border",
          )}
        >
          <Swatch color={colorOf(view, id)} />
          {nameOf(view, id)}
          {note?.(id) && <span className="text-gm-text-muted">· {note(id)}</span>}
        </li>
      ))}
    </ol>
  );
}

// ---- Snowball to 21

function To21Tv({ view, game, serverNow, revealed }: LiveTvProps) {
  const g = game as To21View | null;
  const now = useServerTime(serverNow, !revealed);
  if (!g) return null;
  const owners: string[] = [];
  for (const h of g.history) for (let k = 0; k < h.add; k++) owners.push(h.teamId);
  if (now < g.startsAt && !revealed)
    return (
      <GetReady
        startsAt={g.startsAt}
        now={now}
        line={`${nameOf(view, g.order[0] ?? null)} starts!`}
      />
    );
  return (
    <div className="grid gap-[2.4vh]">
      {revealed || g.winner ? (
        <p className="m-0 text-center font-gm-display text-[clamp(2rem,6vh,4.5rem)] font-bold">
          {g.winner
            ? `${nameOf(view, g.winner)} made ${String(g.target)}!`
            : "Nobody made it this time"}
        </p>
      ) : (
        <TurnBanner
          view={view}
          team={g.turn}
          endsAt={g.turnEndsAt}
          total={g.turnMs}
          now={now}
          doing="is up"
        />
      )}
      {/* The snowball holds the middle; the last turns fill in beside it, so nothing shifts (QA, 2026-12-18). */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-[4vw]">
        <span aria-hidden="true" />
        <div
          aria-label={`The snowball is at ${String(g.count)}`}
          className={cx(
            revealed
              ? "size-[18vh] text-[clamp(3rem,10vh,7rem)]"
              : "size-[34vh] text-[clamp(5rem,20vh,14rem)]",
            "grid place-items-center rounded-full bg-gm-tile-present font-gm-display leading-none font-bold text-gm-tile-present-ink tabular-nums shadow-xl",
          )}
        >
          {g.count}
        </div>
        {!revealed && (
          <ol
            aria-label="Last turns"
            className="m-0 grid list-none content-center gap-[0.8vh] justify-self-start p-0"
          >
            {g.history.slice(-6).map((h, i) => (
              <li
                key={i}
                className="flex items-center gap-2 text-[clamp(1rem,2.8vh,2rem)] font-bold"
              >
                <Swatch color={colorOf(view, h.teamId)} />
                {nameOf(view, h.teamId)}
                <span className="font-gm-display text-gm-accent-ink">+{h.add}</span>
                {h.auto && <span className="text-gm-text-muted">(too slow)</span>}
              </li>
            ))}
          </ol>
        )}
      </div>
      {!revealed && (
        <div
          aria-hidden="true"
          className="grid gap-[0.4vw]"
          style={{ gridTemplateColumns: `repeat(${String(g.target)}, 1fr)` }}
        >
          {Array.from({ length: g.target }, (_, i) => {
            // Each number fills in the color of the team that added it (Khai, 2026-11-24).
            const by = owners[i];
            return (
              <span
                key={i}
                className={cx(
                  "grid h-[4vh] place-items-center rounded-full font-gm-display text-[clamp(0.7rem,1.8vh,1.3rem)] font-bold",
                  by !== undefined
                    ? "text-gm-text-on-accent [text-shadow:0_1px_2px_rgb(0_0_0/0.5)]"
                    : "bg-gm-tile-absent text-gm-tile-absent-ink",
                  i === g.target - 1 && "ring-4 ring-gm-tile-correct",
                )}
                style={by !== undefined ? { background: team(colorOf(view, by)) } : undefined}
              >
                {i + 1}
              </span>
            );
          })}
        </div>
      )}
      {revealed && <Reveal view={view} />}
      {!revealed && <Order view={view} order={g.order} current={g.turn} />}
    </div>
  );
}

function To21Controller({ view, game, serverNow, revealed, send, busy }: LiveControllerProps) {
  const g = game as To21View | null;
  const now = useServerTime(serverNow, !revealed);
  if (!g) return null;
  if (revealed || g.winner) return <PhoneResult view={view} />;
  if (!g.myTurn)
    return (
      <PhoneNote title={`The snowball is at ${String(g.count)}`}>
        {now < g.startsAt ? "Get ready…" : `${nameOf(view, g.turn)} is up.`}
      </PhoneNote>
    );
  return (
    <section aria-label="Your turn" className="grid gap-4">
      <p className="m-0 text-center text-xl font-bold">
        Your turn! The snowball is at <span className="font-gm-display text-5xl">{g.count}</span>
      </p>
      <TimeLeft closesAt={g.turnEndsAt} now={now} total={g.turnMs} />
      <div className="grid grid-cols-3 gap-3">
        {[1, 2, 3].map((n) => (
          <button
            key={n}
            type="button"
            disabled={busy || g.count + n > g.target}
            onClick={() => void send({ add: n })}
            className={cx(bigButton, "bg-gm-tile-present text-gm-tile-present-ink shadow-md")}
          >
            +{n}
          </button>
        ))}
      </div>
      <p className="m-0 text-center text-gm-text-muted">Make exactly {g.target} to win!</p>
    </section>
  );
}

function To21Demo({ still }: { still: boolean }) {
  return (
    <div className="grid h-full w-full place-items-center">
      <div className="flex items-center gap-[1.4em] font-gm-display text-[clamp(1.6rem,7vh,4rem)] font-bold">
        <span className="grid size-[2.4em] place-items-center rounded-full bg-gm-tile-present text-gm-tile-present-ink shadow-md">
          18
        </span>
        <span
          className={cx(
            "text-gm-accent-ink",
            !still && "motion-safe:animate-[gm-demo-answer_5s_linear_infinite]",
          )}
        >
          +3 = 21!
        </span>
      </div>
    </div>
  );
}

export const to21Renderer: LiveRenderer = {
  Tv: To21Tv,
  Controller: To21Controller,
  Demo: To21Demo,
};

// ---- Memory Path

const has = (list: Square[], c: number, r: number) => list.some((q) => q[0] === c && q[1] === r);

/** The path grid: shown, lit, right-so-far and missed squares, bottom row first to cross. */
function PathGrid({
  g,
  onTap,
  size,
  lighting,
  here,
}: {
  g: PathView;
  onTap?: (square: Square) => void;
  size: "tv" | "small" | "phone";
  /** While the path shows: how many of its squares are lit so far. */
  lighting?: number;
  /** The crossing team's color: its square right now is filled with it (Khai, 2026-12-18). */
  here?: number | null;
}) {
  const shownSquares = lighting === undefined ? g.shown : g.shown.slice(0, lighting);
  const last = g.crossing !== null ? g.progress[g.progress.length - 1] : undefined;
  return (
    <div
      role={onTap ? "group" : "img"}
      aria-label={onTap ? "The path grid" : `The path: ${String(g.lit.length)} squares lit`}
      className={cx(
        "mx-auto grid gap-[3px]",
        size === "tv" ? "h-[50vh]" : size === "small" ? "h-[22vh]" : "w-full",
      )}
      style={{
        gridTemplateColumns: `repeat(${String(g.cols)}, 1fr)`,
        aspectRatio: `${String(g.cols)} / ${String(g.rows)}`,
      }}
    >
      {Array.from({ length: g.rows }, (_, r) =>
        Array.from({ length: g.cols }, (_, c) => {
          const shown = has(shownSquares, c, r);
          // The crossing team's right squares; once the round is over, the path is all gold.
          const mine = g.crossing !== null && has(g.progress, c, r);
          const lit = has(g.lit, c, r);
          const miss = g.lastMiss && g.lastMiss.square[0] === c && g.lastMiss.square[1] === r;
          const isHere =
            here !== undefined &&
            here !== null &&
            last !== undefined &&
            last[0] === c &&
            last[1] === r;
          const look = cx(
            "relative grid place-items-center rounded-[4px] font-gm-display font-bold",
            mine
              ? "bg-gm-tile-present text-gm-tile-present-ink"
              : shown || lit
                ? "bg-gm-tile-correct text-gm-tile-correct-ink"
                : "bg-gm-tile-absent",
            miss && "bg-gm-accent text-gm-text-on-accent",
            isHere && "ring-4 ring-gm-tile-present",
          );
          const style = isHere ? { background: team(here) } : undefined;

          return onTap ? (
            <button
              key={`${String(c)}-${String(r)}`}
              type="button"
              aria-label={`Row ${String(g.rows - r)}, column ${String(c + 1)}${lit ? ", lit" : ""}${mine ? ", done" : ""}`}
              onClick={() => {
                onTap([c, r]);
              }}
              className={cx(look, "min-h-11")}
              style={style}
            />
          ) : (
            <span
              key={`${String(c)}-${String(r)}`}
              aria-hidden="true"
              className={look}
              style={style}
            >
              {miss && <CrossIcon size={28} />}
            </span>
          );
        }),
      )}
    </div>
  );
}

/** One line over the board, the same height whatever it says, so the board never jumps. */
const Headline = ({ children }: { children: React.ReactNode }) => (
  <div className="grid min-h-[12vh] content-center">{children}</div>
);

function PathTv({ view, game, serverNow, revealed }: LiveTvProps) {
  const g = game as PathView | null;
  const now = useServerTime(serverNow, !revealed);
  if (!g) return null;
  if (now < g.startsAt && !revealed)
    return <GetReady startsAt={g.startsAt} now={now} line="Watch the path!" />;
  const showing = now < g.showEndsAt && !revealed;
  if (revealed)
    return (
      <div className="grid justify-items-center gap-[3vh]">
        <PathGrid g={g} size="small" />
        <p className="m-0 font-gm-display text-[clamp(2rem,6vh,4.5rem)] font-bold">
          {g.winner ? `${nameOf(view, g.winner)} made it across!` : "Nobody made it across"}
        </p>
        <Reveal
          view={view}
          note={(t) => {
            const res = g.results[t];
            if (!res) return "Didn't get a turn";
            return res.crossed
              ? "Crossed!"
              : `${String(res.reached)} of ${String(g.length)} squares`;
          }}
        />
      </div>
    );
  // What's happening above the board, the board in the middle, the teams under it (Khai, 2026-12-18).
  const lighting = showing ? litCount(g, now) : undefined;
  return (
    <div className="grid justify-items-center gap-[1.6vh]">
      <Headline>
        {showing ? (
          <p className="m-0 text-center font-gm-display text-[clamp(2rem,6vh,4.5rem)] font-bold">
            {lighting !== undefined && lighting < g.length
              ? "Remember the path…"
              : "Take a good look!"}
          </p>
        ) : g.out ? (
          <p
            role="status"
            className="m-0 flex items-center justify-center gap-[0.4em] text-center font-gm-display text-[clamp(2rem,6vh,4.5rem)] font-bold"
          >
            <Swatch color={colorOf(view, g.out.teamId)} />
            {g.out.why === "time"
              ? `Time's up for ${nameOf(view, g.out.teamId)}!`
              : `${nameOf(view, g.out.teamId)} stepped off the path!`}
          </p>
        ) : (
          <div className="grid w-[min(70vw,60rem)] gap-[0.6vh]">
            <TurnBanner
              view={view}
              team={g.crossing}
              endsAt={g.stepEndsAt}
              total={g.stepMs}
              now={now}
              doing={`is crossing · ${String(g.progress.length)} of ${String(g.length)}`}
            />
          </div>
        )}
      </Headline>
      <PathGrid
        g={g}
        size="tv"
        {...(lighting !== undefined ? { lighting } : {})}
        here={g.crossing !== null ? colorOf(view, g.crossing) : null}
      />
      <Order
        view={view}
        order={g.order}
        current={showing || g.out ? null : g.crossing}
        note={(id) => {
          const res = g.results[id];
          return res ? (res.crossed ? "across" : `out at ${String(res.reached)}`) : null;
        }}
      />
    </div>
  );
}

const ARROWS: ["left" | "up" | "right", string, string][] = [
  ["left", "←", "Left"],
  ["up", "↑", "Up"],
  ["right", "→", "Right"],
];

/** The phone is just arrows: the path is on the TV, so nothing to scroll (Khai, 2026-11-24). */
function PathController({ view, game, serverNow, revealed, send, busy }: LiveControllerProps) {
  const g = game as PathView | null;
  const now = useServerTime(serverNow, !revealed);
  if (!g) return null;
  if (revealed) return <PhoneResult view={view} />;
  if (now < g.showEndsAt)
    return <PhoneNote title="Watch the TV!">Remember the path as it lights up.</PhoneNote>;
  const me = view.you?.teamId ?? "";
  const res = g.results[me];
  if (res)
    return (
      <PhoneNote title={res.crossed ? "You made it!" : `Out at ${String(res.reached)}`}>
        Watch the others.
      </PhoneNote>
    );
  if (g.out)
    return (
      <PhoneNote
        title={
          g.out.why === "time"
            ? `Time's up for ${nameOf(view, g.out.teamId)}`
            : `${nameOf(view, g.out.teamId)} stepped off`
        }
      >
        {g.order.indexOf(me) === g.order.indexOf(g.out.teamId) + 1
          ? "You're next: get ready!"
          : "Watch the TV."}
      </PhoneNote>
    );
  if (!g.myTurn)
    return (
      <PhoneNote title={`${nameOf(view, g.crossing)} is crossing`}>
        Watch the TV: their right squares stay lit for you.
      </PhoneNote>
    );
  return (
    <section aria-label="Your crossing" className="grid gap-4">
      <p className="m-0 text-center font-gm-display text-2xl font-bold">
        Your turn! {g.progress.length} of {g.length}
      </p>
      <p className="m-0 text-center text-gm-text-muted">Watch the TV and step along the path.</p>
      <TimeLeft closesAt={g.stepEndsAt} now={now} total={g.stepMs} />
      <div className="grid grid-cols-3 grid-rows-2 gap-3">
        {ARROWS.map(([dir, arrow, label]) => (
          <button
            key={dir}
            type="button"
            aria-label={label}
            disabled={busy}
            onClick={() => void send({ dir })}
            className={cx(
              bigButton,
              "grid min-h-24 place-items-center bg-gm-tile-present pb-[0.15em] text-6xl leading-none text-gm-tile-present-ink shadow-md ring-1 ring-gm-border",
              dir === "up" ? "col-start-2 row-start-1" : "row-start-2",
              dir === "left" && "col-start-1",
              dir === "right" && "col-start-3",
            )}
          >
            {arrow}
          </button>
        ))}
      </div>
    </section>
  );
}

function PathDemo({ still }: { still: boolean }) {
  const lit = [12, 7, 8, 3];
  return (
    <div className="grid h-full w-full place-items-center">
      <div className="grid h-[70%] grid-cols-5 gap-[4px]" style={{ aspectRatio: "5 / 3" }}>
        {/* Every square stays put; the path lights over it in turn, so nothing blinks out (Khai, 2026-11-24). */}
        {Array.from({ length: 15 }, (_, i) => (
          <span key={i} className="relative rounded-[3px] bg-gm-tile-absent">
            {lit.includes(i) && (
              <span
                className={cx(
                  "absolute inset-0 rounded-[3px] bg-gm-tile-correct",
                  !still &&
                    "opacity-0 motion-safe:animate-[gm-demo-flash_5s_linear_infinite] motion-safe:[animation-fill-mode:backwards]",
                )}
                style={{ animationDelay: `${String(lit.indexOf(i) * 0.5)}s` }}
              />
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

export const pathRenderer: LiveRenderer = {
  Tv: PathTv,
  Controller: PathController,
  Demo: PathDemo,
};

// ---- Present Shuffle

const gridCols = (n: number) => Math.ceil(Math.sqrt(n));

/** Where each present is at this moment: slot positions, sliding along each swap in turn. */
function positions(g: ShuffleView, now: number) {
  const n = g.count;
  const pos = Array.from({ length: n }, (_, i) => i);
  const xy = (slot: number) => [slot % gridCols(n), Math.floor(slot / gridCols(n))];
  const at = (present: number) => xy(pos.indexOf(present));
  if (!g.swaps || now < g.showEndsAt) return Array.from({ length: n }, (_, p) => at(p));
  const each = (g.shuffleEndsAt - g.showEndsAt) / g.swaps.length;
  const t = now - g.showEndsAt;
  const done = Math.min(g.swaps.length, Math.floor(t / each));
  for (const [a, b] of g.swaps.slice(0, done)) [pos[a], pos[b]] = [pos[b] ?? 0, pos[a] ?? 0];
  const out = Array.from({ length: n }, (_, p) => at(p));
  const moving = g.swaps[done];
  if (moving) {
    const k = (t - done * each) / each;
    const [a, b] = moving;
    const pa = pos[a] ?? 0;
    const pb = pos[b] ?? 0;
    const [ax, ay] = xy(a);
    const [bx, by] = xy(b);
    const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    out[pa] = [
      (ax ?? 0) + ((bx ?? 0) - (ax ?? 0)) * ease,
      (ay ?? 0) + ((by ?? 0) - (ay ?? 0)) * ease - Math.sin(k * Math.PI) * 0.35,
    ];
    out[pb] = [
      (bx ?? 0) + ((ax ?? 0) - (bx ?? 0)) * ease,
      (by ?? 0) + ((ay ?? 0) - (by ?? 0)) * ease + Math.sin(k * Math.PI) * 0.35,
    ];
  }
  return out;
}

/** The presents on the TV, laid out on a grid of slots. */
function PresentBoard({
  g,
  view,
  now,
  small = false,
  tight = false,
}: {
  g: ShuffleView;
  view: ActiveLiveView;
  now: number;
  small?: boolean;
  /** Results with many teams: a shorter board, so the cards fit under it. */
  tight?: boolean;
}) {
  const n = g.count;
  const cols = gridCols(n);
  const rows = Math.ceil(n / cols);
  const pickBySlot = new Map(
    Object.entries(g.picks).flatMap(([t, p]) =>
      p ? [[p.slot, { t, value: p.value }] as const] : [],
    ),
  );
  const settled = !g.swaps;
  return (
    <div
      aria-label="The presents"
      role="img"
      className={cx("relative mx-auto", tight ? "h-[32vh]" : small ? "h-[44vh]" : "h-[58vh]")}
      style={{ aspectRatio: `${String(cols)} / ${String(rows)}` }}
    >
      {settled
        ? Array.from({ length: n }, (_, slot) => {
            const pick = pickBySlot.get(slot);
            const value =
              pick?.value ?? (g.shown && g.final ? g.shown[g.final[slot] ?? 0] : undefined);
            return (
              <PresentAt
                key={slot}
                x={slot % cols}
                y={Math.floor(slot / cols)}
                cols={cols}
                rows={rows}
                value={value}
                owner={pick ? colorOf(view, pick.t) : null}
              />
            );
          })
        : positions(g, now).map(([x, y], p) => (
            <PresentAt
              key={p}
              x={x ?? 0}
              y={y ?? 0}
              cols={cols}
              rows={rows}
              value={now < g.showEndsAt ? g.shown?.[p] : undefined}
              owner={null}
            />
          ))}
    </div>
  );
}

function PresentAt({
  x,
  y,
  cols,
  rows,
  value,
  owner,
}: {
  x: number;
  y: number;
  cols: number;
  rows: number;
  value: number | undefined;
  owner: number | null;
}) {
  return (
    <span
      className="absolute grid place-items-center p-[3%] will-change-transform"
      style={{
        width: `${String(100 / cols)}%`,
        height: `${String(100 / rows)}%`,
        left: 0,
        top: 0,
        transform: `translate(${String(x * 100)}%, ${String(y * 100)}%)`,
      }}
    >
      {/* Sized by the present, so the label fits a small board too. */}
      <span className="[container-type:size] relative block aspect-square h-full">
        {/* Every present looks the same, so only following it tells them apart (Khai, 2026-11-24). */}
        <Present i={0} className={cx("h-full", value !== undefined && "opacity-40")} />
        {value !== undefined && (
          <span className="absolute inset-[18%] grid place-items-center rounded-gm bg-gm-tile-present font-gm-display text-[min(3.6rem,40cqh)] leading-none font-bold text-gm-tile-present-ink shadow-md">
            {value}
          </span>
        )}
        {owner !== null && (
          <span
            className="absolute top-[4%] right-[4%] size-[22%] rounded-[3px] ring-2 ring-gm-tile-present"
            style={{ background: team(owner) }}
          />
        )}
      </span>
    </span>
  );
}

function ShuffleTv({ view, game, serverNow, revealed }: LiveTvProps) {
  const g = game as ShuffleView | null;
  const now = useServerTime(serverNow, !revealed);
  if (!g) return null;
  if (now < g.startsAt && !revealed)
    return <GetReady startsAt={g.startsAt} now={now} line="Find the biggest present!" />;
  if (revealed)
    return (
      <div className="grid justify-items-center gap-[2.4vh]">
        <PresentBoard g={g} view={view} now={now} small tight />
        <div className="w-full">
          <Reveal view={view} note={(t) => (g.picks[t] === null ? "Too slow" : null)} />
        </div>
      </div>
    );
  // Like the other games: what's happening above, the presents in the middle, the teams under them (Khai, 2026-12-18).
  return (
    <div className="grid justify-items-center gap-[1.6vh]">
      <Headline>
        {now < g.showEndsAt ? (
          <p className="m-0 text-center font-gm-display text-[clamp(2rem,6vh,4.5rem)] font-bold">
            Find the biggest present…
          </p>
        ) : now < g.shuffleEndsAt ? (
          <p className="m-0 text-center font-gm-display text-[clamp(2rem,6vh,4.5rem)] font-bold">
            Follow them!
          </p>
        ) : g.timeUp ? (
          <p
            role="status"
            className="m-0 flex items-center justify-center gap-[0.4em] text-center font-gm-display text-[clamp(2rem,6vh,4.5rem)] font-bold"
          >
            <Swatch color={colorOf(view, g.timeUp)} />
            Time&apos;s up for {nameOf(view, g.timeUp)}!
          </p>
        ) : (
          <div className="grid w-[min(70vw,60rem)]">
            <TurnBanner
              view={view}
              team={g.turn}
              endsAt={g.turnEndsAt}
              total={g.pickMs}
              now={now}
              doing="picks"
            />
          </div>
        )}
      </Headline>
      <PresentBoard g={g} view={view} now={now} small />
      <Order
        view={view}
        order={g.order}
        current={g.turn}
        note={(id) =>
          g.picks[id] ? `+${String(g.picks[id].value)}` : g.picks[id] === null ? "too slow" : null
        }
      />
    </div>
  );
}

function ShuffleController({ view, game, serverNow, revealed, send, busy }: LiveControllerProps) {
  const g = game as ShuffleView | null;
  const now = useServerTime(serverNow, !revealed);
  if (!g) return null;
  if (revealed) return <PhoneResult view={view} />;
  const me = view.you?.teamId ?? "";
  if (now < g.shuffleEndsAt)
    return <PhoneNote title="Watch the TV!">Follow the big presents as they shuffle.</PhoneNote>;
  if (me in g.picks)
    return (
      <PhoneNote title={g.picks[me] ? `You got ${String(g.picks[me].value)}` : "Time's up"}>
        Watch the others pick.
      </PhoneNote>
    );
  if (g.timeUp)
    return (
      <PhoneNote title={`Time's up for ${nameOf(view, g.timeUp)}`}>
        {g.order.indexOf(me) === g.order.indexOf(g.timeUp) + 1
          ? "You're next: get ready!"
          : "Watch the TV."}
      </PhoneNote>
    );
  if (!g.myTurn)
    return <PhoneNote title={`${nameOf(view, g.turn)} is picking`}>Your turn is coming.</PhoneNote>;
  const cols = gridCols(g.count);
  const gone = new Map(
    Object.values(g.picks).flatMap((p) => (p ? [[p.slot, p.value] as const] : [])),
  );
  return (
    <section aria-label="Your pick" className="grid gap-3">
      <p className="m-0 text-center text-xl font-bold">Your pick! Tap the present you followed.</p>
      <TimeLeft closesAt={g.turnEndsAt} now={now} total={g.pickMs} />
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${String(cols)}, 1fr)` }}>
        {Array.from({ length: g.count }, (_, slot) => {
          const value = gone.get(slot);
          return (
            <button
              key={slot}
              type="button"
              disabled={busy || value !== undefined}
              aria-label={
                value !== undefined ? `Taken: ${String(value)}` : `Present ${String(slot + 1)}`
              }
              onClick={() => void send({ slot })}
              className="relative aspect-square"
            >
              <Present i={0} className={cx("h-full w-full", value !== undefined && "opacity-30")} />
              {value !== undefined && (
                <span className="absolute inset-[20%] grid place-items-center rounded-gm bg-gm-tile-present font-gm-display text-2xl font-bold text-gm-tile-present-ink">
                  {value}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ShuffleDemo({ still }: { still: boolean }) {
  return (
    <div className="flex h-full w-full items-center justify-center gap-[6%] text-[clamp(1.6rem,8vh,4rem)]">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cx(
            "relative w-[1.6em]",
            i === 1 &&
              !still &&
              "motion-safe:animate-[gm-demo-fall_5s_var(--gm-ease-out)_infinite]",
          )}
        >
          <Present i={0} />
          {i === 1 && (
            <span className="absolute inset-[22%] grid place-items-center rounded-[4px] bg-gm-tile-present font-gm-display text-[0.5em] font-bold text-gm-tile-present-ink">
              50
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

export const shuffleRenderer: LiveRenderer = {
  Tv: ShuffleTv,
  Controller: ShuffleController,
  Demo: ShuffleDemo,
};
