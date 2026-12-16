"use client";

import { useCallback, useEffect, useId, useState } from "react";
import type { EventStatus } from "@/lib/events";
import { TeamSelfiesCard } from "./team-selfies";
import { LiveControls } from "@/components/live/live-controls";
import { useHydrated } from "@/components/motion";
import { MAX_TEAMS } from "@/lib/teams";
import { GuestsCard } from "./guests-card";
import { Links, type ShareLink } from "./link-card";
import { SECTIONS, type SectionId } from "@/lib/admin";
import { guestsApi } from "@/lib/guests";
import { AdminButton, Card, field, StatusBadge } from "./ui";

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
  color: number;
  captain: { id: string; nickname: string } | null;
  members: { id: string; nickname: string }[];
  room: number;
};
type Teams = { phase: "individual" | "team"; maxTeamSize: number; teams: Team[] };
type Donation = { id: string; from: string; team: string; points: number; voided: boolean };
type View = {
  status: EventStatus;
  players: Player[];
  teams: Teams | null;
  /** Missing from a server that predates the switches: shown. */
  board?: { phones: boolean; tv: boolean };
  donations?: Donation[];
  jars?: Jar[];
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
  closest: { nickname: string; guess: number; points: number | null }[];
};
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
  | { action: "donations" }
  | { action: "voidDonation"; donationId: string }
  | { action: "board"; phones?: boolean; tv?: boolean }
  | { action: "jars" }
  | { action: "drawings" }
  | { action: "photos" }
  | { action: "ratePhoto"; gameId: string; playerId: string; photoId: string; rating: number }
  | { action: "scoreJar"; gameId: string; actual: number };

/** Each refresh reads every player, so once a minute (free-tier budget); actions refresh at once. */
const REFRESH_MS = 60_000;

function ago(ms: number, now: number) {
  const mins = Math.round((now - ms) / 60_000);
  if (ms === 0 || mins < 1) return "just now";
  return mins < 60 ? `${String(mins)} min ago` : `${String(Math.round(mins / 60))} h ago`;
}

/** Donations to teams, loaded on request (each costs a read); the host can void one (S03-AC6). */
function DonationsCard({
  donations,
  run,
  busy,
}: {
  donations: Donation[] | null;
  run: (action: Action) => void;
  busy: boolean;
}) {
  return (
    <Card title={donations ? `Donations (${String(donations.length)})` : "Donations"}>
      <div className="grid gap-3">
        <div>
          <AdminButton
            tone="secondary"
            disabled={busy}
            onClick={() => {
              run({ action: "donations" });
            }}
          >
            {donations ? "Refresh donations" : "Show donations"}
          </AdminButton>
        </div>
        {donations?.length === 0 && (
          <p className="m-0 text-sm text-pretty text-gm-text-muted">
            Nobody has given points to a team yet.
          </p>
        )}
        {donations && donations.length > 0 && (
          <ul aria-label="Donations" className="m-0 grid list-none gap-2 p-0">
            {donations.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-gm-border pt-2"
              >
                <span className={d.voided ? "text-gm-text-muted line-through" : ""}>
                  <strong>{d.from}</strong> gave {d.points} to <strong>{d.team}</strong>
                </span>
                {d.voided ? (
                  <span className="text-sm text-gm-text-muted">Voided</span>
                ) : (
                  <Confirm
                    label="Void"
                    sure="Yes, void it"
                    disabled={busy}
                    onConfirm={() => {
                      run({ action: "voidDonation", donationId: d.id });
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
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
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gm-border pt-3">
      <p className="m-0 font-bold">
        {label}:{" "}
        <span className={board[where] ? "" : "text-gm-danger"}>
          {board[where] ? "Shown" : "Hidden"}
        </span>
      </p>
      <AdminButton
        tone="secondary"
        disabled={busy}
        aria-pressed={!board[where]}
        onClick={() => {
          run({ action: "board", [where]: !board[where] });
        }}
      >
        {board[where]
          ? `Hide on ${where === "tv" ? "the TV" : "phones"}`
          : `Show on ${where === "tv" ? "the TV" : "phones"}`}
      </AdminButton>
    </div>
  );
  return (
    <div className="mt-3 grid gap-3">
      {row("phones", "Leaderboard on phones")}
      {row("tv", "Leaderboard on the TV")}
    </div>
  );
}

/**
 * Guessing Jars: load the guesses (each costs a read), enter the real count
 * and score it; the closest guesses show after (S17-AC3).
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
          const count = Number(counts[j.gameId] ?? "");
          const ready = (counts[j.gameId] ?? "") !== "" && Number.isInteger(count);
          return (
            <section
              key={j.gameId}
              aria-label={j.title}
              className="grid gap-3 border-t border-gm-border pt-3"
            >
              <p className="m-0 font-bold">
                {titles.find((t) => t.id === j.gameId)?.title ?? j.title}: {j.guesses} guesses
                {j.actual !== null && ` · scored with ${String(j.actual)}`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`count-${j.gameId}`}>
                  Real count
                </label>
                <input
                  id={`count-${j.gameId}`}
                  inputMode="numeric"
                  placeholder="Real count"
                  value={counts[j.gameId] ?? ""}
                  onChange={(e) => {
                    setCounts((c) => ({ ...c, [j.gameId]: e.target.value.replace(/\D/g, "") }));
                  }}
                  className={`${field} max-w-40`}
                />
                <Confirm
                  label={j.actual === null ? "Release the scores" : "Release them again"}
                  sure={`Yes, the jar has ${String(count)}`}
                  tone="primary"
                  disabled={busy || !ready}
                  onConfirm={() => {
                    run({ action: "scoreJar", gameId: j.gameId, actual: count });
                  }}
                />
              </div>
              {j.closest.length > 0 && j.actual !== null && (
                <ol aria-label={`Closest guesses for ${j.title}`} className="m-0 grid gap-1 pl-5">
                  {j.closest.map((g) => (
                    <li key={g.nickname}>
                      <strong>{g.nickname}</strong> guessed {g.guess} · {g.points ?? 0} points
                    </li>
                  ))}
                </ol>
              )}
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
  return (
    <Card title="Drawings">
      <div className="grid gap-4">
        <div>
          <AdminButton
            tone="secondary"
            disabled={busy}
            onClick={() => {
              run({ action: "drawings" });
            }}
          >
            {drawings ? "Refresh drawings" : "Show drawings"}
          </AdminButton>
        </div>
        {drawings && !drawings.keeping && (
          <p className="m-0 font-bold" role="status">
            No Blob store is connected, so drawings aren&apos;t being kept. Connect one in Vercel
            (docs/setup/README.md).
          </p>
        )}
        {drawings?.keeping && drawings.list.length === 0 && <p className="m-0">No drawings yet.</p>}
        {drawings && drawings.list.length > 0 && (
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
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? "");
  const amount = Number(points);
  return (
    <div className="grid gap-4 border-t border-gm-border bg-gm-bg p-3">
      <form
        className="grid gap-2 sm:grid-cols-[8rem_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          run({ action: "adjust", playerId: player.id, points: amount, reason });
          setPoints("");
          setReason("");
        }}
      >
        <label className="sr-only" htmlFor={`${id}-pts`}>
          Points to add (negative to take away)
        </label>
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
        <label className="sr-only" htmlFor={`${id}-why`}>
          Reason
        </label>
        <input
          id={`${id}-why`}
          placeholder="Reason, like Best costume"
          maxLength={120}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
          }}
          className={field}
        />
        <AdminButton type="submit" disabled={busy || !Number.isInteger(amount) || amount === 0}>
          Change points
        </AdminButton>
      </form>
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
        <label className="sr-only" htmlFor={`${id}-game`}>
          Game to reset
        </label>
        <select
          id={`${id}-game`}
          value={gameId}
          onChange={(e) => {
            setGameId(e.target.value);
          }}
          className={`${field} w-auto`}
        >
          {games.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
        <Confirm
          label="Reset game"
          sure="Reset it"
          disabled={busy || !gameId}
          onConfirm={() => {
            run({ action: "reset", playerId: player.id, gameId });
          }}
        />
        {/* Where Make captain was, so it's plain it worked and nothing slides under the finger (QA, 2026-11-25). */}
        {leads && (
          <span
            role="status"
            className="inline-flex min-h-11 items-center rounded-gm bg-gm-surface-raised px-3 text-sm font-bold"
          >
            Captain of {leads.name}
          </span>
        )}
        {teams && !player.teamId && (
          <AdminButton
            tone="secondary"
            disabled={busy || teams.teams.length >= MAX_TEAMS}
            onClick={() => {
              run({ action: "captain", playerId: player.id });
            }}
          >
            {teams.teams.length >= MAX_TEAMS
              ? `${String(MAX_TEAMS)} teams is the most`
              : "Make captain"}
          </AdminButton>
        )}
        {teams && others.length > 0 && (
          <span className="inline-flex flex-wrap gap-2">
            <label className="sr-only" htmlFor={`${id}-team`}>
              Team to move to
            </label>
            <select
              id={`${id}-team`}
              value={moveTo}
              onChange={(e) => {
                setMoveTo(e.target.value);
              }}
              className={`${field} w-auto`}
            >
              {others.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <AdminButton
              tone="secondary"
              disabled={busy || !moveTo}
              onClick={() => {
                run({ action: "moveTeam", playerId: player.id, teamId: moveTo });
              }}
            >
              Move to team
            </AdminButton>
          </span>
        )}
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
  );
}

function TeamsCard({
  teams,
  players,
  run,
  busy,
}: {
  teams: Teams;
  players: number;
  run: (a: Action) => void;
  busy: boolean;
}) {
  const sizeId = useId();
  const [size, setSize] = useState(String(teams.maxTeamSize));
  const suggested = Math.max(1, Math.ceil(players / Math.max(1, teams.teams.length)));
  return (
    <Card title={`Teams (${String(teams.teams.length)})`}>
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-bold">
            Phase: {teams.phase === "team" ? "Team" : "Individual"}
          </span>
          {teams.phase === "individual" ? (
            <Confirm
              label="Start the team phase"
              sure="Yes, start teams"
              tone="primary"
              disabled={busy}
              onConfirm={() => {
                run({ action: "phase", phase: "team" });
              }}
            />
          ) : (
            // Not primary: it's the button Khai almost never wants (QA, 2026-11-25).
            <Confirm
              label="Back to individual"
              sure="Yes, go back"
              tone="secondary"
              disabled={busy}
              onConfirm={() => {
                run({ action: "phase", phase: "individual" });
              }}
            />
          )}
        </div>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run({ action: "teamSize", size: Number(size) });
          }}
        >
          <label htmlFor={sizeId} className="grid gap-1 text-sm font-bold">
            Max team size
            <input
              id={sizeId}
              inputMode="numeric"
              value={size}
              onChange={(e) => {
                setSize(e.target.value);
              }}
              className={`${field} w-24`}
            />
          </label>
          <AdminButton type="submit" tone="secondary" disabled={busy || !/^[0-9]+$/.test(size)}>
            Save size
          </AdminButton>
          <span className="text-sm text-gm-text-muted">
            Suggested: {suggested} ({players} players ÷ {teams.teams.length || 1} teams)
          </span>
        </form>
        {teams.teams.length === 0 ? (
          <p className="m-0 text-sm text-pretty text-gm-text-muted">
            No teams yet. Open a player below and tap Make captain.
          </p>
        ) : (
          <ul aria-label="Teams" className="m-0 grid list-none gap-2 p-0">
            {teams.teams.map((t) => (
              <li key={t.id} className="grid gap-2 rounded-gm border border-gm-border p-3">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-3 rounded-full"
                    style={{ background: `var(--gm-team-${String(t.color)})` }}
                  />
                  <span className="font-bold">{t.name}</span>
                  <span className="ml-auto text-sm text-gm-text-muted">
                    {t.members.length} / {teams.maxTeamSize}
                  </span>
                </div>
                <p className="m-0 text-sm text-pretty text-gm-text-muted">
                  {t.members.map((m) => m.nickname).join(", ") || "No members"}
                </p>
                {t.members.length > 1 && (
                  <label className="flex flex-wrap items-center gap-2 text-sm">
                    Captain
                    <select
                      value={t.captain?.id ?? ""}
                      disabled={busy}
                      onChange={(e) => {
                        run({ action: "setCaptain", teamId: t.id, playerId: e.target.value });
                      }}
                      className={`${field} w-auto`}
                    >
                      {!t.captain && <option value="">Pick a captain</option>}
                      {t.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nickname}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

/** The host's page for one event: Start and End, players and their fix-ups, and tools (spec 07). */
/** One number on the dashboard. */
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5 rounded-gm bg-gm-bg p-3">
      <dt className="text-xs font-bold text-gm-text-muted">{label}</dt>
      <dd className="m-0 text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

export function Controls({
  slug,
  name,
  games,
  initial,
  live = false,
  section = "dashboard",
  links = [],
}: {
  slug: string;
  name: string;
  games: Game[];
  initial: View;
  /** Which section of Controls this page is (spec 33). */
  section?: SectionId;
  /** The event's shareable links, built on the server from the page's address. */
  links?: ShareLink[];
  /** Whether the event has teams or live games: shows the Showdown card and Who's played (S11-AC1, S24-AC2). */
  live?: boolean;
}) {
  const [view, setView] = useState(initial);
  const [donations, setDonations] = useState<Donation[] | null>(null);
  const [jars, setJars] = useState<Jar[] | null>(null);
  const [drawings, setDrawings] = useState<Drawings | null>(null);
  const [photos, setPhotos] = useState<PhotoGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const hydrated = useHydrated();
  const searchId = useId();

  const refresh = useCallback(async () => {
    // A hidden tab doesn't refresh: every refresh reads each player (free-tier budget).
    if (document.hidden) return;
    const res = await fetch(`/api/admin/events/${slug}`).catch(() => null);
    if (res?.ok) setView((await res.json()) as View);
    setNow(Date.now());
  }, [slug]);

  useEffect(() => {
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [refresh]);

  const run = (action: Action) => {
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
          setView(body);
          if (body.donations) setDonations(body.donations);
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

  const shown = view.players.filter((p) =>
    p.nickname.toLowerCase().includes(search.trim().toLowerCase()),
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
  const statusCard = (
    <Card title="The night">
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
        <p className="m-0 text-sm text-pretty text-gm-text-muted">
          {view.status === "live"
            ? "Games are open. Ending closes them and puts the champions on the TV."
            : "Games are closed and the final standings show."}
        </p>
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
                <Stat label="Phase" value={view.teams?.phase === "team" ? "Team" : "Individual"} />
              </dl>
              {live && <LiveControls slug={slug} show="tv" />}
            </div>
          </Card>
          <Card title="Links">
            <Links links={links} />
          </Card>
          {statusCard}
        </>
      )}

      {section === "checkin" && (
        <>
          <Links links={link("checkin")} />
          <GuestsCard slug={slug} />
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
          ) && <p className="m-0 text-gm-text-muted">No solo games need you tonight.</p>}
        </>
      )}

      {section === "teams" && (
        <>
          <Links links={link("join", "leaderboard")} />
          {view.teams ? (
            <>
              <TeamsCard teams={view.teams} players={view.players.length} run={run} busy={busy} />
              <TeamSelfiesCard slug={slug} />
              <DonationsCard donations={donations} run={run} busy={busy} />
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
                    Deletes every player, score and the leaderboard for this event. It can&apos;t be
                    undone. Type CLEAR to confirm.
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
