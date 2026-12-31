"use client";

import { useSignal } from "@/components/live/use-signal";
import { SIGNAL_FALLBACK_MS, useOnSignal } from "@/components/live/use-live";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { keepSame } from "@/lib/live";
import type { EventStatus } from "@/lib/events";
import { TeamSelfiesCard } from "./team-selfies";
import { LiveControls } from "@/components/live/live-controls";
import { useHydrated } from "@/components/motion";
import { MAX_TEAMS, teamsApi } from "@/lib/teams";
import { CheckIcon } from "@/components/icons/game";
import { cx } from "@/lib/ui";
import { DrawingGif } from "./drawing-gif";
import { GuestsCard } from "./guests-card";
import { SoloStatsCard, type Stats } from "./solo-stats";
import { Links, type ShareLink } from "./link-card";
import { SECTIONS, type SectionId } from "@/lib/admin";
import { guestsApi } from "@/lib/guests";
import {
  AdminButton,
  adminButtonLook,
  Card,
  field,
  PickAndGo,
  Segmented,
  Stat,
  StatusBadge,
  SwitchRow,
} from "./ui";

type Player = {
  id: string;
  nickname: string;
  points: number;
  restarts: number;
  joinedAt: number;
  teamId: string | null;
};
type Team = {
  id: string;
  name: string;
  /** Whether the captain has created the team (name, color, selfie). */
  named: boolean;
  color: number;
  captain: { id: string; nickname: string } | null;
  members: { id: string; nickname: string }[];
  room: number;
};
type Teams = { phase: "individual" | "team"; maxTeamSize: number; teams: Team[] };
type View = {
  status: EventStatus;
  players: Player[];
  teams: Teams | null;
  /** Missing from a server that predates the switches: shown. */
  board?: { phones: boolean; tv: boolean };
  jars?: Jar[];
  stats?: Stats;
  drawings?: Drawings;
  photos?: PhotoGame[];
};
type PhotoGame = {
  gameId: string;
  title: string;
  photos: {
    playerId: string;
    nickname: string;
    photoId: string;
    url: string;
    rating: number | null;
    /** Where it was backed up, once its file is deleted (ADR-012). */
    backup?: string | null;
  }[];
};
type Game = { id: string; title: string; type?: string; keepDrawings?: boolean };
type Drawings = {
  keeping: boolean;
  list: { id: string; title: string; nickname: string; points: number; run: number; url: string }[];
};
type Jar = {
  gameId: string;
  title: string;
  guesses: number;
  actual: number | null;
  answer: number | null;
  ranked: { nickname: string; guess: number; off: number | null; points: number | null }[];
};
type JarSort = "closest" | "name" | "guess";
const PLACE = ["1st", "2nd", "3rd"];
type Action =
  | { action: "start" | "end" | "reopen" | "rebuild" }
  | { action: "adjust"; playerId: string; points: number; reason: string }
  | { action: "restart" | "remove" | "ban"; playerId: string }
  | { action: "reset"; playerId: string; gameId: string }
  | { action: "clear"; confirm: string }
  | { action: "phase"; phase: "individual" | "team" }
  | { action: "teamSize"; size: number }
  | { action: "captain"; playerId: string }
  | { action: "moveTeam"; playerId: string; teamId: string }
  | { action: "setCaptain"; teamId: string; playerId: string }
  | { action: "deleteTeam"; teamId: string }
  | { action: "board"; phones?: boolean; tv?: boolean }
  | { action: "jars" }
  | { action: "stats" }
  | { action: "drawings" }
  | { action: "photos" }
  | { action: "ratePhoto"; gameId: string; playerId: string; photoId: string; rating: number }
  | { action: "scoreJar"; gameId: string; actual: number };

/** Each refresh reads every player, so once a minute (free-tier budget); actions refresh at once. */
export const REFRESH_MS = 60_000;

function ago(ms: number, now: number) {
  const mins = Math.round((now - ms) / 60_000);
  if (ms === 0 || mins < 1) return "just now";
  return mins < 60 ? `${String(mins)} min ago` : `${String(Math.round(mins / 60))} h ago`;
}

/**
 * Show or hide the standings on phones and on the TV, say to keep the
 * winners secret until the end; final standings still show once ended (S07-AC11).
 */
function BoardSwitches({
  board,
  run,
  busy,
}: {
  board: { phones: boolean; tv: boolean };
  run: (action: Action) => void;
  busy: boolean;
}) {
  const row = (where: "phones" | "tv", label: string) => (
    <SwitchRow
      label={label}
      checked={board[where]}
      disabled={busy}
      hint={board[where] ? undefined : "Hidden: scores stay secret until you turn it back on."}
      onChange={(on) => {
        run({ action: "board", [where]: on });
      }}
    />
  );
  return (
    <div className="grid gap-4">
      {row("phones", "Leaderboard on phones")}
      {row("tv", "Leaderboard on the TV")}
    </div>
  );
}

/**
 * Guessing Jars: load the guesses (each costs a read), see the three closest,
 * every guess sorted as you like, and release the scores with the real count,
 * filled in from the event file when the host set it ahead (S17-AC3).
 */
function JarsCard({
  jars,
  titles,
  run,
  busy,
}: {
  jars: Jar[] | null;
  titles: Game[];
  run: (action: Action) => void;
  busy: boolean;
}) {
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<JarSort>("closest");
  const [all, setAll] = useState<Record<string, boolean>>({});
  return (
    <Card title="Guessing Jar">
      <div className="grid gap-4">
        <div>
          <AdminButton
            tone="secondary"
            disabled={busy}
            onClick={() => {
              run({ action: "jars" });
            }}
          >
            {jars ? "Refresh guesses" : "Show guesses"}
          </AdminButton>
        </div>
        {jars?.map((j) => {
          const typed = counts[j.gameId] ?? (j.actual ?? j.answer)?.toString() ?? "";
          const count = Number(typed);
          const ready = typed !== "" && Number.isInteger(count);
          const scored = j.actual !== null;
          const top = j.ranked.slice(0, 3);
          const sorted = [...j.ranked].sort((a, b) =>
            sort === "name"
              ? a.nickname.localeCompare(b.nickname)
              : sort === "guess"
                ? a.guess - b.guess
                : 0,
          );
          const title = titles.find((t) => t.id === j.gameId)?.title ?? j.title;
          return (
            <section
              key={j.gameId}
              aria-label={j.title}
              className="grid gap-3 border-t border-gm-border pt-3"
            >
              <p className="m-0 font-bold">
                {title}: {j.guesses} {j.guesses === 1 ? "guess" : "guesses"}
                {scored
                  ? ` · scored with ${String(j.actual)}`
                  : j.answer !== null && ` · the answer is ${String(j.answer)}`}
              </p>
              {top.length > 0 && (j.actual ?? j.answer) !== null && (
                <div className="grid gap-2">
                  <h3 className="m-0 text-sm font-bold">{scored ? "Winners" : "Closest so far"}</h3>
                  <ol
                    aria-label={`${scored ? "Winners" : "Closest so far"} for ${j.title}`}
                    className="m-0 grid list-none gap-2 p-0"
                  >
                    {top.map((g, i) => (
                      <li
                        key={`${g.nickname}-${String(i)}`}
                        className="flex items-center gap-3 rounded-gm bg-gm-bg px-3 py-2"
                      >
                        <span className="w-9 shrink-0 font-bold text-gm-text-muted tabular-nums">
                          {PLACE[i]}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-lg font-bold">
                          {g.nickname}
                        </span>
                        <span className="shrink-0 text-right text-sm tabular-nums">
                          <span className="font-bold">{g.guess}</span>
                          {g.off !== null &&
                            (g.off === 0 ? " · exact!" : ` · off by ${String(g.off)}`)}
                          {scored && ` · ${String(g.points ?? 0)} pts`}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {j.ranked.length > 3 && (
                <SwitchRow
                  label={`Show all ${String(j.ranked.length)} guesses`}
                  checked={all[j.gameId] === true}
                  onChange={(on) => {
                    setAll((x) => ({ ...x, [j.gameId]: on }));
                  }}
                />
              )}
              {all[j.gameId] && (
                <div className="grid gap-2">
                  <Segmented
                    label="Sort by"
                    value={sort}
                    onChange={setSort}
                    options={[
                      { value: "closest", label: "Closest" },
                      { value: "name", label: "Name" },
                      { value: "guess", label: "Guess" },
                    ]}
                  />
                  <ol aria-label={`Every guess for ${j.title}`} className="m-0 grid list-none p-0">
                    {sorted.map((g, i) => (
                      <li
                        key={`${g.nickname}-${String(i)}`}
                        className="flex items-baseline gap-3 border-b border-gm-border py-2 last:border-b-0"
                      >
                        <span className="min-w-0 flex-1 truncate">{g.nickname}</span>
                        <span className="shrink-0 text-sm text-gm-text-muted tabular-nums">
                          {g.off !== null && (g.off === 0 ? "exact" : `off by ${String(g.off)}`)}
                          {scored && ` · ${String(g.points ?? 0)} pts`}
                        </span>
                        <span className="w-16 shrink-0 text-right font-bold tabular-nums">
                          {g.guess}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`count-${j.gameId}`}>
                  Real count
                </label>
                <input
                  id={`count-${j.gameId}`}
                  inputMode="numeric"
                  placeholder="Real count"
                  value={typed}
                  onChange={(e) => {
                    setCounts((c) => ({ ...c, [j.gameId]: e.target.value.replace(/\D/g, "") }));
                  }}
                  className={`${field} max-w-40`}
                />
                <Confirm
                  label={scored ? "Release them again" : "Release the scores"}
                  sure={`Yes, the jar has ${String(count)}`}
                  tone="primary"
                  disabled={busy || !ready}
                  onConfirm={() => {
                    run({ action: "scoreJar", gameId: j.gameId, actual: count });
                  }}
                />
              </div>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

/**
 * Kept drawings (ADR-032): loaded on request, since each costs a read
 * (S18-AC8). Newest first, with who drew it and what it scored.
 */
function DrawingsCard({
  drawings,
  run,
  busy,
}: {
  drawings: Drawings | null;
  run: (action: Action) => void;
  busy: boolean;
}) {
  // Making a GIF swaps the grid for the picker (S18-AC13).
  const [gif, setGif] = useState(false);
  const canGif = (drawings?.list.length ?? 0) >= 2;
  return (
    <Card title="Drawings">
      <div className="grid gap-4">
        <div className="flex flex-wrap gap-2">
          <AdminButton
            tone="secondary"
            disabled={busy}
            onClick={() => {
              run({ action: "drawings" });
            }}
          >
            {drawings ? "Refresh drawings" : "Show drawings"}
          </AdminButton>
          {canGif && (
            <AdminButton
              tone="secondary"
              onClick={() => {
                setGif((g) => !g);
              }}
            >
              {gif ? "Back to the drawings" : "Make a GIF"}
            </AdminButton>
          )}
        </div>
        {gif && canGif && drawings && <DrawingGif drawings={drawings.list} />}
        {drawings && !drawings.keeping && (
          <p className="m-0 font-bold" role="status">
            No Blob store is connected, so drawings aren&apos;t being kept. Connect one in Vercel
            (docs/setup/README.md).
          </p>
        )}
        {drawings?.keeping && drawings.list.length === 0 && <p className="m-0">No drawings yet.</p>}
        {!(gif && canGif) && drawings && drawings.list.length > 0 && (
          <ul
            aria-label="Kept drawings"
            className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3"
          >
            {drawings.list.map((d) => (
              <li key={d.id} className="grid gap-1">
                <a href={d.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG from Blob, no resizing needed */}
                  <img
                    src={d.url}
                    alt={`${d.title} by ${d.nickname}`}
                    loading="lazy"
                    className="aspect-square w-full rounded-gm border border-gm-border bg-white"
                  />
                </a>
                <span className="text-sm">
                  <strong>{d.nickname}</strong> · {d.points} points
                  {d.run > 1 && ` · run ${String(d.run)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

/** One photo with its rating slider: drag, then Save (S20-AC4). */
function RatePhoto({
  gameId,
  photo,
  run,
  busy,
}: {
  gameId: string;
  photo: PhotoGame["photos"][number];
  run: (action: Action) => void;
  busy: boolean;
}) {
  const [rating, setRating] = useState(photo.rating ?? 50);
  const id = useId();
  const changed = photo.rating === null || rating !== photo.rating;
  return (
    <li className="grid gap-2 rounded-gm border border-gm-border p-2">
      {photo.backup ? (
        // The file is gone from Blob after the event; the backup has it (ADR-012).
        <p className="m-0 grid aspect-square w-full place-items-center rounded-gm bg-gm-surface p-3 text-center text-sm text-gm-text-muted">
          Backed up to {photo.backup}
        </p>
      ) : (
        <a href={photo.url} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element -- a player's upload from Blob */}
          <img
            src={photo.url}
            alt={`Photo by ${photo.nickname}`}
            loading="lazy"
            className="aspect-square w-full rounded-gm bg-gm-surface object-cover"
          />
        </a>
      )}
      <p className="m-0 text-sm">
        <strong>{photo.nickname}</strong> ·{" "}
        {photo.rating === null ? "Not rated yet" : `Rated ${String(photo.rating)}`}
      </p>
      <label htmlFor={id} className="flex items-center justify-between text-sm font-bold">
        Rating <output htmlFor={id}>{rating}</output>
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={rating}
        onChange={(e) => {
          setRating(Number(e.target.value));
        }}
        className="h-11 w-full accent-gm-accent"
      />
      <AdminButton
        tone={changed ? "primary" : "secondary"}
        disabled={busy || !changed}
        onClick={() => {
          run({
            action: "ratePhoto",
            gameId,
            playerId: photo.playerId,
            photoId: photo.photoId,
            rating,
          });
        }}
      >
        {photo.rating === null ? "Save rating" : "Change rating"}
      </AdminButton>
    </li>
  );
}

/**
 * Photo challenges (spec 20): load the photos on request (each play costs a
 * read), unrated first, and rate each with a slider.
 */
function PhotosCard({
  games,
  run,
  busy,
}: {
  games: PhotoGame[] | null;
  run: (action: Action) => void;
  busy: boolean;
}) {
  return (
    <Card title="Photos to rate">
      <div className="grid gap-4">
        <div>
          <AdminButton
            tone="secondary"
            disabled={busy}
            onClick={() => {
              run({ action: "photos" });
            }}
          >
            {games ? "Refresh photos" : "Show photos"}
          </AdminButton>
        </div>
        {games?.map((g) => {
          const waiting = g.photos.filter((p) => p.rating === null).length;
          return (
            <section key={g.gameId} aria-label={g.title} className="grid gap-3">
              <p className="m-0 font-bold">
                {g.title}: {g.photos.length} {g.photos.length === 1 ? "photo" : "photos"}
                {waiting > 0 && ` · ${String(waiting)} to rate`}
              </p>
              {g.photos.length === 0 ? (
                <p className="m-0">No photos yet.</p>
              ) : (
                <ul
                  aria-label={`Photos for ${g.title}`}
                  className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3"
                >
                  {g.photos.map((p) => (
                    <RatePhoto
                      key={`${p.photoId}-${String(p.rating)}`}
                      gameId={g.gameId}
                      photo={p}
                      run={run}
                      busy={busy}
                    />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </Card>
  );
}

/** A button that asks once more before doing something hard to undo. */
function Confirm({
  label,
  sure,
  onConfirm,
  tone = "danger",
  disabled,
}: {
  label: string;
  sure: string;
  onConfirm: () => void;
  tone?: "primary" | "secondary" | "danger";
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <AdminButton
        tone={tone}
        disabled={disabled ?? false}
        onClick={() => {
          setAsking(true);
        }}
      >
        {label}
      </AdminButton>
    );
  return (
    <span className="inline-flex flex-wrap gap-2">
      <AdminButton
        tone="danger"
        disabled={disabled ?? false}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {sure}
      </AdminButton>
      <AdminButton
        tone="secondary"
        onClick={() => {
          setAsking(false);
        }}
      >
        Cancel
      </AdminButton>
    </span>
  );
}

/** One labelled group in a player's tools. */
function ToolGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <h3 className="m-0 text-sm font-bold text-gm-text-muted">{title}</h3>
      {children}
    </section>
  );
}

/**
 * What the host can do to one player, in groups: points first (the common
 * one), then their team, then a game to reset, with the rare and harsh
 * actions folded under More.
 */
function PlayerTools({
  player,
  games,
  teams,
  run,
  busy,
}: {
  player: Player;
  games: Game[];
  teams: Teams | null;
  run: (a: Action) => void;
  busy: boolean;
}) {
  const id = useId();
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [gameId, setGameId] = useState(games[0]?.id ?? "");
  const others = teams?.teams.filter((t) => t.id !== player.teamId) ?? [];
  const leads = teams?.teams.find((t) => t.captain?.id === player.id);
  const on = teams?.teams.find((t) => t.id === player.teamId);
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? "");
  const amount = Number(points);
  return (
    <div className="grid gap-5 border-t border-gm-border bg-gm-bg p-3">
      <ToolGroup title="Points">
        <form
          className="grid gap-2 sm:grid-cols-[8rem_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            run({ action: "adjust", playerId: player.id, points: amount, reason });
            setPoints("");
            setReason("");
          }}
        >
          <label className="grid gap-1 text-sm font-bold" htmlFor={`${id}-pts`}>
            Add or take away
            <input
              id={`${id}-pts`}
              inputMode="numeric"
              placeholder="+50 or -20"
              value={points}
              onChange={(e) => {
                setPoints(e.target.value);
              }}
              className={field}
            />
          </label>
          <label className="grid gap-1 text-sm font-bold" htmlFor={`${id}-why`}>
            Reason
            <input
              id={`${id}-why`}
              placeholder="Best costume"
              maxLength={120}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
              }}
              className={field}
            />
          </label>
          <AdminButton type="submit" disabled={busy || !Number.isInteger(amount) || amount === 0}>
            Change points
          </AdminButton>
        </form>
      </ToolGroup>

      {teams && (
        <ToolGroup title="Team">
          {/* Where Make captain was, so it's plain it worked and nothing slides under the finger (QA, 2026-11-25). */}
          <p role="status" className="m-0 font-bold">
            {leads ? `Captain of ${leads.name}` : on ? `On ${on.name}` : "Not on a team yet"}
          </p>
          {!player.teamId && (
            <div className="flex flex-wrap items-center gap-2">
              <AdminButton
                tone="secondary"
                disabled={busy || teams.teams.length >= MAX_TEAMS}
                onClick={() => {
                  run({ action: "captain", playerId: player.id });
                }}
              >
                Make captain
              </AdminButton>
              <span className="text-sm text-gm-text-muted">
                {teams.teams.length >= MAX_TEAMS
                  ? `${String(MAX_TEAMS)} teams is the most.`
                  : "Starts a new team with them as captain."}
              </span>
            </div>
          )}
          {others.length > 0 && (
            <PickAndGo
              label={player.teamId ? "Move to another team" : "Put on a team"}
              options={others.map((t) => ({ value: t.id, label: t.name }))}
              value={moveTo}
              onChange={setMoveTo}
              button="Move"
              disabled={busy}
              onGo={() => {
                run({ action: "moveTeam", playerId: player.id, teamId: moveTo });
              }}
            />
          )}
        </ToolGroup>
      )}

      {games.length > 0 && (
        <ToolGroup title="Games">
          <PickAndGo
            label="Reset one game, so they can play it again"
            options={games.map((g) => ({ value: g.id, label: g.title }))}
            value={gameId}
            onChange={setGameId}
            button="Reset"
            sure="Reset it"
            disabled={busy}
            onGo={() => {
              run({ action: "reset", playerId: player.id, gameId });
            }}
          />
        </ToolGroup>
      )}

      <details className="group">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-gm-text-muted">
          More: restart, remove, ban
        </summary>
        <div className="grid gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <AdminButton
              tone="secondary"
              disabled={busy}
              onClick={() => {
                run({ action: "restart", playerId: player.id });
              }}
            >
              Give another restart
            </AdminButton>
            <span className="text-sm text-gm-text-muted">
              Lets their phone start over once more.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Confirm
              label="Remove"
              sure={`Remove ${player.nickname}`}
              disabled={busy}
              onConfirm={() => {
                run({ action: "remove", playerId: player.id });
              }}
            />
            <Confirm
              label="Ban phone"
              sure="Ban this phone"
              disabled={busy}
              onConfirm={() => {
                run({ action: "ban", playerId: player.id });
              }}
            />
          </div>
        </div>
      </details>
    </div>
  );
}

/** A step in setting up teams: a heading and what to do. */
function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <h3 className="m-0 text-base font-bold">{title}</h3>
      {children}
    </section>
  );
}

/** How many players without a team show before Show all. */
const FIRST_FEW = 8;

/** Players without a team, each a tap from being made captain (S03-AC4, spec 33). */
function CaptainPicker({
  players,
  teams,
  run,
  busy,
}: {
  players: Player[];
  teams: Teams;
  run: (a: Action) => void;
  busy: boolean;
}) {
  const searchId = useId();
  const [search, setSearch] = useState("");
  const [all, setAll] = useState(false);
  const free = players.filter((p) => !p.teamId);
  const shown = free.filter((p) => p.nickname.toLowerCase().includes(search.trim().toLowerCase()));
  const full = teams.teams.length >= MAX_TEAMS;
  if (full)
    return (
      <p className="m-0 text-sm text-gm-text-muted">
        {MAX_TEAMS} teams is the most. To swap a captain, change it on the team below.
      </p>
    );
  if (free.length === 0)
    return <p className="m-0 text-sm text-gm-text-muted">Everyone is on a team.</p>;
  return (
    <div className="grid gap-2">
      {free.length > 6 && (
        <>
          <label htmlFor={searchId} className="sr-only">
            Find a captain
          </label>
          <input
            id={searchId}
            type="search"
            placeholder="Find a captain"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
            className={field}
          />
        </>
      )}
      <ul
        aria-label="Players without a team"
        className="m-0 grid list-none rounded-gm border border-gm-border p-0"
      >
        {(all ? shown : shown.slice(0, FIRST_FEW)).map((p) => (
          <li
            key={p.id}
            className="flex items-center justify-between gap-3 border-t border-gm-border px-3 py-1 first:border-t-0"
          >
            <span className="min-w-0 truncate font-bold">{p.nickname}</span>
            <button
              type="button"
              aria-label={`Make ${p.nickname} captain`}
              disabled={busy}
              onClick={() => {
                run({ action: "captain", playerId: p.id });
              }}
              className={adminButtonLook("secondary")}
            >
              Make captain
            </button>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="px-3 py-3 text-sm text-gm-text-muted">No one by that name.</li>
        )}
      </ul>
      {!all && shown.length > FIRST_FEW && (
        <button
          type="button"
          onClick={() => {
            setAll(true);
          }}
          className="min-h-11 justify-self-start text-sm font-bold text-gm-accent-ink underline underline-offset-4"
        >
          Show all {shown.length}
        </button>
      )}
    </div>
  );
}

/** How often the Teams section re-reads the teams while captains create theirs: one cheap read. */
export const TEAMS_LIVE_MS = 5000;

/**
 * The teams as phones see them, read every few seconds, so a team a captain
 * just created shows here without a refresh (Khai, 2026-12-18).
 */
function useLiveTeams(slug: string, initial: Teams): Teams {
  const [live, setLive] = useState<Teams | null>(null);
  // When Controls' own view last changed (a host action's reply): a read sent
  // before that is older, so it's dropped rather than undoing the action (S07-AC12).
  const viewAt = useRef(0);
  const teamsSignal = useSignal(slug, "teams");
  const listening = teamsSignal !== null;
  const readRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    viewAt.current = Date.now();
  }, [initial]);
  useEffect(() => {
    let alive = true;
    const read = async () => {
      if (document.hidden) return;
      const sent = Date.now();
      const res = await teamsApi.view(slug, null);
      if (alive && res.ok && sent >= viewAt.current)
        setLive({
          phase: res.data.phase,
          maxTeamSize: res.data.maxTeamSize,
          teams: res.data.teams,
        });
    };
    readRef.current = () => void read();
    // Listening for team changes, the slow poll only catches what it missed (ADR-055).
    const timer = setInterval(() => void read(), listening ? SIGNAL_FALLBACK_MS : TEAMS_LIVE_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [slug, listening]);
  useOnSignal(teamsSignal, () => {
    readRef.current();
  });
  // A host action reloads Controls' own view: that's newer than the last read.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setLive(null);
  }
  return live ?? initial;
}

/**
 * Deletes a team, say a captain made by mistake (S03-AC13): asked once more,
 * saying what happens, right in the team's row.
 */
function DeleteTeam({
  name,
  busy,
  onDelete,
}: {
  name: string;
  busy: boolean;
  onDelete: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button
        type="button"
        disabled={busy}
        aria-label={`Delete ${name}`}
        onClick={() => {
          setAsking(true);
        }}
        className="-my-1 min-h-11 rounded-gm px-3 text-sm font-bold text-gm-danger ring-1 ring-gm-border disabled:opacity-50"
      >
        Delete
      </button>
    );
  return (
    <div className="grid basis-full gap-2 rounded-gm bg-gm-bg p-3">
      <p className="m-0 text-sm text-pretty">
        Its members go back to no team and it leaves the standings. Everyone keeps their own points.
      </p>
      <span className="flex flex-wrap gap-2">
        <AdminButton
          tone="danger"
          disabled={busy}
          onClick={() => {
            setAsking(false);
            onDelete();
          }}
        >
          Yes, delete {name}
        </AdminButton>
        <AdminButton
          tone="secondary"
          onClick={() => {
            setAsking(false);
          }}
        >
          Cancel
        </AdminButton>
      </span>
    </div>
  );
}

/**
 * Teams, set up in order (spec 33, QA 2026-12-18): choose captains (each is a
 * team), watch them create their teams, then open teams. Nobody else joins:
 * the captain plays for the team and passing the phone happens in the room.
 */
function TeamsCard({
  slug,
  teams: initial,
  players,
  run,
  busy,
}: {
  slug: string;
  teams: Teams;
  players: Player[];
  run: (a: Action) => void;
  busy: boolean;
}) {
  const teams = useLiveTeams(slug, initial);
  const closed = teams.phase === "individual";
  const created = teams.teams.filter((t) => t.named).length;
  const all = teams.teams.length > 0 && created === teams.teams.length;
  return (
    <Card title={`Teams (${String(teams.teams.length)})`}>
      <div className="grid gap-6">
        <Step title="1. Choose captains">
          <p className="m-0 text-sm text-pretty text-gm-text-muted">
            Each captain is a team: they get a Team tab on their phone to create it, and play the
            showdowns for it.
          </p>
          <CaptainPicker players={players} teams={teams} run={run} busy={busy} />
        </Step>

        <Step title="2. Captains create their teams">
          {teams.teams.length === 0 ? (
            <p className="m-0 text-sm text-pretty text-gm-text-muted">
              No teams yet. Choose a captain above.
            </p>
          ) : (
            <>
              <p
                role="status"
                className={cx(
                  "m-0 flex items-center gap-2 font-bold",
                  all ? "text-gm-success" : "text-gm-text",
                )}
              >
                {all && <CheckIcon size={18} />}
                {all
                  ? "Every captain has created their team."
                  : `${String(created)} of ${String(teams.teams.length)} teams created`}
              </p>
              <ul aria-label="Teams" className="m-0 grid list-none gap-2 p-0">
                {teams.teams.map((t) => (
                  <li
                    key={t.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-gm border border-gm-border p-3"
                  >
                    <span
                      aria-hidden="true"
                      className="size-3 shrink-0 rounded-full"
                      style={{ background: `var(--gm-team-${String(t.color)})` }}
                    />
                    <span className="min-w-0 font-bold break-words">{t.name}</span>
                    <span className="text-sm text-gm-text-muted">
                      Captain {t.captain?.nickname ?? "none"}
                    </span>
                    <span
                      className={cx(
                        "ml-auto inline-flex items-center gap-1 text-sm font-bold",
                        t.named ? "text-gm-success" : "text-gm-text-muted",
                      )}
                    >
                      {t.named && <CheckIcon size={16} />}
                      {t.named ? "Created" : "Waiting"}
                    </span>
                    <DeleteTeam
                      name={t.name}
                      busy={busy}
                      onDelete={() => {
                        run({ action: "deleteTeam", teamId: t.id });
                      }}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Step>

        {/* One switch for the team phase (QA round G): asks once more either way. */}
        <Step title="3. Open teams">
          <SwitchRow
            label="Teams open"
            checked={!closed}
            disabled={busy}
            confirm={{ on: "Yes, open teams", off: "Yes, close teams" }}
            onChange={(on) => {
              run({ action: "phase", phase: on ? "team" : "individual" });
            }}
            hint={
              closed ? (
                <>
                  Turn on when the captains are ready: the leaderboard shows the teams, and
                  showdowns can start.
                  {!all &&
                    teams.teams.length > 0 &&
                    " Some captains are still creating their team."}
                </>
              ) : (
                <>
                  Teams are open.{" "}
                  <a
                    href={`/admin/${slug}/showdowns`}
                    className="font-bold text-gm-accent-ink underline underline-offset-4"
                  >
                    Go to Showdowns
                  </a>
                </>
              )
            }
          />
        </Step>
      </div>
    </Card>
  );
}

/** The host's page for one event: Start and End, players and their fix-ups, and tools (spec 07). */
/** One number on the dashboard. */
export function Controls({
  slug,
  name,
  games,
  initial,
  live = false,
  section = "dashboard",
  links = [],
  photosUrl = null,
  guestSheetUrl = null,
}: {
  slug: string;
  name: string;
  games: Game[];
  initial: View;
  /** Which section of Controls this page is (spec 33). */
  section?: SectionId;
  /** The event's shareable links, built on the server from the page's address. */
  links?: ShareLink[];
  /** The slideshow's Drive folder, for the TV section (spec 35); null when the event names none. */
  photosUrl?: string | null;
  /** The event's guest Sheet, for the Check-in section (spec 36); null when it has none. */
  guestSheetUrl?: string | null;
  /** Whether the event has teams or live games: shows the Showdown card (S11-AC1). */
  live?: boolean;
}) {
  const [view, setView] = useState(initial);
  const [jars, setJars] = useState<Jar[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsFailed, setStatsFailed] = useState(false);
  // The dashboard loads on its own, without holding up the other buttons (a read per play: never on a timer).
  const loadStats = () => {
    setLoadingStats(true);
    setStatsFailed(false);
    void fetch(`/api/admin/events/${slug}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "stats" } satisfies Action),
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as View | null;
        if (res.ok && body?.stats) setStats(body.stats);
        else setStatsFailed(true);
      })
      .catch(() => {
        setStatsFailed(true);
      })
      .finally(() => {
        setLoadingStats(false);
      });
  };
  const [drawings, setDrawings] = useState<Drawings | null>(null);
  const [photos, setPhotos] = useState<PhotoGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [playerSort, setPlayerSort] = useState<"score" | "name">("score");
  const [confirmText, setConfirmText] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const hydrated = useHydrated();
  const searchId = useId();

  // Host actions so far: a refresh asked for before one would undo it, so it's
  // dropped (S07-AC12). What didn't change keeps its identity, so nothing redraws.
  const actions = useRef(0);
  const refresh = useCallback(async () => {
    // A hidden tab doesn't refresh: every refresh reads each player (free-tier budget).
    if (document.hidden) return;
    const asked = actions.current;
    const res = await fetch(`/api/admin/events/${slug}`).catch(() => null);
    if (res?.ok) {
      const body = (await res.json()) as View;
      if (asked === actions.current) setView((prev) => keepSame(prev, body));
    }
    setNow(Date.now());
  }, [slug]);

  useEffect(() => {
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [refresh]);

  const run = (action: Action) => {
    actions.current += 1;
    setBusy(true);
    setError(null);
    void fetch(`/api/admin/events/${slug}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(action),
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as (View & { error?: string }) | null;
        if (res.ok && body) {
          setView((prev) => keepSame(prev, body));
          if (body.jars) setJars(body.jars);
          if (body.drawings) setDrawings(body.drawings);
          if (body.photos) setPhotos(body.photos);
        } else setError(body?.error ?? "That didn't work. Try again.");
      })
      .catch(() => {
        setError("We couldn't reach the server. Try again.");
      })
      .finally(() => {
        setBusy(false);
        setNow(Date.now());
      });
  };

  // The dashboard's guest count, from the check-in list (spec 33).
  const [guests, setGuests] = useState<{ here: number; total: number } | null>(null);
  useEffect(() => {
    if (section !== "dashboard") return;
    const load = () =>
      void guestsApi.list(slug, null).then((r) => {
        if (r.ok) setGuests({ here: r.data.here, total: r.data.total });
      });
    const first = setTimeout(load, 0);
    const t = setInterval(load, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [slug, section]);
  const guestsHere = guests ? `${String(guests.here)} of ${String(guests.total)}` : "…";

  const shown = view.players
    .filter((p) => p.nickname.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) =>
      playerSort === "score" && b.points !== a.points
        ? b.points - a.points
        : a.nickname.localeCompare(b.nickname, undefined, { sensitivity: "base" }),
    );

  const link = (...ids: ShareLink["id"][]) => links.filter((l) => ids.includes(l.id));
  const errorBox = error && (
    <p
      role="alert"
      className="m-0 rounded-gm border border-gm-danger bg-gm-surface px-3 py-2 text-sm font-bold text-gm-danger"
    >
      {error}
    </p>
  );
  // End the night, on the dashboard and the TV, Showdowns and End of night sections, saying
  // just what it does and that Reopen undoes it (QA round G, Khai: "I have no idea what
  // happens then").
  const statusCard = (
    <Card title="The night">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={view.status} />
          {view.status === "live" ? (
            <Confirm
              label="End the night"
              sure="Yes, end it"
              disabled={busy}
              onConfirm={() => {
                run({ action: "end" });
              }}
            />
          ) : (
            <Confirm
              label="Reopen"
              sure="Yes, reopen it"
              tone="primary"
              disabled={busy}
              onConfirm={() => {
                run({ action: "reopen" });
              }}
            />
          )}
        </div>
        {view.status === "live" ? (
          <div className="grid gap-2 text-sm text-pretty">
            <p className="m-0">
              <span className="font-bold">For the finale:</span> put the Leaderboard on the TV first
              to play the reveal (teams in third, second, then first), then end the night.
            </p>
            <p className="m-0 text-gm-text-muted">
              Ending puts <span className="font-bold text-gm-text">Champions!</span> on the TV with
              the winning team&apos;s dressed-up selfie, closes the solo games and joining, and ends
              a running showdown. Nothing is deleted: Reopen puts everything back.
            </p>
          </div>
        ) : (
          <p className="m-0 text-sm text-pretty text-gm-text-muted">
            The night has ended: the TV shows the Champions finale, and games and joining are
            closed. Reopen to carry on: scores, teams and photos are all still here.
          </p>
        )}
      </div>
    </Card>
  );
  const title = SECTIONS.find((x) => x.id === section)?.label ?? "Controls";

  return (
    <main className="mx-auto grid w-full max-w-3xl gap-4 px-4 py-6">
      <h1 className="m-0 text-2xl font-bold">{section === "dashboard" ? name : title}</h1>
      {errorBox}

      {section === "dashboard" && (
        <>
          <Card title="Tonight">
            <div className="grid gap-3">
              <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Players" value={String(view.players.length)} />
                <Stat label="Guests here" value={guestsHere} />
                <Stat label="Teams" value={String(view.teams?.teams.length ?? 0)} />
                <Stat
                  label="Team sign-up"
                  value={view.teams?.phase === "team" ? "Open" : "Closed"}
                />
              </dl>
              <LiveControls slug={slug} show="tv" />
            </div>
          </Card>
          <Card title="Links">
            <Links links={links} />
          </Card>
          {statusCard}
        </>
      )}

      {section === "tv" && (
        <>
          <Links links={link("tv", "photos")} />
          <LiveControls slug={slug} show="screens" photosUrl={photosUrl} />
          {statusCard}
        </>
      )}

      {section === "checkin" && (
        <>
          <Links links={link("checkin")} />
          <GuestsCard slug={slug} sheetUrl={guestSheetUrl} />
        </>
      )}

      {section === "players" && (
        <>
          <Links links={link("join", "leaderboard")} />
          <Card title={`Players (${String(view.players.length)})`}>
            <div className="grid gap-3">
              <label htmlFor={searchId} className="sr-only">
                Find a player
              </label>
              <input
                id={searchId}
                type="search"
                placeholder="Find a player"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                }}
                className={field}
              />
              <Segmented
                label="Sort by"
                value={playerSort}
                onChange={setPlayerSort}
                options={[
                  { value: "score", label: "Score" },
                  { value: "name", label: "Name" },
                ]}
              />
              {shown.length === 0 ? (
                <p className="m-0 text-gm-text-muted">
                  {view.players.length === 0 ? "No players yet." : "No one by that name."}
                </p>
              ) : (
                <ul aria-label="Players" className="m-0 grid list-none gap-2 p-0">
                  {shown.map((p) => (
                    <li key={p.id} className="overflow-hidden rounded-gm border border-gm-border">
                      <button
                        type="button"
                        aria-expanded={open === p.id}
                        onClick={() => {
                          setOpen(open === p.id ? null : p.id);
                        }}
                        className="flex min-h-12 w-full items-center justify-between gap-3 bg-gm-surface px-3 py-2 text-left"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-bold">{p.nickname}</span>
                          <span className="block text-xs text-gm-text-muted">
                            {/* After hydration only: the server's "now" isn't the browser's (QA, 2026-11-25). */}
                            Joined {hydrated ? ago(p.joinedAt, now) : ""}
                            {p.restarts > 0 && ` · started over ${String(p.restarts)}×`}
                          </span>
                        </span>
                        <span className="shrink-0 text-lg font-bold tabular-nums">{p.points}</span>
                      </button>
                      {open === p.id && (
                        <PlayerTools
                          player={p}
                          games={games}
                          teams={view.teams}
                          run={run}
                          busy={busy}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </>
      )}

      {section === "games" && (
        <>
          <SoloStatsCard stats={stats} busy={loadingStats} failed={statsFailed} load={loadStats} />
          {games.some((g) => g.type === "jar") && (
            <JarsCard jars={jars} titles={games} run={run} busy={busy} />
          )}
          {games.some((g) => g.type === "photo-challenge") && (
            <PhotosCard games={photos} run={run} busy={busy} />
          )}
          {games.some((g) => g.keepDrawings) && (
            <DrawingsCard drawings={drawings} run={run} busy={busy} />
          )}
          {!games.some(
            (g) => g.type === "jar" || g.type === "photo-challenge" || g.keepDrawings,
          ) && <p className="m-0 text-gm-text-muted">No other solo games need you tonight.</p>}
        </>
      )}

      {section === "teams" && (
        <>
          <Links links={link("join", "leaderboard")} />
          {view.teams ? (
            <>
              <TeamsCard
                slug={slug}
                teams={view.teams}
                players={view.players}
                run={run}
                busy={busy}
              />
              <TeamSelfiesCard slug={slug} />
            </>
          ) : (
            <p className="m-0 text-gm-text-muted">This event has no teams.</p>
          )}
          <Card title="Standings">
            <BoardSwitches board={view.board ?? { phones: true, tv: true }} run={run} busy={busy} />
          </Card>
        </>
      )}

      {section === "showdowns" && (
        <>
          <Links links={link("tv")} />
          {live ? (
            <LiveControls slug={slug} show="showdowns" />
          ) : (
            <p className="m-0 text-gm-text-muted">This event has no showdowns.</p>
          )}
          {statusCard}
        </>
      )}

      {section === "raffle" && (
        <>
          <Links links={link("tv")} />
          <LiveControls slug={slug} show="raffle" />
        </>
      )}

      {section === "end" && (
        <>
          {statusCard}
          <Card title="Tools">
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <AdminButton
                  tone="secondary"
                  disabled={busy}
                  onClick={() => {
                    run({ action: "rebuild" });
                  }}
                >
                  Rebuild points
                </AdminButton>
                <p className="m-0 text-sm text-pretty text-gm-text-muted">
                  Recounts everyone&apos;s points if totals look wrong.
                </p>
              </div>
              {view.status === "live" && (
                <form
                  className="grid gap-2 rounded-gm border border-gm-danger p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run({ action: "clear", confirm: confirmText });
                    setConfirmText("");
                  }}
                >
                  <p className="m-0 font-bold text-gm-danger">Clear test data</p>
                  <p className="m-0 text-sm text-pretty text-gm-text-muted">
                    Deletes every player, score, team, photo and the leaderboard, and undoes
                    check-ins and raffle tickets. The RSVP list stays. It can&apos;t be undone. Type
                    CLEAR to confirm.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <label className="sr-only" htmlFor={`${searchId}-clear`}>
                      Type CLEAR
                    </label>
                    <input
                      id={`${searchId}-clear`}
                      value={confirmText}
                      onChange={(e) => {
                        setConfirmText(e.target.value);
                      }}
                      className={`${field} w-40`}
                    />
                    <AdminButton
                      type="submit"
                      tone="danger"
                      disabled={busy || confirmText.trim() !== "CLEAR"}
                    >
                      Clear test data
                    </AdminButton>
                  </div>
                </form>
              )}
            </div>
          </Card>
        </>
      )}
    </main>
  );
}
