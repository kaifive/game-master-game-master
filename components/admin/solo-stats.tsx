"use client";

import { useEffect, useRef } from "react";
import {
  COLOR_FULL_AT as FULL_AT,
  COLOR_ZERO_AT as ZERO_AT,
  colorDistance,
  colorShare,
  COLOR_WHEEL,
  wheelPoint,
} from "@/lib/games";
import { AdminButton, Card, Stat } from "./ui";

/** What the server sends for the Solo games dashboard (ControlsStats in lib/admin/service.ts). */
export type Stats = {
  players: number;
  playing: number;
  runs: number;
  scored: number;
  games: {
    gameId: string;
    title: string;
    players: number;
    runs: number;
    scored: number;
    average: number;
    top: number;
    worth: number;
  }[];
  colors: { gameId: string; title: string; target: string; picks: string[] }[];
};

const pct = (n: number, of: number) => (of > 0 ? `${String(Math.round((n / of) * 100))}%` : "–");

/**
 * Where everyone's Color Matcher picks landed on the wheel, as a heatmap:
 * each pick adds a soft glow, so where many land burns brightest. The rings
 * around the target mark full points, half, and none (S18-AC10).
 */
export function ColorHeatmap({
  title,
  target,
  picks,
}: {
  title: string;
  target: string;
  picks: string[];
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const SIZE = 240;
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    // Backed by device pixels, so dots and rings stay sharp on a phone's screen.
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = SIZE * dpr;
    el.height = SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    // Glow: each pick adds a little warmth where it lands.
    ctx.globalCompositeOperation = "lighter";
    for (const hex of picks) {
      const { x, y } = wheelPoint(hex);
      const cx = SIZE / 2 + (x * SIZE) / 2;
      const cy = SIZE / 2 + (y * SIZE) / 2;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 22);
      g.addColorStop(0, "rgba(255, 170, 40, 0.55)");
      g.addColorStop(1, "rgba(255, 60, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    // Rings around the target: full points, half, none (distances on a wheel of radius 1).
    const t = wheelPoint(target);
    const tx = SIZE / 2 + (t.x * SIZE) / 2;
    const ty = SIZE / 2 + (t.y * SIZE) / 2;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    for (const d of [FULL_AT, (FULL_AT + ZERO_AT) / 2, ZERO_AT]) {
      ctx.beginPath();
      ctx.arc(tx, ty, (d * SIZE) / 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const hex of picks) {
      const { x, y } = wheelPoint(hex);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(SIZE / 2 + (x * SIZE) / 2, SIZE / 2 + (y * SIZE) / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = target;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx, ty, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [picks, target]);

  const shares = picks.map((p) => colorShare(colorDistance(p, target)));
  const average = shares.length
    ? Math.round((shares.reduce((a, b) => a + b, 0) / shares.length) * 100)
    : 0;
  const full = shares.filter((s) => s === 1).length;
  return (
    <section aria-label={`${title} heatmap`} className="grid gap-3 border-t border-gm-border pt-3">
      <p className="m-0 font-bold">
        {title}: {picks.length} {picks.length === 1 ? "pick" : "picks"}
        {picks.length > 0 &&
          ` · average match ${String(average)}% · ${String(full)} got full points`}
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <div
          role="img"
          aria-label={`Where the picks landed on the wheel, around the target ${target}`}
          className="relative aspect-square w-full max-w-60 overflow-hidden rounded-full ring-2 ring-gm-border"
          style={{ background: COLOR_WHEEL }}
        >
          {/* Dimmed so the glow reads; the players' wheel is drawn at the target's brightness. */}
          <span className="absolute inset-0 rounded-full bg-black opacity-60" />
          <canvas ref={canvas} className="absolute inset-0 size-full" />
        </div>
        <ul className="m-0 grid list-none gap-1 p-0 text-sm text-gm-text-muted">
          <li>Dots and glow: where picks landed; brighter means more players</li>
          <li>Filled dot: the target</li>
          <li>Inner ring: full points</li>
          <li>Middle ring: half the points</li>
          <li>Outer ring: no points</li>
        </ul>
      </div>
    </section>
  );
}

/**
 * Solo games at a glance: who's playing, the most played games, and each
 * Color Matcher's heatmap. Reading it costs one read per play, so it loads
 * when the section opens and on Refresh, never on a timer (S33-AC18).
 */
export function SoloStatsCard({
  stats,
  load,
  busy,
  failed = false,
}: {
  stats: Stats | null;
  load: () => void;
  busy: boolean;
  /** The last load didn't come back: say so, and keep whatever loaded before. */
  failed?: boolean;
}) {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current();
  }, []);
  const most = Math.max(1, ...(stats?.games.map((g) => g.players) ?? []));
  const played = stats?.games.filter((g) => g.players > 0) ?? [];
  const unplayed = stats?.games.filter((g) => g.players === 0) ?? [];
  return (
    <Card
      title="How the games are going"
      actions={
        <AdminButton tone="secondary" disabled={busy} onClick={load}>
          Refresh
        </AdminButton>
      }
    >
      {failed && (
        <p role="alert" className="m-0 mb-3 font-bold text-gm-danger">
          The numbers didn&apos;t load. Check the connection, then tap Refresh.
        </p>
      )}
      {!stats ? (
        !failed && <p className="m-0 text-gm-text-muted">Loading the numbers…</p>
      ) : (
        <div className="grid gap-4">
          <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Playing" value={`${String(stats.playing)} of ${String(stats.players)}`} />
            <Stat label="Games played" value={String(stats.runs)} />
            <Stat label="Scores in" value={String(stats.scored)} />
            <Stat
              label="Games per player"
              value={stats.playing ? (stats.runs / stats.playing).toFixed(1) : "0"}
            />
          </dl>
          <ol aria-label="Most played" className="m-0 grid list-none gap-3 p-0">
            {played.map((g, i) => (
              <li key={g.gameId} className="grid gap-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-bold">
                    <span className="mr-2 text-gm-text-muted tabular-nums">{i + 1}.</span>
                    {g.title}
                  </span>
                  <span className="shrink-0 text-sm tabular-nums">
                    {g.players} {g.players === 1 ? "player" : "players"}
                  </span>
                </div>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-gm-bg">
                  <div
                    className="h-full rounded-full bg-gm-accent"
                    style={{ width: `${String((g.players / most) * 100)}%` }}
                  />
                </div>
                <p className="m-0 text-xs text-gm-text-muted tabular-nums">
                  {g.runs} {g.runs === 1 ? "run" : "runs"} · {g.scored} scored
                  {g.scored > 0 &&
                    ` · average ${String(g.average)} of ${String(g.worth)} (${pct(g.average, g.worth)}) · best ${String(g.top)}`}
                </p>
              </li>
            ))}
          </ol>
          {played.length === 0 && <p className="m-0 text-gm-text-muted">No one has played yet.</p>}
          {unplayed.length > 0 && (
            <p className="m-0 text-sm text-gm-text-muted">
              <span className="font-bold">Not played yet:</span>{" "}
              {unplayed.map((g) => g.title).join(", ")}
            </p>
          )}
          {stats.colors.map((c) => (
            <ColorHeatmap key={c.gameId} title={c.title} target={c.target} picks={c.picks} />
          ))}
        </div>
      )}
    </Card>
  );
}
