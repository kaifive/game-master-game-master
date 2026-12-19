import { describe, expect, test } from "vitest";
import { tapeFor } from "./slideshow-looks";

const ids = Array.from({ length: 200 }, (_, i) => `photo-${String(i)}.jpg`);

describe("prints look corner tape", () => {
  test("every print is taped on two, three or four corners, never fewer", () => {
    const counts = new Set(ids.map((id) => tapeFor(id).length));
    expect([...counts].sort()).toEqual([2, 3, 4]);
  });

  test("two strips go on opposite corners", () => {
    for (const id of ids) {
      const tape = tapeFor(id).map((t) => t.corner);
      if (tape.length === 2)
        expect([
          ["tl", "br"],
          ["tr", "bl"],
        ]).toContainEqual(tape);
    }
  });

  test("each strip stays within 12 degrees of square, and varies", () => {
    const turns = ids.flatMap((id) => tapeFor(id).map((t) => t.turn));
    expect(Math.max(...turns.map(Math.abs))).toBeLessThanOrEqual(12);
    expect(new Set(turns).size).toBeGreaterThan(15);
  });

  test("the same photo is taped the same way every time", () => {
    expect(tapeFor("p34.jpg")).toEqual(tapeFor("p34.jpg"));
  });
});
