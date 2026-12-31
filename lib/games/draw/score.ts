/**
 * Quick Draw's judge (spec 18): how close a drawing from memory is to a
 * reference outline. Both are fitted to the same grid (so size and position
 * don't matter), then compared with a little tolerance:
 * - precision: how much of the ink lands near the reference's lines (half
 *   credit one square further out, so a near miss isn't all-or-nothing);
 * - recall: how much of the reference the ink comes near, with the inner
 *   shapes counting more than the outer ring (a circle alone isn't the logo).
 * The match is their geometric mean, mapped to a share of the points.
 *
 * Only outlines count (Khai, 2026-12-19: "score based on the outline of
 * stuff, not the filling in"): a shape that's colored in is judged by its
 * edge, the same as one drawn as an outline, so filling neither helps nor costs.
 */
export type Point = [number, number];
export type Reference = {
  size: number;
  /** The shapes' outlines: what a drawing is judged against. */
  edges: number[];
  /** Every square inside the shapes: coloring them in isn't ink off the logo. */
  body: number[];
  /**
   * Its own scoring curve, where hand drawings of it match lower than a logo
   * with fine detail (the Obviant squares); LOW and HIGH by default.
   */
  curve?: { low: number; high: number };
  /**
   * A part of the shape that's solid, not an outline (the Obviant mark's small
   * square): how much of it the drawing fills in counts for `weight` of the match.
   */
  solid?: { cells: number[]; weight: number };
  /**
   * Read the drawing as thinned lines, so a line gone over twice counts once
   * (the Obviant mark, 2026-12-31). Off for the Nova logo and the star, whose
   * scoring was tuned on outlines of the ink.
   */
  thin?: boolean;
  /** Other ways of drawing the same thing (a star's crossed lines); the best match counts. */
  alternates?: readonly Omit<Reference, "alternates">[];
};

/** Lines this many grid squares from the reference count fully; one square further, half. */
export const TOLERANCE = 2;
/** Ink beyond this many times the reference's lines counts against the drawing (a scribble covers everything). */
export const INK_LIMIT = 1.2;
/** The outer ring is everything this far from the centre (as a share of the half-width). */
export const RING_FROM = 0.84;
export const RING_WEIGHT = 0.15;
/**
 * Matches at or below LOW earn nothing; at or above HIGH, everything. Tuned
 * 2026-11-10 (Khai: scores felt random): a careful hand drawing ~0.85-0.9,
 * a circle alone ~0.38, a ring with a cross ~0.59.
 */
export const LOW = 0.55;
export const HIGH = 0.9;
/** The outer share of the ink, each side, left out when sizing the drawing: a stray mark doesn't shrink it. */
const TRIM = 0.015;

const credit = (d: number) => (d < 0 ? 0 : d <= TOLERANCE ? 1 : d === TOLERANCE + 1 ? 0.5 : 0);

/** Points every `step` along each stroke, so ink weighs by length, not by how fast it was drawn. */
function resample(strokes: Point[][], step: number): Point[] {
  const out: Point[] = [];
  for (const s of strokes) {
    if (s[0]) out.push(s[0]);
    for (let i = 1; i < s.length; i++) {
      const [ax, ay] = s[i - 1] as Point;
      const [bx, by] = s[i] as Point;
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
      for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    }
  }
  return out;
}

const at = (sorted: number[], share: number) =>
  sorted[Math.round(share * (sorted.length - 1))] ?? 0;

/**
 * Ink on the grid: the strokes fitted to fill it, keeping their shape. The
 * fit ignores the outermost 1.5% of the ink on each side, so one stray mark
 * can't shrink the whole drawing (Khai, 2026-11-10: scores felt random).
 */
export function rasterize(strokes: Point[][], size: number): Set<number> {
  const ink = new Set<number>();
  const raw = strokes.flat();
  if (raw.length === 0) return ink;
  const span =
    Math.max(
      Math.max(...raw.map((p) => p[0])) - Math.min(...raw.map((p) => p[0])),
      Math.max(...raw.map((p) => p[1])) - Math.min(...raw.map((p) => p[1])),
    ) || 1;
  const length = strokes.reduce(
    (sum, s) =>
      sum +
      s
        .slice(1)
        .reduce((l, p, i) => l + Math.hypot(p[0] - (s[i]?.[0] ?? 0), p[1] - (s[i]?.[1] ?? 0)), 0),
    0,
  );
  // Fine enough to leave no gaps on the grid, capped so a scribble judges fast.
  const pts = resample(strokes, Math.max(span / (size * 4), length / 4000));
  const xs = pts.map((p) => p[0]).sort((a, b) => a - b);
  const ys = pts.map((p) => p[1]).sort((a, b) => a - b);
  const [x0, x1, y0, y1] = [at(xs, TRIM), at(xs, 1 - TRIM), at(ys, TRIM), at(ys, 1 - TRIM)];
  const side = Math.max(x1 - x0, y1 - y0) || 1;
  const half = (size - 1) / 2;
  for (const [px, py] of pts) {
    const x = Math.round(half + ((px - (x0 + x1) / 2) / side) * (size - 1));
    const y = Math.round(half + ((py - (y0 + y1) / 2) / side) * (size - 1));
    if (x >= 0 && y >= 0 && x < size && y < size) ink.add(y * size + x);
  }
  return ink;
}

/** Every square's distance (in steps, diagonals counting one) to the nearest of `cells`. */
function distances(cells: Set<number>, size: number): Int32Array {
  const dist = new Int32Array(size * size).fill(-1);
  let frontier = [...cells];
  for (const c of frontier) dist[c] = 0;
  for (let d = 1; frontier.length > 0; d++) {
    const next: number[] = [];
    for (const c of frontier) {
      const x = c % size;
      const y = Math.floor(c / size);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const n = ny * size + nx;
          if (dist[n] !== -1) continue;
          dist[n] = d;
          next.push(n);
        }
    }
    frontier = next;
  }
  return dist;
}

/** The squares next to `cells` (the 8 around each, and each itself). */
function grow(cells: Set<number>, size: number): Set<number> {
  const out = new Set<number>();
  for (const c of cells) {
    const x = c % size;
    const y = Math.floor(c / size);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < size && ny < size) out.add(ny * size + nx);
      }
  }
  return out;
}

/**
 * The outline of the ink: small gaps closed (so scribbled shading reads as one
 * shape), then only the squares on its edge kept. A line stays a line; a
 * colored-in shape becomes its outline.
 */
export function outlineOf(ink: Set<number>, size: number): Set<number> {
  return edgeOf(closeGaps(ink, size), size);
}

/** The ink with gaps of a square or so filled in: scribbled shading reads as one shape. */
function closeGaps(ink: Set<number>, size: number): Set<number> {
  const grown = grow(ink, size);
  // Shrink back: a square stays if all 8 around it were grown, or it was ink.
  const outside = new Set<number>();
  for (let c = 0; c < size * size; c++) if (!grown.has(c)) outside.add(c);
  const edgeOfGrid = (c: number) => {
    const x = c % size;
    const y = Math.floor(c / size);
    return x === 0 || y === 0 || x === size - 1 || y === size - 1;
  };
  const shrunkAway = grow(outside, size);
  const closed = new Set<number>();
  for (const c of grown) if (ink.has(c) || (!shrunkAway.has(c) && !edgeOfGrid(c))) closed.add(c);
  return closed;
}

/** The squares on the edge of a shape. */
function edgeOf(closed: Set<number>, size: number): Set<number> {
  const out = new Set<number>();
  for (const c of closed) {
    const x = c % size;
    const y = Math.floor(c / size);
    const sides = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ];
    if (
      sides.some(
        ([nx = 0, ny = 0]) =>
          nx < 0 || ny < 0 || nx >= size || ny >= size || !closed.has(ny * size + nx),
      )
    )
      out.add(c);
  }
  return out;
}

/** Each square's distance to the nearest square outside `cells` (4-way steps). */
function depthOf(cells: Set<number>, size: number): Map<number, number> {
  const depth = new Map<number, number>();
  let frontier: number[] = [];
  for (const c of cells) {
    const x = c % size;
    const y = Math.floor(c / size);
    const n = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ];
    if (
      n.some(
        ([a = 0, b = 0]) => a < 0 || b < 0 || a >= size || b >= size || !cells.has(b * size + a),
      )
    ) {
      depth.set(c, 1);
      frontier.push(c);
    }
  }
  for (let d = 2; frontier.length > 0; d++) {
    const next: number[] = [];
    for (const c of frontier) {
      const x = c % size;
      const y = Math.floor(c / size);
      for (const [a, b] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ] as const) {
        const n = b * size + a;
        if (a < 0 || b < 0 || a >= size || b >= size || !cells.has(n) || depth.has(n)) continue;
        depth.set(n, d);
        next.push(n);
      }
    }
    frontier = next;
  }
  return depth;
}

/** Thins a shape to lines one square wide (Zhang-Suen), keeping it connected. */
function thin(cells: Set<number>, size: number): Set<number> {
  const on = new Set(cells);
  const at = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && on.has(y * size + x) ? 1 : 0;
  for (let changed = true; changed;) {
    changed = false;
    for (const pass of [0, 1]) {
      const drop: number[] = [];
      for (const c of on) {
        const x = c % size;
        const y = Math.floor(c / size);
        // Neighbours clockwise from north.
        const p = [
          at(x, y - 1),
          at(x + 1, y - 1),
          at(x + 1, y),
          at(x + 1, y + 1),
          at(x, y + 1),
          at(x - 1, y + 1),
          at(x - 1, y),
          at(x - 1, y - 1),
        ] as const;
        const b = p.reduce<number>((s, v) => s + v, 0);
        if (b < 2 || b > 6) continue;
        let a = 0;
        for (let i = 0; i < 8; i++) if (p[i] === 0 && p[(i + 1) % 8] === 1) a++;
        if (a !== 1) continue;
        const [n, , e, , s, , w] = p;
        if (pass === 0 ? n * e * s === 0 && e * s * w === 0 : n * e * w === 0 && n * s * w === 0)
          drop.push(c);
      }
      for (const c of drop) on.delete(c);
      if (drop.length > 0) changed = true;
    }
  }
  return on;
}

/** Deeper than this (squares from the edge), ink is a shape colored in, not a line. */
const SOLID_DEPTH = 5;

/**
 * The lines of a drawing: strokes thinned to one square wide, so going over a
 * line twice still reads as one line (Khai, 2026-12-31: retraced squares
 * scored 0), and shapes colored in kept as their outline. Also returns the
 * colored-in squares.
 */
function linesOf(closed: Set<number>, size: number): { lines: Set<number>; solid: Set<number> } {
  const depth = depthOf(closed, size);
  const core = new Set([...closed].filter((c) => (depth.get(c) ?? 0) >= SOLID_DEPTH));
  // The colored-in shapes: their cores grown back to their edges.
  let solid = core;
  for (let i = 1; i < SOLID_DEPTH; i++) solid = grow(solid, size);
  solid = new Set([...solid].filter((c) => closed.has(c)));
  const lines = thin(new Set([...closed].filter((c) => !solid.has(c))), size);
  for (const c of edgeOf(solid, size)) lines.add(c);
  return { lines, solid };
}

/** How well a drawing matches, from 0 to 1, before mapping to points. */
export function matchOf(strokes: Point[][], ref: Reference): number {
  const closed = closeGaps(rasterize(strokes, ref.size), ref.size);
  const { lines: ink, solid } = ref.thin
    ? linesOf(closed, ref.size)
    : { lines: edgeOf(closed, ref.size), solid: closed };
  if (ink.size === 0) return 0;
  const edges = new Set(ref.edges);
  const toRef = distances(edges, ref.size);
  const toInk = distances(ink, ref.size);
  let near = 0;
  for (const c of ink) near += credit(toRef[c] ?? -1);
  const precision = near / ink.size;
  const half = (ref.size - 1) / 2;
  const onRing = (c: number) =>
    Math.hypot((c % ref.size) - half, Math.floor(c / ref.size) - half) >= RING_FROM * half;
  const ring = ref.edges.filter(onRing);
  const inner = ref.edges.filter((c) => !onRing(c));
  const found = (cells: number[]) =>
    cells.length === 0
      ? 1
      : cells.reduce((sum, c) => sum + credit(toInk[c] ?? -1), 0) / cells.length;
  const recall = RING_WEIGHT * found(ring) + (1 - RING_WEIGHT) * found(inner);
  // Too much ink counts against: the outline, plus anything colored in well off
  // the shapes (a scribble), but not a shape colored in (its inside is on the logo).
  const toBody = distances(new Set(ref.body), ref.size);
  let off = 0;
  for (const c of solid) if (!ink.has(c) && (toBody[c] ?? 0) > TOLERANCE) off++;
  const overInk = Math.min(1, (INK_LIMIT * ref.edges.length) / (ink.size + off));
  const outline = Math.sqrt(precision * recall) * overInk;
  if (!ref.solid || ref.solid.cells.length === 0) return outline;
  // Filled in: a solid cell counts when ink lands on it or right beside it.
  const toClosed = distances(closed, ref.size);
  // Only its inside counts, away from the outlines: drawing the edge isn't filling it in.
  const inside = ref.solid.cells.filter((c) => (toRef[c] ?? 0) > TOLERANCE);
  const filled =
    inside.length === 0 ? 1 : inside.filter((c) => (toClosed[c] ?? 99) <= 1).length / inside.length;
  return outline * (1 - ref.solid.weight * (1 - filled));
}

/** The share of points for a match (S18-AC4). */
export const drawShare = (match: number, ref?: Pick<Reference, "curve">) => {
  const { low, high } = ref?.curve ?? { low: LOW, high: HIGH };
  return Math.min(1, Math.max(0, (match - low) / (high - low)));
};
