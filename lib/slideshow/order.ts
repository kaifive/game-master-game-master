/**
 * The slideshow's order (spec 35, Khai 2026-12-19): photos play shuffled, a
 * fresh shuffle each pass, and two portrait photos in a row share the frame.
 * Pure, so the TV's timing code only asks what comes next.
 */

/** A number in [0, 1), like Math.random; tests pass their own. */
export type Random = () => number;

/** Wider than tall by less than this counts as portrait (a square photo shows alone). */
export const PORTRAIT_BELOW = 0.95;

/** How many photos to come are loaded ahead, so a slow one never holds a slide past 8 seconds. */
export const PRELOAD_AHEAD = 3;

/** How far ahead a portrait looks for another portrait already known to share the frame with. */
export const PAIR_LOOKAHEAD = 4;

export const isPortrait = (ratio: number | undefined) =>
  ratio !== undefined && ratio < PORTRAIT_BELOW;

/** A shuffled copy (Fisher-Yates); never starting with `notFirst` when there's a choice. */
export function shuffle<T>(xs: readonly T[], random: Random, notFirst?: T): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  if (out.length > 1 && notFirst !== undefined && out[0] === notFirst) {
    const j = 1 + Math.floor(random() * (out.length - 1));
    [out[0], out[j]] = [out[j] as T, out[0]];
  }
  return out;
}

/**
 * The queue of photos still to come, kept in step with the folder's list:
 * photos gone from the folder drop out, photos new to it (not in `known`)
 * join at random places in what's left of this pass, and when fewer than
 * `min` are left the next pass is shuffled on, never repeating the photo
 * just before it.
 */
export function syncQueue(
  queue: readonly string[],
  ids: readonly string[],
  known: ReadonlySet<string>,
  random: Random,
  { min = 2, last }: { min?: number; last?: string } = {},
): string[] {
  const here = new Set(ids);
  const out = queue.filter((id) => here.has(id));
  for (const id of ids) {
    if (known.has(id) || out.includes(id)) continue;
    out.splice(Math.floor(random() * (out.length + 1)), 0, id);
  }
  while (ids.length > 0 && out.length < Math.max(min, 1)) {
    out.push(...shuffle(ids, random, out.at(-1) ?? last));
  }
  return out;
}

/**
 * The next slide from the queue: the first photo alone, or, when it's a
 * portrait, with the next portrait among the photos just after it (moved up
 * to sit beside it). `ratioOf` gives width over height for photos already
 * loaded, undefined for the rest.
 */
export function planSlide(
  queue: readonly string[],
  ratioOf: (id: string) => number | undefined,
): { show: string[]; rest: string[] } {
  const [first, ...rest] = queue;
  if (first === undefined) return { show: [], rest: [] };
  if (!isPortrait(ratioOf(first))) return { show: [first], rest };
  const i = rest
    .slice(0, PAIR_LOOKAHEAD)
    .findIndex((id) => id !== first && isPortrait(ratioOf(id)));
  if (i < 0) return { show: [first], rest };
  const partner = rest[i] as string;
  return { show: [first, partner], rest: rest.filter((_, k) => k !== i) };
}

/** The queue with `id` moved to the front: a photo that's ready goes ahead of a slow one (S35-AC18). */
export function promote(queue: readonly string[], id: string): string[] {
  const i = queue.indexOf(id);
  if (i <= 0) return [...queue];
  return [id, ...queue.slice(0, i), ...queue.slice(i + 1)];
}
