"use client";

import { useEffect, useRef } from "react";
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
};

const pct = (n: number, of: number) => (of > 0 ? `${String(Math.round((n / of) * 100))}%` : "–");

/**
 * Solo games at a glance: who's playing and the most played games. Reading it costs one read per play, so it loads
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
        </div>
      )}
    </Card>
  );
}
