/**
 * The Obviant logo's mark (without the word) on a 64×64 grid, for Quick Draw's
 * scoring (spec 18), cells numbered row by row: the mark as people draw it (Khai, 2026-12-31: "my logo is pretty good" and
 * scored nothing): two rounded squares, the small one top left over the big
 * one, each one line. The big square's line runs down the middle of the logo's
 * thick ring, where a hand-drawn line goes; the first version, traced from the
 * logo, put lines on both edges of the ring, too far apart for one line to
 * match. The small square is solid in the logo, so filling it in counts
 * (SOLID_WEIGHT): two bare outlines scored 100 (Khai, 2026-12-31).
 * Measured on the logo file (pixels): the small square 0-166 × 0-154, the
 * ring 50-282 × 44-262 and about 40 thick.
 */
const SIZE = 64;
/** How much of the match filling in the small square is worth. */
const SOLID_WEIGHT = 0.3;
type Box = { x0: number; y0: number; x1: number; y1: number };
const SMALL: Box = { x0: 0, y0: 0, x1: 166, y1: 154 };
const BIG: Box = { x0: 70, y0: 64, x1: 262, y1: 242 };

function squares() {
  const all = [SMALL, BIG];
  const [x0, y0] = [Math.min(...all.map((b) => b.x0)), Math.min(...all.map((b) => b.y0))];
  const [x1, y1] = [Math.max(...all.map((b) => b.x1)), Math.max(...all.map((b) => b.y1))];
  const scale = (SIZE - 1) / Math.max(x1 - x0, y1 - y0);
  const dx = (SIZE - 1 - (x1 - x0) * scale) / 2;
  const dy = (SIZE - 1 - (y1 - y0) * scale) / 2;
  const fit = (b: Box): Box => ({
    x0: dx + (b.x0 - x0) * scale,
    y0: dy + (b.y0 - y0) * scale,
    x1: dx + (b.x1 - x0) * scale,
    y1: dy + (b.y1 - y0) * scale,
  });
  const edges = new Set<number>();
  const body = new Set<number>();
  const [small, big] = all.map(fit) as [Box, Box];
  // Inside a fitted box with its corners rounded off.
  const roundedIn = (b: Box, x: number, y: number) => {
    const r = 0.42 * Math.min(b.x1 - b.x0, b.y1 - b.y0);
    const cx = Math.min(Math.max(x, b.x0 + r), b.x1 - r);
    const cy = Math.min(Math.max(y, b.y0 + r), b.y1 - r);
    return Math.hypot(x - cx, y - cy) <= r && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
  };
  for (const b of [small, big]) {
    const r = 0.42 * Math.min(b.x1 - b.x0, b.y1 - b.y0);
    // Inside a rounded rectangle: the box with its corners rounded off.
    const inside = (x: number, y: number) => {
      const cx = Math.min(Math.max(x, b.x0 + r), b.x1 - r);
      const cy = Math.min(Math.max(y, b.y0 + r), b.y1 - r);
      return Math.hypot(x - cx, y - cy) <= r && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
    };
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) if (inside(x + 0.5, y + 0.5)) body.add(y * SIZE + x);
    // Its outline, sampled finely along the straight sides and the round corners.
    const corners = [
      [b.x1 - r, b.y0 + r, -Math.PI / 2],
      [b.x1 - r, b.y1 - r, 0],
      [b.x0 + r, b.y1 - r, Math.PI / 2],
      [b.x0 + r, b.y0 + r, Math.PI],
    ] as const;
    const pts: [number, number][] = [];
    for (const [cx, cy, a0] of corners)
      for (let i = 0; i <= 24; i++) {
        const a = a0 + (i / 24) * (Math.PI / 2);
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
    pts.push(pts[0] ?? [0, 0]);
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1] ?? [0, 0];
      const [bx, by] = pts[i] ?? [0, 0];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
      for (let k = 0; k <= n; k++) {
        const fx = ax + ((bx - ax) * k) / n;
        const fy = ay + ((by - ay) * k) / n;
        // The small square is solid and in front: the big one's line goes behind it.
        if (b === big && roundedIn(small, fx, fy)) continue;
        const x = Math.round(fx);
        const y = Math.round(fy);
        if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) edges.add(y * SIZE + x);
      }
    }
  }
  // The small square is solid in the logo: filling it in is part of drawing it.
  const solid: number[] = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) if (roundedIn(small, x + 0.5, y + 0.5)) solid.push(y * SIZE + x);
  return {
    size: SIZE,
    edges: [...edges].sort((a, b) => a - b),
    body: [...body].sort((a, b) => a - b),
    solid: { cells: solid, weight: SOLID_WEIGHT },
  };
}

/**
 * The two squares as drawn. No traced shape as another answer: plain outlines
 * matched it too well (Khai, 2026-12-31: "100 from just two squares").
 */
export const OBVIANT_LOGO = {
  ...squares(),
  // Two plain rounded squares by hand match lower than a detailed logo, so the
  // curve is gentler: a careful pair scores high, one square or a scribble low.
  curve: { low: 0.45, high: 0.8 },
};
