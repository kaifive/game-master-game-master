/**
 * A five-pointed star as an outline on a 64×64 grid, for Quick Draw's previews
 * (spec 37: generic, nothing from one event). Built from the star's polygon:
 * `body` is every square inside it, `edges` those touching the outside, the
 * same shape as the logo outlines.
 */
const SIZE = 64;

/** The star's ten corners, scaled to fill the grid (centred, shape kept), as drawings are judged. */
const starPoints = (): [number, number][] => {
  const raw: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : 0.4;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    raw.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  const xs = raw.map(([x]) => x);
  const ys = raw.map(([, y]) => y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = (SIZE - 1) / Math.max(x1 - x0, y1 - y0);
  const dx = (SIZE - 1 - (x1 - x0) * scale) / 2;
  const dy = (SIZE - 1 - (y1 - y0) * scale) / 2;
  return raw.map(([x, y]) => [dx + (x - x0) * scale, dy + (y - y0) * scale]);
};

const inside = (x: number, y: number, poly: readonly [number, number][]) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] ?? [0, 0];
    const [xj, yj] = poly[j] ?? [0, 0];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

function outline() {
  const poly = starPoints();
  const body = new Set<number>();
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) if (inside(x + 0.5, y + 0.5, poly)) body.add(y * SIZE + x);
  const out = (c: number) => !body.has(c);
  const edges = [...body].filter((c) => {
    const x = c % SIZE;
    return x === 0 || out(c - 1) || x === SIZE - 1 || out(c + 1) || out(c - SIZE) || out(c + SIZE);
  });
  return { size: SIZE, edges: edges.sort((a, b) => a - b), body: [...body].sort((a, b) => a - b) };
}

/**
 * The star drawn the usual way, five straight lines crossing in the middle
 * (Khai, 2026-12-31: "drawing a perfect star and not getting points"): the
 * same five tips, each joined to the two across from it.
 */
function pentagram() {
  const tips = starPoints().filter((_, i) => i % 2 === 0);
  const cells = new Set<number>();
  const order = [0, 2, 4, 1, 3, 0];
  for (let k = 0; k < order.length - 1; k++) {
    const [ax, ay] = tips[order[k] ?? 0] ?? [0, 0];
    const [bx, by] = tips[order[k + 1] ?? 0] ?? [0, 0];
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(ax + ((bx - ax) * i) / n);
      const y = Math.round(ay + ((by - ay) * i) / n);
      if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) cells.add(y * SIZE + x);
    }
  }
  const star = outline();
  return { size: SIZE, edges: [...cells].sort((a, b) => a - b), body: star.body };
}

/** The star's outline, with the crossed-lines way of drawing it as the other answer. */
export const STAR = { ...outline(), alternates: [pentagram()] };
