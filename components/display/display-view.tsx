"use client";

import { useCallback, useEffect, useState } from "react";
import { MomentsProvider, MomentsStage, ToastChainView, useCelebrate } from "@/components/motion";
import { usePoll } from "@/components/leaderboard/use-poll";
import { Finale } from "./finale";
import { RaffleScreen } from "./raffle-screen";
import { SlideshowMain } from "./slideshow";
import { SIDE_TOP } from "@/lib/slideshow";
import type { RaffleView } from "@/lib/guests";
import { TvHostBar, type MenuGame, type TvHost } from "@/components/live/game-menu";
import { ShowdownScreen } from "@/components/live/live-tv";
import type { LiveRenderer } from "@/components/live/types";
import { useLive } from "@/components/live/use-live";

/** How often the TV checks which screen to show between showdowns, so a switch lands quickly. */
export const SCREEN_POLL_MS = 1500;
import { adminLiveApi, liveApi, type AdminLiveView, type LiveView } from "@/lib/live";
import type { ApiResult } from "@/lib/players";
import { useSlots } from "@/components/slots/registry";
import { leadChange, newAwards, standingsApi, type DisplayStandings } from "@/lib/points";
import { cx } from "@/lib/ui";
import { QrCode } from "./qr";

export const DISPLAY_POLL_MS = 3000;

type Props = {
  slug: string;
  name: string;
  joinUrl: string;
  shortUrl: string;
  joinCode: string;
  /** Live game screens; tests pass stand-ins. */
  renderers?: Readonly<Record<string, LiveRenderer>>;
  /** The event's showdowns, for the TV's menu between them (Khai, 2026-11-24). */
  showdowns?: readonly MenuGame[];
};

/** Spots what changed since the last update: new awards become toasts, a new leader a callout. */
function useAnnouncements() {
  const celebrate = useCelebrate();
  return useCallback(
    (next: DisplayStandings, prior: DisplayStandings | null) => {
      // Nothing to announce while hidden, and nothing old to replay when it comes back.
      if (next.hidden) return;
      const previous = prior?.hidden ? null : prior;
      for (const a of newAwards(previous?.recent ?? null, next.recent))
        celebrate({
          id: a.id,
          kind: "points",
          text: a.from
            ? `${a.from} gave ${String(a.points)} to ${a.nickname}`
            : `${a.nickname} +${String(a.points)} · ${a.reason}`,
          value: a.points,
        });
      const leader = leadChange(
        previous ? (previous.players[0]?.id ?? null) : undefined,
        next.players,
      );
      if (leader)
        celebrate({
          id: `lead-${leader.id}-${String(Date.now())}`,
          kind: "lead-change",
          text: `${leader.nickname} takes the lead!`,
        });
      const team = leadChange(previous ? (previous.teams[0]?.id ?? null) : undefined, next.teams);
      if (team)
        celebrate({
          id: `lead-${team.id}-${String(Date.now())}`,
          kind: "lead-change",
          text: `${team.name} take the lead!`,
        });
    },
    [celebrate],
  );
}

type BoardRow = { id: string; rank: number; name: string; score: number; team?: number };

/**
 * A results board (S05-AC4): the top three on a podium, the rest in
 * `columns` below, every score card flipping when its score lands. Sized so
 * the whole top ten fits any screen without scrolling (Khai, 2026-11-10).
 */
function Results({
  label,
  rows,
  podium = true,
  columns = 2,
}: {
  label: string;
  rows: BoardRow[];
  /** The top three stand on a podium; off for the narrow top-players column. */
  podium?: boolean;
  columns?: 1 | 2;
}) {
  const { LeaderboardRow } = useSlots();
  // Only a score stands on the podium: at 0-0 nobody looks like they're winning (QA, 2026-11-25).
  const top = podium ? rows.slice(0, 3).filter((r) => r.score > 0) : [];
  const rest = rows.slice(top.length);
  const row = (r: BoardRow, spot?: 1 | 2 | 3) => (
    <LeaderboardRow
      key={r.id}
      rank={r.rank}
      name={r.name}
      score={r.score}
      size="tv"
      {...(r.team !== undefined ? { team: r.team } : {})}
      {...(spot ? { podium: spot } : {})}
    />
  );
  const list = (name: string, live: boolean) => (
    <ol
      aria-label={name}
      {...(live ? { "aria-live": "polite" as const } : {})}
      // Two columns read down, then across: 4 to 7 on the left, 8 to 10 on the right.
      className={cx("m-0 grid list-none gap-x-10 p-0", columns === 2 && "grid-flow-col")}
      style={
        columns === 2
          ? { gridTemplateRows: `repeat(${String(Math.ceil(rest.length / 2))}, auto)` }
          : undefined
      }
    >
      {rest.map((r) => row(r))}
    </ol>
  );
  return (
    <section aria-labelledby={`${label}-title`} className="grid min-h-0 content-start gap-4">
      <h2 id={`${label}-title`} className="m-0 font-gm-display text-3xl font-bold">
        {label}
      </h2>
      {top.length === 0 ? (
        list(label, true)
      ) : (
        <ol
          aria-label={label}
          aria-live="polite"
          className="m-0 grid list-none grid-cols-3 items-end gap-x-6 gap-y-5 p-0"
        >
          {top.map((r, i) => row(r, (i + 1) as 1 | 2 | 3))}
          {rest.length > 0 && (
            <li className="col-span-3 row-start-2">
              {list(`Places ${String(top.length + 1)} and below`, false)}
            </li>
          )}
        </ol>
      )}
    </section>
  );
}

/**
 * The latest points, kept on screen beside the QR code so the room always
 * sees what just landed; new ones also arrive as toasts (spec 05).
 */
function Latest({ recent }: { recent: DisplayStandings["recent"] }) {
  const { Toast } = useSlots();
  return (
    <section aria-labelledby="latest-title" className="grid content-start gap-3">
      <h2 id="latest-title" className="m-0 font-gm-display text-2xl font-bold">
        Latest points
      </h2>
      {recent.length === 0 ? (
        <p className="m-0 text-lg text-gm-text-muted">Points show here as they land.</p>
      ) : (
        <ul aria-label="Latest points" className="m-0 grid list-none gap-2 p-0 text-lg">
          {recent.slice(0, LATEST).map((a) => (
            <li key={a.id}>
              <Toast
                text={a.from ? `${a.from} gave to ${a.nickname}` : `${a.nickname} · ${a.reason}`}
                value={a.points}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const LATEST = 3;

/** Beside the champions at the end of the night: every team's final place, then the top players. */
function FinalStandings({ data }: { data: DisplayStandings }) {
  const teams = data.teams.map((t) => ({
    id: t.id,
    rank: t.rank,
    name: t.name,
    score: t.points,
    team: t.color,
  }));
  const players = data.players.map((p) => ({
    id: p.id,
    rank: p.rank,
    name: p.nickname,
    score: p.points,
  }));
  return (
    <div className="grid min-h-0 content-start gap-5 overflow-hidden">
      {teams.length > 0 && (
        <Results label="Final standings" rows={teams} podium={false} columns={1} />
      )}
      {players.length > 0 && (
        <Results label="Top players" rows={players.slice(0, 5)} podium={false} columns={1} />
      )}
    </div>
  );
}

function Board({ data }: { data: DisplayStandings }) {
  if (data.hidden)
    return (
      <div className="grid h-full content-center justify-items-center gap-4 text-center">
        <p className="m-0 font-gm-display text-6xl font-bold">Scores are secret for now</p>
        <p className="m-0 text-3xl text-gm-text-muted">Keep playing. The judges will reveal all!</p>
      </div>
    );
  // The event has ended: the winners, dressed up (spec 31).
  if (data.finale && data.finale.teams.length > 0) return <Finale finale={data.finale} />;
  const players = data.players.map((p) => ({
    id: p.id,
    rank: p.rank,
    name: p.nickname,
    score: p.points,
  }));
  // The team phase: the teams' board, with the top players beside it (S03-AC8).
  if (data.teams.length > 0)
    return (
      <div className="grid h-full grid-cols-[2fr_1fr] content-start gap-10">
        <Results
          label="Team standings"
          rows={data.teams.map((t) => ({
            id: t.id,
            rank: t.rank,
            name: t.name,
            score: t.points,
            team: t.color,
          }))}
        />
        {players.length > 0 && (
          <Results label="Top players" rows={players} podium={false} columns={1} />
        )}
      </div>
    );
  if (data.players.length === 0)
    return (
      <div className="grid h-full content-center justify-items-center gap-3 text-center">
        <p className="m-0 font-gm-display text-5xl font-bold">No scores yet</p>
        <p className="m-0 text-3xl text-gm-text-muted">Scan the code to join and play!</p>
      </div>
    );
  return <Results label="Leaderboard" rows={players} />;
}

/**
 * Whether this TV's browser is signed in as the host: then it follows the
 * Controls view and shows the host's buttons too (Khai, 2026-11-24). Asked
 * once; a TV that isn't signed in just shows the screens.
 */
function useTvHost(slug: string) {
  const [host, setHost] = useState(false);
  useEffect(() => {
    let alive = true;
    void adminLiveApi.view(slug).then((res) => {
      if (alive) setHost(res.ok);
    });
    return () => {
      alive = false;
    };
  }, [slug]);
  return host;
}

function Screen({ slug, name, joinUrl, shortUrl, joinCode, renderers, showdowns = [] }: Props) {
  const { Banner } = useSlots();
  const announce = useAnnouncements();
  const load = useCallback(async () => {
    const res = await standingsApi.display(slug);
    return res.ok ? res.data : null;
  }, [slug]);
  const data = usePoll(load, DISPLAY_POLL_MS, announce);
  const signedIn = useTvHost(slug);
  // The host switches the TV between the leaderboard and the showdown (S24-AC9).
  const loadLive = useCallback(
    (): Promise<ApiResult<LiveView | AdminLiveView>> =>
      signedIn ? adminLiveApi.view(slug) : liveApi.view(slug, "", null, true),
    [slug, signedIn],
  );
  const live = useLive<LiveView | AdminLiveView>(loadLive, {
    idleMs: SCREEN_POLL_MS,
    busy: rafflePolling,
  });
  const [busy, setBusy] = useState(false);
  const admin = signedIn && live.view && "games" in live.view ? live.view : null;
  const host: TvHost | null = admin
    ? {
        busy,
        next: admin.next,
        nextInMs: admin.active ? admin.nextInMs : null,
        at: admin.active ? { step: admin.session.step, round: admin.session.round } : null,
        blocked: Object.fromEntries(admin.games.map((g) => [g.id, g.blocked])),
        raffle: admin.raffle,
        raffleLandsIn:
          admin.raffle.status === "landing" && admin.raffle.landsAt !== null
            ? admin.raffle.landsAt - admin.serverNow
            : null,
        act: (a) => {
          setBusy(true);
          void adminLiveApi.act(slug, a).then((res) => {
            setBusy(false);
            if (res.ok) live.show(res.data);
          });
        },
      }
    : null;
  const ended = Boolean(data?.finale && data.finale.teams.length > 0);
  const hostBar = host && live.view && (
    <TvHostBar host={host} running={live.view.active} screen={live.view.screen} />
  );
  if (live.view?.screen === "raffle")
    return (
      <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden">
        <Banner title={name} size="lg" />
        <RaffleMain
          raffle={live.view.raffle ?? IDLE_RAFFLE}
          serverNow={live.serverNow}
          host={host}
        />
        {hostBar}
      </div>
    );
  // Dinner and the quiet parts of the night: photos, with a small board to the side (spec 35).
  if (live.view?.screen === "slideshow")
    return (
      <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden">
        <Banner title={name} size="lg" />
        <div className="grid min-h-0 grid-cols-[1fr_minmax(0,20rem)] gap-8 px-8 py-6">
          <main aria-label="Slideshow" className="min-h-0 overflow-hidden">
            <SlideshowMain slug={slug} hint={signedIn} />
          </main>
          <aside className="grid min-h-0 content-start gap-5 overflow-hidden">
            {data && !data.hidden && !ended && data.players.length > 0 && (
              <Results
                label="Top players"
                rows={data.players.slice(0, SIDE_TOP).map((p) => ({
                  id: p.id,
                  rank: p.rank,
                  name: p.nickname,
                  score: p.points,
                }))}
                podium={false}
                columns={1}
              />
            )}
            {!ended && <JoinCard joinUrl={joinUrl} shortUrl={shortUrl} joinCode={joinCode} small />}
          </aside>
        </div>
        {hostBar}
      </div>
    );
  if (live.view?.screen === "showdown")
    return (
      <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden">
        <Banner title={name} size="lg" />
        <main className="min-h-0 overflow-hidden">
          <ShowdownScreen
            view={live.view}
            serverNow={live.serverNow}
            totals={data && !data.hidden ? data.teams : []}
            menu={showdowns}
            host={host}
            {...(renderers ? { renderers } : {})}
          />
        </main>
        {hostBar}
      </div>
    );
  return (
    <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden">
      <Banner title={name} size="lg" />
      <div className="grid min-h-0 grid-cols-[1fr_minmax(0,22rem)] gap-10 px-8 py-6">
        <main aria-label="Leaderboard" className="min-h-0 overflow-hidden text-2xl">
          {data && <Board data={data} />}
        </main>
        <aside className="grid min-h-0 grid-rows-[auto_auto_1fr] content-start gap-5 overflow-hidden">
          {/* The night is over: everyone's final place, not a dead QR code (QA, 2026-11-25). */}
          {ended && data ? (
            <FinalStandings data={data} />
          ) : (
            <JoinCard joinUrl={joinUrl} shortUrl={shortUrl} joinCode={joinCode} />
          )}
          <ToastChainView />
          {data && !data.hidden && !ended && <Latest recent={data.recent} />}
        </aside>
      </div>
      {hostBar}
    </div>
  );
}

/** How to join: the QR code, the short address and the code. */
function JoinCard({
  joinUrl,
  shortUrl,
  joinCode,
  small = false,
}: {
  joinUrl: string;
  shortUrl: string;
  joinCode: string;
  /** Beside the slideshow: smaller, so the photos lead (spec 35). */
  small?: boolean;
}) {
  return (
    <section
      aria-label="Join the party"
      className="grid gap-2 rounded-gm bg-gm-surface p-4 text-center shadow-xl ring-1 ring-gm-border"
    >
      <p className={cx("m-0 font-gm-display font-bold", small ? "text-xl" : "text-2xl")}>
        Scan to join
      </p>
      <BigQr value={joinUrl} shortUrl={shortUrl} joinCode={joinCode} small={small} />
      {!small && <p className="m-0 text-base break-all text-gm-text-muted">{shortUrl}</p>}
      <p className="m-0 text-base">
        Code{" "}
        <span className="font-gm-display text-3xl font-bold tracking-[0.2em] text-gm-accent-ink">
          {joinCode}
        </span>
      </p>
    </section>
  );
}

/**
 * The join QR code, which opens big in the middle of the TV when clicked, for
 * phones at the back of the room (Khai, 2026-11-25). Any click or Escape closes it.
 */
function BigQr({
  value,
  shortUrl,
  joinCode,
  small = false,
}: {
  value: string;
  shortUrl: string;
  joinCode: string;
  small?: boolean;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <>
      <button
        type="button"
        aria-label="Show the QR code big"
        onClick={() => {
          setOpen(true);
        }}
        className={cx(
          "mx-auto block w-full cursor-zoom-in rounded-gm",
          small ? "max-w-[7rem]" : "max-w-[10rem]",
        )}
      >
        <QrCode value={value} label={`QR code for ${shortUrl}`} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Scan to join"
          onClick={() => {
            setOpen(false);
          }}
          className="fixed inset-0 z-50 grid cursor-zoom-out place-items-center bg-gm-bg/90 backdrop-blur"
        >
          <div className="grid justify-items-center gap-[2vh] text-center">
            <p className="m-0 font-gm-display text-[6vh] font-bold">Scan to join</p>
            <div className="w-[70vh]">
              <QrCode value={value} label={`Big QR code for ${shortUrl}`} />
            </div>
            <p className="m-0 text-[3.5vh]">
              {shortUrl} · Code{" "}
              <span className="font-gm-display font-bold tracking-[0.2em] text-gm-accent-ink">
                {joinCode}
              </span>
            </p>
          </div>
        </div>
      )}
    </>
  );
}

/** The raffle before anything is known about it. */
const IDLE_RAFFLE: RaffleView = {
  status: "idle",
  drawId: null,
  landsAt: null,
  winner: null,
  names: [],
  people: 0,
  tickets: 0,
};

/** Poll fast while a raffle is being drawn, so a Stop from Controls lands quickly on the TV. */
const rafflePolling = (v: LiveView | AdminLiveView) =>
  v.screen === "raffle" && v.raffle !== undefined && v.raffle.status !== "idle";

/**
 * The raffle on the TV. A signed-in TV starts and stops it with space or a
 * click; Claimed and Not here stay as buttons, so a stray key can't award a
 * prize (S32-AC12).
 */
function RaffleMain({
  raffle,
  serverNow,
  host,
}: {
  raffle: RaffleView;
  serverNow: () => number;
  host: TvHost | null;
}) {
  const press = useCallback(() => {
    if (!host || host.busy) return;
    const step = raffle.status === "idle" ? "start" : raffle.status === "flipping" ? "stop" : null;
    if (step)
      host.act({ action: "raffle", step, ...(raffle.drawId ? { drawId: raffle.drawId } : {}) });
  }, [host, raffle.status, raffle.drawId]);
  useEffect(() => {
    if (!host) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " && e.code !== "Space") return;
      // Space on a focused button presses that button instead.
      if (e.target instanceof Element && e.target.closest("button, input, textarea, select"))
        return;
      e.preventDefault();
      press();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [host, press]);
  return (
    <main
      className={cx("min-h-0 overflow-hidden", host && "cursor-pointer")}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button, a, nav")) return;
        press();
      }}
    >
      <RaffleScreen raffle={raffle} serverNow={serverNow} />
    </main>
  );
}

/** The TV: how to join, the results board, the latest points, and lead changes (spec 05). */
export function DisplayView(props: Props) {
  return (
    <MomentsProvider surface="display">
      {/*
        Scales the whole page with the screen: everything is in rem, so a 1080p
        TV reads from across the room. The height counts too, so a laptop, a
        browser with toolbars or a TV that crops its edges never cuts off the
        board (Khai, 2026-11-10).
      */}
      <style>{"html{font-size:clamp(11px,min(1.2vw,2.1vh),32px)}"}</style>
      <Screen {...props} />
      <MomentsStage />
    </MomentsProvider>
  );
}
