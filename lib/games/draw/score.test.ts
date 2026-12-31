import { describe, expect, it } from "vitest";
import { seededRandom } from "../random";
import { NOVA_LOGO } from "./nova-logo";
import { OBVIANT_LOGO } from "./obviant-logo";
import { STAR } from "./star";
import { draw, matchFor } from "./logic";
import { drawShare, matchOf, rasterize, type Point } from "./score";

const N = NOVA_LOGO.size;
/** The reference itself as strokes: each edge square as a dot. */
const asDots = (cells: number[], jitter = 0, seed = 1): Point[][] => {
  const r = seededRandom(seed);
  return cells.map((c) => [
    [(c % N) + (r() - 0.5) * jitter, Math.floor(c / N) + (r() - 0.5) * jitter],
  ]);
};
const circle = (cx: number, cy: number, radius: number, points = 120): Point[] =>
  Array.from({ length: points + 1 }, (_, i) => [
    cx + radius * Math.cos((i / points) * 2 * Math.PI),
    cy + radius * Math.sin((i / points) * 2 * Math.PI),
  ]);

/** A hand-drawn take: stretched, tilted and wobbly, with half the lines (seeded). */
const hand = (seed: number, wobble = 2): Point[][] => {
  const r = seededRandom(seed);
  const phase = r() * 6;
  return NOVA_LOGO.edges
    .filter((_, i) => i % 2 === 0)
    .map((c, i): Point[] => {
      const [x, y] = [((c % N) - 32) * 1.15, (Math.floor(c / N) - 32) * 0.92];
      const w = Math.sin(i * 0.3 + phase) * wobble + (r() - 0.5) * wobble;
      return [[32 + x - y * 0.14 + w, 32 + x * 0.14 + y - w]];
    });
};

describe("Quick Draw's judge", () => {
  it("S18-AC4: scores are steady: similar drawings score alike, and a stray mark costs little", () => {
    const shares = [1, 2, 3, 4, 5].map((seed) => drawShare(matchOf(hand(seed), NOVA_LOGO)));
    expect(Math.min(...shares)).toBeGreaterThan(0.8);
    expect(Math.max(...shares) - Math.min(...shares)).toBeLessThan(0.12);
    const clean = drawShare(matchOf(hand(1), NOVA_LOGO));
    const stray = drawShare(matchOf([...hand(1), [[-40, -40]]], NOVA_LOGO));
    expect(clean - stray).toBeLessThan(0.05);
    // Messier drawings score lower, but not to nothing.
    const messy = drawShare(matchOf(hand(1, 5), NOVA_LOGO));
    expect(messy).toBeLessThan(clean);
    expect(messy).toBeGreaterThan(0.6);
  });

  it("S18-AC4: size and position don't matter: a smaller, shifted copy matches like the original", () => {
    const original = matchOf(asDots(NOVA_LOGO.edges), NOVA_LOGO);
    const moved = asDots(NOVA_LOGO.edges).map((s) =>
      s.map(([x, y]) => [x * 0.5 + 100, y * 0.5 + 7] as Point),
    );
    expect(original).toBeGreaterThan(0.95);
    expect(Math.abs(matchOf(moved, NOVA_LOGO) - original)).toBeLessThan(0.1);
    expect(rasterize([], N).size).toBe(0);
    expect(matchOf([], NOVA_LOGO)).toBe(0);
  });

  it("S18-AC4: a faithful sketch beats a rough one, which beats a circle alone or a scribble", () => {
    const faithful = drawShare(matchOf(asDots(NOVA_LOGO.edges, 2), NOVA_LOGO));
    const rough = drawShare(
      matchOf(
        asDots(
          NOVA_LOGO.edges.filter((_, i) => i % 3 === 0),
          5,
        ),
        NOVA_LOGO,
      ),
    );
    const ringOnly = drawShare(matchOf([circle(31.5, 31.5, 31)], NOVA_LOGO));
    const r = seededRandom(9);
    const scribble = Math.max(
      ...[400, 40].map((n) =>
        drawShare(
          matchOf([Array.from({ length: n }, () => [r() * 64, r() * 64] as Point)], NOVA_LOGO),
        ),
      ),
    );
    expect(faithful).toBeGreaterThan(0.85);
    // A hand-drawn take: stretched, tilted, wobbly, half the lines. It should still score well.
    const warped = NOVA_LOGO.edges
      .filter((_, i) => i % 2 === 0)
      .map((c, i): Point[] => {
        const [x, y] = [((c % N) - 32) * 1.15, (Math.floor(c / N) - 32) * 0.92];
        const wobble = Math.sin(i) * 2;
        return [[32 + x * 0.99 - y * 0.14 + wobble, 32 + x * 0.14 + y * 0.99 - wobble]];
      });
    expect(drawShare(matchOf(warped, NOVA_LOGO))).toBeGreaterThan(0.7);
    expect(rough).toBeGreaterThan(ringOnly);
    expect(rough).toBeGreaterThan(scribble);
    expect(ringOnly).toBeLessThan(0.2);
    expect(scribble).toBeLessThan(0.2);
    expect(rough).toBeGreaterThan(0.4);
  });

  it("S18-AC11: only outlines count: a colored-in logo scores like its outline, a colored-in disc like a circle alone", () => {
    const outline = drawShare(matchOf(asDots(NOVA_LOGO.edges), NOVA_LOGO));
    const filled = drawShare(matchOf(asDots(NOVA_LOGO.body), NOVA_LOGO));
    // Shaded the way a hand does it: a stroke across every other row of each shape.
    const rows = new Map<number, number[]>();
    for (const c of NOVA_LOGO.body) {
      const y = Math.floor(c / N);
      rows.set(y, [...(rows.get(y) ?? []), c % N]);
    }
    const shaded: Point[][] = [];
    for (const [y, xs] of rows) {
      if (y % 2) continue;
      let from = xs[0] ?? 0;
      xs.forEach((x, i) => {
        const next = xs[i + 1];
        if (next === x + 1) return;
        shaded.push([
          [from, y],
          [x, y + 1],
        ]);
        if (next !== undefined) from = next;
      });
    }
    const shadedShare = drawShare(matchOf(shaded, NOVA_LOGO));
    expect(outline).toBeGreaterThan(0.95);
    expect(filled).toBeGreaterThan(0.95);
    expect(shadedShare).toBeGreaterThan(0.95);
    // Filling adds nothing over the outline...
    expect(filled).toBeLessThanOrEqual(outline);
    // ...and coloring in the whole circle is just a circle.
    const disc: Point[][] = [];
    for (let y = 0; y < N; y += 2)
      for (let x = 0; x < N; x++) if (Math.hypot(x - 31.5, y - 31.5) <= 31) disc.push([[x, y]]);
    expect(drawShare(matchOf(disc, NOVA_LOGO))).toBeLessThan(0.2);
  });
  it("S18-AC12: the Obviant mark judges like the Nova logo: its own outline scores high, a circle or a scribble low", () => {
    // Its outlines with the small square filled in, as the logo is.
    const own = [...OBVIANT_LOGO.edges, ...OBVIANT_LOGO.solid.cells].map((c): Point[] => [
      [c % N, Math.floor(c / N)],
    ]);
    expect(drawShare(matchOf(own, OBVIANT_LOGO))).toBeGreaterThan(0.9);
    expect(drawShare(matchOf([circle(32, 32, 28)], OBVIANT_LOGO))).toBeLessThan(0.5);
    const r = seededRandom(7);
    const scribble = [Array.from({ length: 200 }, (): Point => [r() * 64, r() * 64])];
    expect(drawShare(matchOf(scribble, OBVIANT_LOGO))).toBeLessThan(0.3);
  });
  it("S37-AC4: the star a preview draws judges like the logos: its own outline high, a circle or a scribble low", () => {
    const own = STAR.edges.map((c): Point[] => [[c % STAR.size, Math.floor(c / STAR.size)]]);
    expect(drawShare(matchOf(own, STAR))).toBeGreaterThan(0.9);
    // A clean star drawn anywhere, any size, scores well.
    const drawn: Point[] = Array.from({ length: 11 }, (_, i) => {
      const r = i % 2 === 0 ? 100 : 40;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      return [300 + r * Math.cos(a), 200 + r * Math.sin(a)];
    });
    expect(drawShare(matchOf([drawn], STAR))).toBeGreaterThan(0.7);
    expect(drawShare(matchOf([circle(32, 32, 28)], STAR))).toBeLessThan(0.6);
    const r = seededRandom(3);
    const scribble = [Array.from({ length: 200 }, (): Point => [r() * 64, r() * 64])];
    expect(drawShare(matchOf(scribble, STAR))).toBeLessThan(0.3);
  });
  it("S37-AC4: a star drawn the classic way, five lines crossing in the middle, scores as well as its outline", () => {
    const outer = Array.from({ length: 5 }, (_, i): Point => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      return [400 + 150 * Math.cos(a), 300 + 150 * Math.sin(a)];
    });
    // One stroke: every second point, back to the start.
    const pentagram: Point[] = [0, 2, 4, 1, 3, 0].map((k) => outer[k]!);
    expect(drawShare(matchFor([pentagram], "star"))).toBeGreaterThan(0.7);
    // The outline still scores too, and a circle still doesn't.
    const drawn: Point[] = Array.from({ length: 11 }, (_, i) => {
      const r = i % 2 === 0 ? 100 : 40;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      return [300 + r * Math.cos(a), 200 + r * Math.sin(a)];
    });
    expect(drawShare(matchFor([drawn], "star"))).toBeGreaterThan(0.7);
    expect(drawShare(matchFor([circle(32, 32, 28)], "star"))).toBeLessThan(0.6);
  });
  it("S18-AC12: for the Obviant logo, two rounded squares with the small one filled in score top marks; outlines alone a fair score; one square or a scribble low", () => {
    const rounded = (x0: number, y0: number, x1: number, y1: number): Point[] => {
      const r = 0.4 * Math.min(x1 - x0, y1 - y0);
      const pts: Point[] = [];
      const corners: [number, number, number][] = [
        [x1 - r, y0 + r, -Math.PI / 2],
        [x1 - r, y1 - r, 0],
        [x0 + r, y1 - r, Math.PI / 2],
        [x0 + r, y0 + r, Math.PI],
      ];
      for (const [cx, cy, a0] of corners)
        for (let i = 0; i <= 8; i++) {
          const a = a0 + (i / 8) * (Math.PI / 2);
          pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
        }
      // As the phone sends them: shares of the drawing area.
      return [...pts, pts[0]!].map(([x, y]): Point => [x / 400, y / 400]);
    };
    // Drawn bigger and somewhere else on the page, as people do.
    const logo = [rounded(100, 100, 260, 250), rounded(170, 165, 360, 340)];
    const c = draw.content.parse({ reference: "obviant-logo" });
    const s = draw.create(c, 1, { now: 0 });
    const scored = (strokes: Point[][]) => {
      const r = draw.move(s, c, { type: "submit", strokes }, { now: 1 });
      if (!r.ok) throw new Error(r.message);
      return draw.score(r.state, 100);
    };
    // Two outlines are close, but the logo's small square is solid (Khai, 2026-12-31:
    // "100 from just two squares, that's not good"): only filling it in earns full marks.
    const outlines = scored(logo);
    expect(outlines).toBeGreaterThan(55);
    expect(outlines).toBeLessThan(88);
    const fill: Point[] = [];
    for (let y = 112; y <= 238; y += 6) fill.push([108 / 400, y / 400], [252 / 400, y / 400]);
    expect(scored([logo[0]!, fill, logo[1]!])).toBeGreaterThan(90);
    // Going over each line again, a little off, still reads as one line each (2026-12-31:
    // retraced squares scored 0).
    const nudge = (s: Point[], d: number) => s.map(([x, y]): Point => [x + d, y + d]);
    const twice = logo.flatMap((s) => [s, nudge(s, 0.008)]);
    expect(Math.abs(scored(twice) - outlines)).toBeLessThan(12);
    // The big square drawn as the logo's ring, both its edges, with the dark square
    // filled in where it shows, scores well too.
    const ring = [rounded(150, 145, 380, 370), rounded(190, 185, 340, 330)];
    expect(scored([logo[0]!, fill, ...ring])).toBeGreaterThan(70);
    const done = draw.move(s, c, { type: "submit", strokes: logo }, { now: 1 });
    if (!done.ok) throw new Error(done.message);
    const one = draw.move(
      s,
      c,
      { type: "submit", strokes: [rounded(100, 100, 260, 250)] },
      { now: 1 },
    );
    if (!one.ok) throw new Error(one.message);
    expect(draw.score(one.state, 100)).toBeLessThan(40);
    const r = seededRandom(5);
    const scribble = [Array.from({ length: 200 }, (): Point => [r() * 64, r() * 64])];
    expect(drawShare(matchFor(scribble, "obviant-logo"), OBVIANT_LOGO)).toBeLessThan(0.2);
  });
});
