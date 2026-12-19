import { describe, expect, test } from "vitest";
import { tapeFor } from "./slideshow";

const ids = Array.from({ length: 200 }, (_, i) => `photo-${String(i)}.jpg`);

describe("the prints' corner tape (S35-AC20)", () => {
  test("S35-AC20: every print is taped on two, three or four corners, never fewer", () => {
    const counts = new Set(ids.map((id) => tapeFor(id).length));
    expect([...counts].sort()).toEqual([2, 3, 4]);
  });

  test("S35-AC20: two strips go on opposite corners", () => {
    for (const id of ids) {
      const tape = tapeFor(id).map((t) => t.corner);
      if (tape.length === 2)
        expect([
          ["tl", "br"],
          ["tr", "bl"],
        ]).toContainEqual(tape);
    }
  });

  test("S35-AC20: each strip stays within 12 degrees of square, and varies", () => {
    const turns = ids.flatMap((id) => tapeFor(id).map((t) => t.turn));
    expect(Math.max(...turns.map(Math.abs))).toBeLessThanOrEqual(12);
    expect(new Set(turns).size).toBeGreaterThan(15);
  });

  test("S35-AC20: the same photo is taped the same way every time", () => {
    expect(tapeFor("p34.jpg")).toEqual(tapeFor("p34.jpg"));
  });
});
