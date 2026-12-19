import type { GuestRepo } from "@/lib/guests";
import { AppError } from "@/lib/errors";
import type { LiveRepo } from "@/lib/live";
import { clearDrawings, type DrawingDeps } from "@/lib/drawings";
import { pointsFor, type EventConfig, type EventStatus } from "@/lib/events";
import {
  jarShare,
  photoShare,
  withRating,
  type JarState,
  type PhotoState,
  type PlayRepo,
} from "@/lib/games";
import type { AdminPlayer } from "@/lib/players";
import { awardPoints, rebuild, removeFromBoard, voidPoints } from "@/lib/points";
import {
  clearTeams,
  currentTeams,
  dropFromTeam,
  publishTeams,
  teamsView,
  type TeamDeps,
  type BoardVisibility,
  type TeamsSummary,
} from "@/lib/teams";

/** Everything teams need, plus the plays. `id` gives a fresh id for a manual award. */
export type AdminDeps = TeamDeps & {
  plays: PlayRepo;
  /** Kept drawings (ADR-032); left out where no test needs them. */
  drawings?: DrawingDeps;
  /** The live session store (spec 11), cleared with test data. */
  live?: LiveRepo;
  /** The guest list (spec 32): clearing test data undoes check-ins but keeps the RSVP list. */
  guests?: GuestRepo;
};

export type ControlsPlayer = AdminPlayer & { points: number; teamId: string | null };

export type ControlsView = {
  status: EventStatus;
  players: ControlsPlayer[];
  /** Phase, team size and teams, for events with teams (spec 03). */
  teams: TeamsSummary | null;
  /** Whether the standings show on phones and on the TV (S07-AC11). */
  board: BoardVisibility;
  /** Only when asked for: reading them costs a read per play (S17-AC3). */
  jars?: ControlsJar[];
  /** Only when asked for: a read per drawing (S18-AC8). */
  drawings?: ControlsDrawings;
  /** Only when asked for: a read per play (S20-AC4). */
  photos?: ControlsPhotoGame[];
  /** Only when asked for: a read per play (S33-AC18). */
  stats?: ControlsStats;
};

/** How the solo games are going, for Controls' Solo games dashboard (S33-AC18, QA F14). */
export type ControlsStats = {
  /** Players in the event, and how many have started a solo game. */
  players: number;
  playing: number;
  /** Runs started across every solo game, and plays with a score. */
  runs: number;
  scored: number;
  /** Every solo game, the most played first. */
  games: {
    gameId: string;
    title: string;
    /** Players who started it, runs started (replays count), players with a score. */
    players: number;
    runs: number;
    scored: number;
    /** The average and best score, and what the game is worth. */
    average: number;
    top: number;
    worth: number;
  }[];
};

/** A photo challenge's photos as Controls rates them: unrated first, then newest (S20-AC4). */
export type ControlsPhotoGame = {
  gameId: string;
  title: string;
  photos: {
    playerId: string;
    nickname: string;
    photoId: string;
    url: string;
    rating: number | null;
    /** Where it was backed up, once its file is deleted (ADR-012). */
    backup: string | null;
  }[];
};

/** Kept drawings as Controls shows them, newest first (S18-AC8). */
export type ControlsDrawings = {
  /** False when no Blob store is connected, so nothing is being kept. */
  keeping: boolean;
  list: { id: string; title: string; nickname: string; points: number; run: number; url: string }[];
};

/** A Guessing Jar as Controls shows it: how many guessed, the count if scored, the closest. */
export type ControlsJar = {
  gameId: string;
  title: string;
  guesses: number;
  actual: number | null;
  /** The real count from the event file, if the host set it ahead. */
  answer: number | null;
  /** Every guess, closest to the real count first (or to the answer, before it's scored). */
  ranked: { nickname: string; guess: number; off: number | null; points: number | null }[];
};

/** End the night and Reopen: there's no Start, a party is live from the outset (ADR-049). */
export const ACTIONS = ["end", "reopen"] as const;
export type StatusAction = (typeof ACTIONS)[number];

const NEXT: Record<StatusAction, { from: EventStatus; to: EventStatus }> = {
  end: { from: "live", to: "ended" },
  reopen: { from: "ended", to: "live" },
};

/** What Controls shows: the status, and every active player with their points (S07-AC3). */
export async function controlsView(
  deps: AdminDeps,
  event: EventConfig,
  /** The lists that cost a read per row, loaded only when asked for. */
  extra: { jars?: boolean; drawings?: boolean; photos?: boolean; stats?: boolean } = {},
): Promise<ControlsView> {
  // Points and teams come from the summaries: no read per player or team (ADR-031).
  const [status, players, published, board] = await Promise.all([
    deps.events.status(event.slug),
    deps.players.list(event.slug),
    teamsView(deps, event, null),
    deps.points.board.read(event.slug),
  ]);
  const { phase, maxTeamSize, teams: list, board: shown } = published;
  const teams: TeamsSummary | null =
    event.scoring === "individual" ? null : { phase, maxTeamSize, teams: list, board: shown };
  const pointsOf = new Map(board.players.map((r) => [r.id, r.points]));
  const teamOf = new Map(
    teams?.teams.flatMap((t) => t.members.map((m) => [m.id, t.id] as const)) ?? [],
  );
  return {
    status,
    players: players.map((p) => ({
      ...p,
      points: pointsOf.get(p.id) ?? 0,
      teamId: teamOf.get(p.id) ?? null,
    })),
    teams,
    board: shown,
    ...(extra.jars ? { jars: await jarResults(deps, event) } : {}),
    ...(extra.drawings ? { drawings: await drawingList(deps, event, players) } : {}),
    ...(extra.photos ? { photos: await photoResults(deps, event, players) } : {}),
    ...(extra.stats ? { stats: await soloStats(deps, event, players.length) } : {}),
  };
}

/**
 * The solo games dashboard: who's playing what, most played first. One read per play, so it loads only when asked (QA F14).
 */
export async function soloStats(
  deps: AdminDeps,
  event: EventConfig,
  playerCount: number,
): Promise<ControlsStats> {
  const solo = event.games.filter((g) => g.mode === "solo");
  const ids = new Set(solo.map((g) => g.id));
  const plays = (await deps.plays.all(event.slug)).filter((p) => ids.has(p.gameId));
  const games = solo
    .map((g) => {
      const mine = plays.filter((p) => p.gameId === g.id);
      const scored = mine.filter((p) => p.scored);
      const sum = scored.reduce((n, p) => n + p.best, 0);
      return {
        gameId: g.id,
        title: g.title,
        players: mine.length,
        runs: mine.reduce((n, p) => n + p.runs, 0),
        scored: scored.length,
        average: scored.length ? Math.round(sum / scored.length) : 0,
        top: Math.max(0, ...scored.map((p) => p.best)),
        worth: pointsFor(event, g),
      };
    })
    .sort((a, b) => b.players - a.players || b.runs - a.runs || a.title.localeCompare(b.title));
  return {
    players: playerCount,
    playing: new Set(plays.map((p) => p.playerId)).size,
    runs: games.reduce((n, g) => n + g.runs, 0),
    scored: games.reduce((n, g) => n + g.scored, 0),
    games,
  };
}

/** Start, End and Reopen, each only from the status it belongs to (S07-AC2). */
export async function changeStatus(deps: AdminDeps, event: EventConfig, action: StatusAction) {
  const { from, to } = NEXT[action];
  const now = await deps.events.status(event.slug);
  if (now !== from)
    throw new AppError(
      "CONFLICT",
      `The event is ${now}, so it can't ${action === "reopen" ? "reopen" : action}.`,
    );
  await deps.events.setStatus(event.slug, to);
  // The summary says when the event has ended, so the TV knows to show the finale (spec 31).
  if (event.scoring !== "individual") await publishTeams(deps, event);
}

async function findPlayer(
  deps: AdminDeps,
  event: EventConfig,
  playerId: string,
): Promise<AdminPlayer> {
  const player = (await deps.players.list(event.slug)).find((p) => p.id === playerId);
  if (!player) throw new AppError("NOT_FOUND", "That player isn't in this event.");
  return player;
}

/** Adds or takes away points with a reason (S07-AC4). */
export async function adjustPoints(
  deps: AdminDeps,
  event: EventConfig,
  playerId: string,
  points: number,
  reason: string,
) {
  if (!Number.isInteger(points) || points === 0)
    throw new AppError("BAD_REQUEST", "Enter a whole number of points, more or less than 0.");
  const player = await findPlayer(deps, event, playerId);
  await awardPoints(deps.points, event.slug, player, {
    id: `manual_${deps.id()}`,
    points,
    reason: reason.trim() || (points > 0 ? "Bonus from the host" : "Taken away by the host"),
    source: { kind: "manual", id: "controls" },
    createdBy: "admin",
  });
}

/** Lets the player's phone start over once more (S07-AC5). */
export async function giveRestart(deps: AdminDeps, event: EventConfig, playerId: string) {
  const player = await findPlayer(deps, event, playerId);
  await deps.players.grantRestart(event.slug, player.deviceUid);
}

/** Deletes their play of a game and voids the points it gave, so a fresh run can't double up (S07-AC6). */
export async function resetGame(
  deps: AdminDeps,
  event: EventConfig,
  playerId: string,
  gameId: string,
) {
  const player = await findPlayer(deps, event, playerId);
  if (!event.games.some((g) => g.id === gameId))
    throw new AppError("NOT_FOUND", "We couldn't find that game.");
  await deps.plays.remove(event.slug, gameId, playerId);
  const entries = await deps.points.points.entries(event.slug);
  const voided = new Set(entries.flatMap((e) => (e.voids ? [e.voids] : [])));
  for (const e of entries)
    if (
      e.kind === "award" &&
      e.to.id === playerId &&
      e.source.kind === "game" &&
      e.source.id === gameId &&
      !voided.has(e.id)
    )
      await voidPoints(deps.points, event.slug, e.id, "Game reset by the host", () => player);
}

/** Takes the player off the event and the leaderboard (S07-AC7). */
export async function removePlayer(deps: AdminDeps, event: EventConfig, playerId: string) {
  await findPlayer(deps, event, playerId);
  await deps.players.remove(event.slug, playerId);
  await removeFromBoard(deps.points, event.slug, playerId);
  await dropFromTeam(deps, event, playerId);
}

/** Bans the player's phone and removes them (S07-AC7). */
export async function banPlayer(deps: AdminDeps, event: EventConfig, playerId: string) {
  const player = await findPlayer(deps, event, playerId);
  await deps.players.ban(event.slug, player.deviceUid);
  await removeFromBoard(deps.points, event.slug, playerId);
  await dropFromTeam(deps, event, playerId);
}

/** Spec 04's rebuild, over the event's active players, teams and plays (S07-AC8, S03-AC5). */
export async function rebuildPoints(deps: AdminDeps, event: EventConfig) {
  const [players, plays, teams] = await Promise.all([
    deps.players.list(event.slug),
    deps.plays.all(event.slug),
    event.scoring === "individual" ? Promise.resolve(null) : currentTeams(deps, event),
  ]);
  const ids = new Set(players.map((p) => p.id));
  const teamIds = new Set(teams?.teams.map((t) => t.id) ?? []);
  const game = (gameId: string) => event.games.find((g) => g.id === gameId);
  await rebuild(
    deps.points,
    event.slug,
    players,
    plays.flatMap((p) => {
      const g = game(p.gameId);
      const team = g?.phase === "team";
      if (!(team ? teamIds : ids).has(p.playerId)) return [];
      return [{ ...p, title: g?.title ?? p.gameId, team }];
    }),
    teams?.teams.map((t) => ({ id: t.id, name: t.name, color: t.color })) ?? [],
  );
}

export const CLEAR_CONFIRM = "CLEAR";

/** Deletes everything players made, while live and after typing CLEAR (S07-AC9, ADR-049). */
export async function clearTestData(deps: AdminDeps, event: EventConfig, confirm: string) {
  if ((await deps.events.status(event.slug)) === "ended")
    throw new AppError("CONFLICT", "Test data can't be cleared once the night has ended.");
  if (confirm.trim() !== CLEAR_CONFIRM)
    throw new AppError("BAD_REQUEST", `Type ${CLEAR_CONFIRM} to confirm.`);
  // Photo files first: their URLs live in the plays (S20-AC5).
  await clearPhotoFiles(deps, event);
  await clearSelfieFiles(deps, event);
  await Promise.all([
    deps.players.clear(event.slug),
    deps.plays.clear(event.slug),
    deps.points.points.clear(event.slug),
    deps.points.board.clear(event.slug),
  ]);
  await clearTeams(deps, event);
  if (deps.drawings) await clearDrawings(deps.drawings, event.slug);
  // A live game and the who's-up rotation are test data too (spec 11).
  if (deps.live) await deps.live.clear(event.slug);
  // Raffle tickets come from check-ins: undo them and drop walk-ins, keeping the
  // RSVP list itself (S07-AC13).
  if (deps.guests)
    await deps.guests.update(event.slug, (list) => ({
      ...list,
      guests: list.guests
        .filter((g) => g.source === "list")
        .map((g) => ({ ...g, checkedIn: false, checkedInAt: null, extra: 0, won: 0 })),
    }));
}

/** The kept drawings, with each player's name and game title (S18-AC8). */
async function drawingList(
  deps: AdminDeps,
  event: EventConfig,
  players: AdminPlayer[],
): Promise<ControlsDrawings> {
  if (!deps.drawings) return { keeping: false, list: [] };
  const nickname = new Map(players.map((p) => [p.id, p.nickname]));
  const title = new Map(event.games.map((g) => [g.id, g.title]));
  const all = await deps.drawings.drawings.list(event.slug);
  return {
    keeping: deps.drawings.files !== null,
    list: all.map((d) => ({
      id: d.id,
      title: title.get(d.gameId) ?? d.gameId,
      nickname: nickname.get(d.playerId) ?? "Someone who left",
      points: d.points,
      run: d.run,
      url: d.url,
    })),
  };
}

const isJar = (event: EventConfig, gameId: string) =>
  event.games.find((g) => g.id === gameId && g.type === "jar");

/** Every jar's guesses, closest first: to the real count once scored, else to the answer (S17-AC3). */
export async function jarResults(deps: AdminDeps, event: EventConfig): Promise<ControlsJar[]> {
  const jars = event.games.filter((g) => g.type === "jar");
  if (jars.length === 0) return [];
  const [plays, players] = await Promise.all([
    deps.plays.all(event.slug),
    deps.players.list(event.slug),
  ]);
  const nickname = new Map(players.map((p) => [p.id, p.nickname]));
  return jars.map((g) => {
    const guesses = plays.flatMap((p) => {
      const s = p.state as JarState;
      const name = nickname.get(p.playerId);
      return p.gameId === g.id && s.guess !== null && name
        ? [{ nickname: name, guess: s.guess, points: s.points, actual: s.actual }]
        : [];
    });
    const actual = guesses.find((x) => x.actual !== null)?.actual ?? null;
    const answer = (g.content as { answer?: number }).answer ?? null;
    const against = actual ?? answer;
    const ranked = guesses
      .map(({ nickname: n, guess, points }) => ({
        nickname: n,
        guess,
        off: against === null ? null : Math.abs(guess - against),
        points,
      }))
      .sort((a, b) =>
        a.off === null || b.off === null
          ? a.guess - b.guess
          : a.off - b.off || a.nickname.localeCompare(b.nickname),
      );
    return { gameId: g.id, title: g.title, guesses: guesses.length, actual, answer, ranked };
  });
}

/**
 * The host enters the jar's real count: each guess earns points by how close
 * it is, through the ledger, and the phones see their result. Scoring again
 * voids the earlier jar points first (S17-AC3).
 */
export async function scoreJar(
  deps: AdminDeps,
  event: EventConfig,
  gameId: string,
  actual: number,
) {
  const game = isJar(event, gameId);
  if (!game) throw new AppError("NOT_FOUND", "We couldn't find that jar.");
  if (!Number.isInteger(actual) || actual < 0 || actual > 1_000_000)
    throw new AppError("BAD_REQUEST", "Enter the real count as a whole number.");
  const points = pointsFor(event, game);
  const [plays, players, entries] = await Promise.all([
    deps.plays.all(event.slug),
    deps.players.list(event.slug),
    deps.points.points.entries(event.slug),
  ]);
  const voided = new Set(entries.flatMap((e) => (e.voids ? [e.voids] : [])));
  for (const play of plays) {
    const state = play.state as JarState;
    const player = players.find((p) => p.id === play.playerId);
    if (play.gameId !== gameId || state.guess === null || !player) continue;
    for (const e of entries)
      if (
        e.kind === "award" &&
        e.to.id === player.id &&
        e.source.kind === "game" &&
        e.source.id === gameId &&
        !voided.has(e.id)
      )
        await voidPoints(deps.points, event.slug, e.id, "Jar scored again", () => player);
    const earned = Math.round(points * jarShare(state.guess, actual));
    await deps.plays.update(event.slug, gameId, player.id, (cur) =>
      cur
        ? { ...cur, state: { ...state, actual, points: earned }, points: earned, best: earned }
        : null,
    );
    if (earned > 0)
      await awardPoints(deps.points, event.slug, player, {
        id: `jar_${deps.id()}`,
        points: earned,
        reason: game.title,
        source: { kind: "game", id: gameId },
        createdBy: "admin",
      });
  }
}

const photoGames = (event: EventConfig) => event.games.filter((g) => g.type === "photo-challenge");

/** Team selfies' files, before their teams go (S31-AC5). */
async function clearSelfieFiles(deps: AdminDeps, event: EventConfig) {
  const files = deps.files ?? deps.drawings?.files;
  if (!files) return;
  const urls = (await deps.teams.list(event.slug)).flatMap((t) =>
    t.selfie && !t.selfie.archived ? [t.selfie.url] : [],
  );
  if (urls.length > 0) await files.remove(urls).catch(() => undefined);
}

async function clearPhotoFiles(deps: AdminDeps, event: EventConfig) {
  const files = deps.drawings?.files;
  if (!files || photoGames(event).length === 0) return;
  const ids = new Set(photoGames(event).map((g) => g.id));
  const plays = await deps.plays.all(event.slug);
  const urls = plays.flatMap((p) =>
    ids.has(p.gameId) ? (p.state as PhotoState).photos.map((x) => x.url) : [],
  );
  if (urls.length > 0) await files.remove(urls).catch(() => undefined);
}

/** Every photo challenge's photos, unrated first, then newest (S20-AC4). */
export async function photoResults(
  deps: AdminDeps,
  event: EventConfig,
  players?: AdminPlayer[],
): Promise<ControlsPhotoGame[]> {
  const games = photoGames(event);
  if (games.length === 0) return [];
  const [plays, list] = await Promise.all([
    deps.plays.all(event.slug),
    players ? Promise.resolve(players) : deps.players.list(event.slug),
  ]);
  const nickname = new Map(list.map((p) => [p.id, p.nickname]));
  return games.map((g) => ({
    gameId: g.id,
    title: g.title,
    photos: plays
      .filter((p) => p.gameId === g.id)
      .flatMap((p) =>
        (p.state as PhotoState).photos.map((x) => ({
          playerId: p.playerId,
          nickname: nickname.get(p.playerId) ?? "Someone who left",
          photoId: x.id,
          url: x.url,
          rating: x.rating,
          at: x.at,
          backup: x.archived?.backup ?? null,
        })),
      )
      .sort((a, b) => Number(a.rating !== null) - Number(b.rating !== null) || b.at - a.at)
      .map((x) => ({
        playerId: x.playerId,
        nickname: x.nickname,
        photoId: x.photoId,
        url: x.url,
        rating: x.rating,
        backup: x.backup,
      })),
  }));
}

/**
 * The host rates a photo from 0 to 100 (S20-AC4). The player's best rating
 * sets their points for the game; a change voids the old award and awards
 * the new one through the ledger.
 */
export async function ratePhoto(
  deps: AdminDeps,
  event: EventConfig,
  body: { gameId: string; playerId: string; photoId: string; rating: number },
) {
  const game = photoGames(event).find((g) => g.id === body.gameId);
  if (!game) throw new AppError("NOT_FOUND", "We couldn't find that photo game.");
  if (!Number.isInteger(body.rating) || body.rating < 0 || body.rating > 100)
    throw new AppError("BAD_REQUEST", "Rate from 0 to 100.");
  const [play, players] = await Promise.all([
    deps.plays.get(event.slug, game.id, body.playerId),
    deps.players.list(event.slug),
  ]);
  const player = players.find((p) => p.id === body.playerId);
  const state = play?.state as PhotoState | undefined;
  if (!play || !state || !player || !state.photos.some((p) => p.id === body.photoId))
    throw new AppError("NOT_FOUND", "We couldn't find that photo.");
  const points = pointsFor(event, game);
  const next = withRating(state, body.photoId, body.rating);
  const earned = Math.round(points * photoShare(next));
  const before = play.best;
  await deps.plays.update(event.slug, game.id, player.id, (cur) =>
    cur
      ? { ...cur, state: next, points: earned, best: earned, scored: earned > 0 || cur.scored }
      : null,
  );
  if (earned === before) return;
  const entries = await deps.points.points.entries(event.slug);
  const voided = new Set(entries.flatMap((e) => (e.voids ? [e.voids] : [])));
  for (const e of entries)
    if (
      e.kind === "award" &&
      e.to.id === player.id &&
      e.source.kind === "game" &&
      e.source.id === game.id &&
      !voided.has(e.id)
    )
      await voidPoints(deps.points, event.slug, e.id, "Photo rated again", () => player);
  if (earned > 0)
    await awardPoints(deps.points, event.slug, player, {
      id: `photo_${deps.id()}`,
      points: earned,
      reason: game.title,
      source: { kind: "game", id: game.id },
      createdBy: "admin",
    });
}
