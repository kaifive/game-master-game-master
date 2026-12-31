/**
 * The Obviant logo's mark (without the word) on a 64×64 grid, for Quick Draw's
 * scoring (spec 18), cells numbered row by row, as people draw it: a dark
 * rounded square, solid, top left, under a light rounded ring that shows the
 * dark square through its hole. The ring may be drawn as one line down its
 * middle or with both its edges; both count. Filling the dark square in is
 * part of drawing it (SOLID_WEIGHT). History (Khai, 2026-12-31): an outline
 * traced from the logo scored good drawings at 0; then two bare outlines
 * scored 100; then retraced lines and the true layering (ring on top) scored 0.
 * Measured on the logo file (pixels): the dark square 0-166 × 0-154, the ring
 * 50-282 × 44-262 and about 40 thick.
 */
const SIZE = 64;
/** How much of the match filling in the small square is worth. */
const SOLID_WEIGHT = 0.3;
type Box = { x0: number; y0: number; x1: number; y1: number };
const SMALL: Box = { x0: 0, y0: 0, x1: 166, y1: 154 };
const BIG: Box = { x0: 70, y0: 64, x1: 262, y1: 242 };
/** The big square drawn as the logo has it, a thick ring: its outer and inner edges. */
const RING: Box[] = [
  { x0: 50, y0: 44, x1: 282, y1: 262 },
  { x0: 90, y0: 84, x1: 242, y1: 222 },
];

/**
 * The dark square, solid, under the light ring (as in the logo: the ring runs
 * over it, and the dark square shows through the ring's hole). `bigs` are the
 * ring as drawn: one line down its middle, or both its edges. With `hide`, the
 * dark square's outline under the ring's band is left out, as the logo shows it.
 */
function squares(bigs: Box[], hide: boolean) {
  const all = [SMALL, ...bigs];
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
  const radius = (b: Box) => 0.42 * Math.min(b.x1 - b.x0, b.y1 - b.y0);
  // Inside a fitted box with its corners rounded off.
  const roundedIn = (b: Box, x: number, y: number) => {
    const r = radius(b);
    const cx = Math.min(Math.max(x, b.x0 + r), b.x1 - r);
    const cy = Math.min(Math.max(y, b.y0 + r), b.y1 - r);
    return Math.hypot(x - cx, y - cy) <= r && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
  };
  const small = fit(SMALL);
  const [outer, inner] = RING.map(fit) as [Box, Box];
  const inBand = (x: number, y: number) => roundedIn(outer, x, y) && !roundedIn(inner, x, y);
  const edges = new Set<number>();
  const body = new Set<number>();
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      if (roundedIn(small, x + 0.5, y + 0.5) || roundedIn(outer, x + 0.5, y + 0.5))
        body.add(y * SIZE + x);
  for (const b of [small, ...bigs.map(fit)]) {
    const r = radius(b);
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
        if (hide && b === small && inBand(fx, fy)) continue;
        const x = Math.round(fx);
        const y = Math.round(fy);
        if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) edges.add(y * SIZE + x);
      }
    }
  }
  // The dark square is solid where it shows: filling it in is part of drawing it.
  const solid: number[] = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      if (roundedIn(small, x + 0.5, y + 0.5) && !inBand(x + 0.5, y + 0.5)) solid.push(y * SIZE + x);
  return {
    size: SIZE,
    edges: [...edges].sort((a, b) => a - b),
    body: [...body].sort((a, b) => a - b),
    solid: { cells: solid, weight: SOLID_WEIGHT },
    thin: true,
  };
}

/**
 * The two squares as drawn, the big one as one line or as the logo's ring with
 * both its edges (Khai drew it that way, 2026-12-31, and scored 0). No outline
 * traced from the logo as an answer: without the solid square, plain outlines
 * matched it too well ("100 from just two squares").
 */
export const OBVIANT_LOGO = {
  ...squares([BIG], false),
  alternates: [squares(RING, true)],
  // Two plain rounded squares by hand match lower than a detailed logo, so the
  // curve is gentler: a careful pair scores high, one square or a scribble low.
  curve: { low: 0.45, high: 0.8 },
};
