import { earnedEntries, ticketsOf, type Guest } from "./model";

/**
 * The raffle (spec 32, ADR-047): names flip on the TV; Stop draws a ticket on
 * the server, each equally likely, and the names ease onto the winner by
 * `landsAt`. Claimed uses up that ticket; Not here skips the guest for the
 * rest of this raffle and draws again.
 */

export type RaffleStatus = "idle" | "flipping" | "stopped";

export type RaffleState = {
  /** One prize: kept through Not here, new after Claimed. */
  raffleId: string;
  /** One flip and stop: every step carries it, so a repeat does nothing (S32-AC11). */
  drawId: string;
  status: RaffleStatus;
  startedAt: number | null;
  landsAt: number | null;
  winner: { guestId: string; name: string } | null;
  /** Guests skipped as Not here in this raffle. */
  skipped: string[];
  /** Up to FLIP_NAMES names for the TV to flip through, drawn at Start. */
  names: string[];
  /** Earned entries used up by Claimed, per player (S34-AC3). */
  playerWins?: Record<string, number>;
  /** Who won the last prize: they sit out the next one, unless nobody else is left (S32-AC16). */
  lastWinner?: string;
  /** Prizes claimed tonight, per entrant id: MAX_WINS and they're out (S32-AC17). */
  wins?: Record<string, number>;
};

export type RaffleStep = "start" | "stop" | "claim" | "notHere";

/**
 * Nobody wins more than this many prizes in a night, however many entries
 * they have (Khai, 2026-12-18).
 */
export const MAX_WINS = 2;

/** How long the names take to ease onto the winner after Stop. */
export const LAND_MS = 3500;
/** Names the TV flips through: enough to look random, small enough to poll. */
export const FLIP_NAMES = 60;

/** A uniform whole number from 0 to n − 1 (on the server, `crypto.randomInt`). */
export type RandomInt = (n: number) => number;

/**
 * One name in the draw with its entries (spec 34): a checked-in guest's
 * tickets under their RSVP name, or a player's earned entries under their
 * nickname (id `p:` + player id).
 */
export type Entrant = { id: string; name: string; tickets: number };

/** Each guest's tickets as entrants. */
export const guestEntrants = (guests: readonly Guest[]): Entrant[] =>
  guests.map((g) => ({ id: g.id, name: g.name, tickets: ticketsOf(g) }));

/** Each player's earned entries left, as entrants (S34-AC1, AC3). */
export const playerEntrants = (
  players: readonly { id: string; nickname: string; points: number }[],
  wins: Readonly<Record<string, number>> = {},
): Entrant[] =>
  players.map((p) => ({
    id: `${PLAYER}${p.id}`,
    name: p.nickname,
    tickets: Math.max(0, earnedEntries(p.points) - (wins[p.id] ?? 0)),
  }));

/** The prefix that marks a player's entry, so a guest's id can never clash with it. */
export const PLAYER = "p:";

/**
 * Draws one entry from everyone not skipped, each equally likely (S32-AC8,
 * S34-AC2): three entries are three times as likely to win as one.
 */
export function drawTicket(
  entrants: readonly Entrant[],
  skipped: readonly string[],
  randomInt: RandomInt,
): Entrant | null {
  const skip = new Set(skipped);
  const entries = entrants.filter((e) => !skip.has(e.id) && e.tickets > 0);
  const total = entries.reduce((n, e) => n + e.tickets, 0);
  if (total === 0) return null;
  let pick = randomInt(total);
  for (const e of entries) {
    if (pick < e.tickets) return e;
    pick -= e.tickets;
  }
  return null;
}

/** The names to flip: everyone in the draw once, shuffled, at most FLIP_NAMES (S32-AC13). */
export function flipNames(
  entrants: readonly Entrant[],
  skipped: readonly string[],
  randomInt: RandomInt,
): string[] {
  const skip = new Set(skipped);
  const names = entrants.filter((e) => !skip.has(e.id) && e.tickets > 0).map((e) => e.name);
  for (let i = names.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [names[i], names[j]] = [names[j] as string, names[i] as string];
  }
  return names.slice(0, FLIP_NAMES);
}

/** People and entries in the draw, leaving out anyone skipped. */
export function entrantPool(entrants: readonly Entrant[], skipped: readonly string[] = []) {
  const skip = new Set(skipped);
  const inDraw = entrants.filter((e) => !skip.has(e.id) && e.tickets > 0);
  return { people: inDraw.length, tickets: inDraw.reduce((n, e) => n + e.tickets, 0) };
}

export type RaffleCtx = { now: number; id: () => string; randomInt: RandomInt };

export type RaffleOutcome =
  | {
      ok: true;
      raffle: RaffleState;
      /** Claimed: the guest whose ticket is used up. */
      claim?: string;
      /** Said to the host when the draw couldn't go on. */
      notice?: string;
    }
  | { ok: false; message: string };

const NOBODY = "Nobody left to draw.";

/**
 * Who's out of this draw: those skipped as Not here, anyone who has won
 * MAX_WINS prizes tonight (S32-AC17), plus the last prize's winner, so nobody
 * wins twice in a row (Khai, 2026-12-17). The last winner comes back in only
 * when nobody else is left to draw (S32-AC16).
 */
function outOfDraw(
  r: Pick<RaffleState, "skipped" | "lastWinner" | "wins">,
  entrants: readonly Entrant[],
  randomInt: RandomInt,
): string[] {
  const maxed = Object.entries(r.wins ?? {})
    .filter(([, n]) => n >= MAX_WINS)
    .map(([id]) => id);
  const base = [...r.skipped, ...maxed];
  if (!r.lastWinner) return base;
  const out = [...base, r.lastWinner];
  return drawTicket(entrants, out, randomInt) ? out : base;
}

function flipping(
  raffleId: string,
  skipped: string[],
  entrants: readonly Entrant[],
  ctx: RaffleCtx,
  carry: Pick<RaffleState, "playerWins" | "lastWinner" | "wins">,
): RaffleState {
  return {
    raffleId,
    drawId: ctx.id(),
    status: "flipping",
    startedAt: ctx.now,
    landsAt: null,
    winner: null,
    skipped,
    names: flipNames(
      entrants,
      outOfDraw({ ...carry, skipped }, entrants, ctx.randomInt),
      ctx.randomInt,
    ),
    ...carry,
  };
}

const carried = (r: RaffleState | null) => ({
  ...(r?.playerWins ? { playerWins: r.playerWins } : {}),
  ...(r?.lastWinner ? { lastWinner: r.lastWinner } : {}),
  ...(r?.wins ? { wins: r.wins } : {}),
});

/** Whether anyone is left to draw, after Not here skips and the MAX_WINS rule. */
const anyoneLeft = (
  r: RaffleState | null,
  skipped: readonly string[],
  entrants: readonly Entrant[],
  randomInt: RandomInt,
) =>
  drawTicket(
    entrants,
    outOfDraw({ ...carried(r), skipped: [...skipped] }, entrants, randomInt),
    randomInt,
  ) !== null;

const idle = (r: RaffleState, ctx: RaffleCtx): RaffleState => ({
  ...r,
  drawId: ctx.id(),
  status: "idle",
  startedAt: null,
  landsAt: null,
  winner: null,
  skipped: [],
  names: [],
});

/** Claimed: the winner's entry is used up, and the win counts towards MAX_WINS. */
function claimed(r: RaffleState & { winner: { guestId: string } }, ctx: RaffleCtx): RaffleOutcome {
  const id = r.winner.guestId;
  const wins = { ...r.wins, [id]: (r.wins?.[id] ?? 0) + 1 };
  // A player's earned entry is used up here; a guest's ticket on the guest list (S34-AC3).
  if (id.startsWith(PLAYER)) {
    const pid = id.slice(PLAYER.length);
    const playerWins = { ...r.playerWins, [pid]: (r.playerWins?.[pid] ?? 0) + 1 };
    return { ok: true, raffle: { ...idle(r, ctx), playerWins, lastWinner: id, wins } };
  }
  return { ok: true, raffle: { ...idle(r, ctx), lastWinner: id, wins }, claim: id };
}

/**
 * The TV left the raffle screen (S32-AC18): there are several raffles through
 * the night, so coming back starts afresh. A winner already on screen was
 * handed the prize, so it counts as Claimed; a draw still flipping or landing
 * is dropped, using nothing up.
 */
export function leaveRaffle(r: RaffleState | null, ctx: RaffleCtx): RaffleOutcome | null {
  if (!r || r.status === "idle") return null;
  if (r.status === "stopped" && r.winner && (r.landsAt === null || ctx.now >= r.landsAt))
    return claimed({ ...r, winner: r.winner }, ctx);
  return { ok: true, raffle: idle(r, ctx) };
}

/** One host step (S32 Behavior 13). A step for an old draw changes nothing. */
export function raffleStep(
  r: RaffleState | null,
  entrants: readonly Entrant[],
  step: RaffleStep,
  drawId: string | undefined,
  ctx: RaffleCtx,
): RaffleOutcome {
  const stale = r !== null && drawId !== undefined && drawId !== r.drawId;
  if (stale) return { ok: true, raffle: r };
  if (step === "start") {
    if (r && r.status !== "idle") return { ok: true, raffle: r };
    if (!anyoneLeft(r, [], entrants, ctx.randomInt)) return { ok: false, message: NOBODY };
    return { ok: true, raffle: flipping(ctx.id(), [], entrants, ctx, carried(r)) };
  }
  if (!r) return { ok: false, message: "Start the raffle first." };
  if (step === "stop") {
    if (r.status !== "flipping") return { ok: true, raffle: r };
    // Drawn now, from the entries at this moment (S32-AC8).
    const winner = drawTicket(entrants, outOfDraw(r, entrants, ctx.randomInt), ctx.randomInt);
    if (!winner) return { ok: true, raffle: idle(r, ctx), notice: NOBODY };
    return {
      ok: true,
      raffle: {
        ...r,
        status: "stopped",
        landsAt: ctx.now + LAND_MS,
        winner: { guestId: winner.id, name: winner.name },
      },
    };
  }
  if (r.status !== "stopped" || !r.winner) return { ok: true, raffle: r };
  if (r.landsAt !== null && ctx.now < r.landsAt)
    return { ok: false, message: "Wait for the name to land." };
  if (step === "claim") return claimed({ ...r, winner: r.winner }, ctx);
  // Not here: skipped for this prize only, and the names flip again at once (Khai, 2026-11-25).
  const skipped = [...r.skipped, r.winner.guestId];
  if (!anyoneLeft(r, skipped, entrants, ctx.randomInt))
    return { ok: true, raffle: { ...idle(r, ctx), skipped }, notice: NOBODY };
  return { ok: true, raffle: flipping(r.raffleId, skipped, entrants, ctx, carried(r)) };
}

/** What the TV and Controls see of the raffle (S32-AC9, AC13). */
export type RaffleView = {
  status: "idle" | "flipping" | "landing" | "landed";
  drawId: string | null;
  landsAt: number | null;
  winner: string | null;
  names: string[];
  people: number;
  tickets: number;
};

export function raffleView(
  r: RaffleState | null,
  counts: { people: number; tickets: number },
  now: number,
): RaffleView {
  const status: RaffleView["status"] =
    !r || r.status === "idle"
      ? "idle"
      : r.status === "flipping"
        ? "flipping"
        : r.landsAt !== null && now < r.landsAt
          ? "landing"
          : "landed";
  return {
    status,
    drawId: r?.drawId ?? null,
    landsAt: r?.status === "stopped" ? r.landsAt : null,
    winner: r?.status === "stopped" ? (r.winner?.name ?? null) : null,
    names: r && r.status !== "idle" ? r.names : [],
    ...counts,
  };
}
