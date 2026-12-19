"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { MomentsProvider, MomentsStage, ToastChainView, useCelebrate } from "@/components/motion";
import { usePoll } from "@/components/leaderboard/use-poll";
import { Finale } from "./finale";
import { RaffleScreen } from "./raffle-screen";
import { SlideshowMain, useSlideshowPhotos } from "./slideshow";
import { AmbientShow, CandyEdge, CandyPile, PolaroidShow } from "./slideshow-looks";
import { SIDE_TOP } from "@/lib/slideshow";
import type { RaffleView } from "@/lib/guests";
import { TvHostBar, TvViewMenu, type MenuGame, type TvHost } from "@/components/live/game-menu";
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
import { Reveal } from "./reveal";

export const DISPLAY_POLL_MS = 3000;

type Props = {
  slug: string;
  name: string;
  joinUrl: string;
  shortUrl: string;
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
  // The end-of-night reveal: the top players, then the teams third to first (QA, 2026-12-18).
  if (data.teams.length > 0) return <Reveal data={data} />;
  if (data.players.length === 0)
    return (
      <div className="grid h-full content-center justify-items-center gap-3 text-center">
        <p className="m-0 font-gm-display text-5xl font-bold">No scores yet</p>
        <p className="m-0 text-3xl text-gm-text-muted">Scan the code to join and play!</p>
      </div>
    );
  return (
    <div className="h-full px-8 py-6">
      <Results label="Leaderboard" rows={players} />
    </div>
  );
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

function Screen({ slug, name, joinUrl, shortUrl, renderers, showdowns = [] }: Props) {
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
  const look = useLook();
  const view = live.view;
  const hostBar = host && view && (
    <TvHostBar host={host} running={view.active} screen={view.screen} />
  );
  // The holly in the banner opens the views menu on a signed-in TV (QA, 2026-12-18).
  const bannerOf = (size: "md" | "lg") => (
    <Banner
      title={name}
      size={size}
      {...(host && view
        ? {
            decorate: (icon: ReactNode) => (
              <TvViewMenu host={host} running={view.active} screen={view.screen} icon={icon} />
            ),
          }
        : {})}
    />
  );
  const banner = bannerOf("lg");
  if (view?.screen === "raffle")
    return (
      <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden">
        {banner}
        <RaffleMain raffle={view.raffle ?? IDLE_RAFFLE} serverNow={live.serverNow} host={host} />
        {hostBar}
      </div>
    );
  if (view?.screen === "showdown")
    return (
      <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden">
        {banner}
        <main className="min-h-0 overflow-hidden">
          <ShowdownScreen
            slug={slug}
            view={view}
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
  // The end of the night: the results, revealed, and nothing else (QA, 2026-12-18).
  if (view?.screen === "leaderboard")
    return (
      <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden">
        {banner}
        {ended && data ? (
          <div className="grid min-h-0 grid-cols-[1fr_minmax(0,22rem)] gap-10 px-8 py-6">
            <main aria-label="Leaderboard" className="min-h-0 overflow-hidden text-2xl">
              <Board data={data} />
            </main>
            <aside className="grid min-h-0 content-start overflow-hidden">
              {/* The night is over: everyone's final place, not a dead QR code (QA, 2026-11-25). */}
              <FinalStandings data={data} />
            </aside>
          </div>
        ) : (
          <main aria-label="Leaderboard" className="min-h-0 overflow-hidden text-2xl">
            {data && <Board data={data} />}
          </main>
        )}
        {hostBar}
      </div>
    );
  const top =
    data && !data.hidden && !ended
      ? data.players.slice(0, SIDE_TOP).map((p) => ({
          id: p.id,
          rank: p.rank,
          name: p.nickname,
          score: p.points,
        }))
      : [];
  // Prototype looks for Khai to pick from (2026-12-19): ?look=ambient or ?look=polaroid.
  // The prints get the whole left of the screen; the right column holds the name, a
  // big QR code near the top and the top 5 (Khai, 2026-12-19).
  if (look === "polaroid")
    return (
      <div className="grid h-dvh grid-cols-[minmax(0,1fr)_28vw] overflow-hidden">
        <main aria-label="Slideshow" className="relative min-h-0 overflow-hidden">
          <LookShow slug={slug} hint={signedIn} look={look} />
        </main>
        <aside className="grid min-h-0 grid-rows-[auto_auto_minmax(0,1fr)] overflow-hidden bg-gm-bg shadow-[-1vh_0_4vh_rgb(0_0_0/0.45)]">
          {bannerOf("md")}
          {!ended ? (
            <section
              aria-label="Join the party"
              className="grid justify-items-center gap-[1.2vh] px-[3vh] pt-[3vh] pb-[2vh] text-center"
            >
              <p className="m-0 font-gm-display text-[4.4vh] leading-none font-bold">
                Scan to join
              </p>
              <div className="relative">
                <BigQr value={joinUrl} shortUrl={shortUrl} size="w-[27vh]" />
                {/* Overlaps the card's corner only, clear of the code and its quiet zone. */}
                <CandyPile className="-right-[12vh] -bottom-[1vh]" />
              </div>
              <p className="m-0 text-[1.9vh] text-gm-text-muted">{shortUrl}</p>
            </section>
          ) : (
            <div />
          )}
          <div className="relative grid min-h-0 content-start gap-[2vh] overflow-hidden px-[3vh] pb-[3vh]">
            {top.length > 0 && (
              <Results label="Top players" rows={top} podium={false} columns={1} />
            )}
            <ToastChainView />
          </div>
        </aside>
        {hostBar}
      </div>
    );
  if (look !== "frame")
    return (
      <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden">
        {bannerOf("md")}
        <main aria-label="Slideshow" className="relative min-h-0 overflow-hidden">
          <LookShow slug={slug} hint={signedIn} look={look} />
          <aside className="absolute right-[3vh] bottom-[3vh] z-10 grid justify-items-end gap-[1.5vh]">
            <ToastChainView />
            {!ended && <CornerCard joinUrl={joinUrl} shortUrl={shortUrl} top={top} />}
          </aside>
        </main>
        <CandyEdge />
        {hostBar}
      </div>
    );
  // Most of the night, and when guests arrive: photos, how to join, the top
  // players and the latest points as toasts (spec 35, QA 2026-12-18).
  return (
    <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden">
      {banner}
      <div className="grid min-h-0 grid-cols-[1fr_minmax(0,18rem)] gap-6 px-6 py-4">
        <main aria-label="Slideshow" className="min-h-0 overflow-hidden">
          <SlideshowMain slug={slug} hint={signedIn} />
        </main>
        <aside className="grid min-h-0 content-start gap-4 overflow-hidden">
          {!ended && <JoinCard joinUrl={joinUrl} shortUrl={shortUrl} />}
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
          <ToastChainView />
        </aside>
      </div>
      {hostBar}
    </div>
  );
}

type Look = "frame" | "ambient" | "polaroid";
const noSubscribe = () => () => undefined;

/** The slideshow's look, from the address (?look=), for trying the prototypes on the real TV. */
function useLook(): Look {
  return useSyncExternalStore(
    noSubscribe,
    () => {
      const l = new URLSearchParams(window.location.search).get("look");
      return l === "ambient" || l === "polaroid" ? l : "frame";
    },
    () => "frame",
  );
}

function LookShow({ slug, hint, look }: { slug: string; hint: boolean; look: Look }) {
  const photos = useSlideshowPhotos(slug);
  return look === "ambient" ? (
    <AmbientShow photos={photos} hint={hint} />
  ) : (
    <PolaroidShow photos={photos} hint={hint} />
  );
}

/**
 * The prototype looks' one small card in the corner: Scan to join (a QR code
 * big enough to scan across the room) beside the top 5, frosted over the photo.
 */
function CornerCard({
  joinUrl,
  shortUrl,
  top,
}: {
  joinUrl: string;
  shortUrl: string;
  top: { id: string; rank: number; name: string; score: number }[];
}) {
  return (
    <section
      aria-label="Join the party"
      className="flex items-stretch gap-[2.2vh] rounded-gm bg-gm-surface/80 p-[1.8vh] shadow-2xl ring-1 ring-gm-border backdrop-blur-md"
    >
      <div className="grid justify-items-center gap-[0.8vh]">
        <p className="m-0 font-gm-display text-[2.6vh] leading-none font-bold">Scan to join</p>
        <BigQr value={joinUrl} shortUrl={shortUrl} size="w-[16vh]" />
        <p className="m-0 text-[1.5vh] text-gm-text-muted">{shortUrl}</p>
      </div>
      {top.length > 0 && (
        <ol
          aria-label="Top players"
          className="m-0 grid w-[26vh] list-none content-center gap-[0.7vh] border-l border-gm-border p-0 pl-[2.2vh]"
        >
          {top.map((p) => (
            <li key={p.id} className="flex items-baseline gap-[1vh] text-[2.1vh]">
              <span className="w-[2.2vh] shrink-0 font-gm-display font-bold text-gm-text-muted">
                {p.rank}
              </span>
              <span className="min-w-0 flex-1 font-bold break-words">{p.name}</span>
              <span className="shrink-0 tabular-nums">{p.score.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * How to join: the QR code and the short address. The QR code carries the
 * party code, so the code itself isn't shown (QA, 2026-12-18).
 */
function JoinCard({ joinUrl, shortUrl }: { joinUrl: string; shortUrl: string }) {
  return (
    <section
      aria-label="Join the party"
      className="grid gap-2 rounded-gm bg-gm-surface p-4 text-center shadow-xl ring-1 ring-gm-border"
    >
      <p className="m-0 font-gm-display text-2xl font-bold">Scan to join</p>
      <BigQr value={joinUrl} shortUrl={shortUrl} />
      <p className="m-0 text-base break-all text-gm-text-muted">{shortUrl}</p>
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
  size = "w-full max-w-[11rem]",
}: {
  value: string;
  shortUrl: string;
  size?: string;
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
        className={cx("mx-auto block cursor-zoom-in rounded-gm", size)}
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
            <p className="m-0 text-[3.5vh]">{shortUrl}</p>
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
