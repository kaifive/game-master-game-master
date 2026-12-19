import { describe, expect, test } from "vitest";
import { isPortrait, PAIR_LOOKAHEAD, planSlide, promote, shuffle, syncQueue } from "./order";

/** A seeded random, so a shuffle is the same every run. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];

describe("the slideshow's order (spec 35)", () => {
  test("S35-AC16: each pass is a shuffle of every photo, not the folder's order", () => {
    const random = seeded(7);
    const passes = Array.from({ length: 5 }, () => shuffle(ids, random));
    for (const p of passes) expect([...p].sort()).toEqual(ids);
    // Passes differ from the folder's order and from each other.
    expect(passes.some((p) => p.join() !== ids.join())).toBe(true);
    expect(new Set(passes.map((p) => p.join())).size).toBeGreaterThan(1);
  });

  test("S35-AC16: a new pass never starts with the photo just shown", () => {
    for (let seed = 0; seed < 200; seed++) {
      const random = seeded(seed);
      expect(shuffle(["a", "b"], random, "a")[0]).toBe("b");
      expect(shuffle(ids, random, "c")[0]).not.toBe("c");
    }
    expect(shuffle(["a"], seeded(1), "a")).toEqual(["a"]);
  });

  test("S35-AC16: the queue drops removed photos, slots new ones into this pass, and shuffles on the next pass", () => {
    const random = seeded(3);
    const known = new Set(["a", "b", "c", "d"]);
    // Two left in this pass; "b" left the folder, "e" and "f" are new.
    const q = syncQueue(["b", "c", "d"], ["a", "c", "d", "e", "f"], known, random, { min: 0 });
    expect([...q].sort()).toEqual(["c", "d", "e", "f"]);
    // The pass carries on: c still comes before d.
    expect(q.indexOf("c")).toBeLessThan(q.indexOf("d"));
    // Running short, the next pass goes on the end, not starting with the last photo.
    const next = syncQueue(["d"], ["a", "c", "d"], new Set(["a", "c", "d"]), random, { min: 2 });
    expect(next[0]).toBe("d");
    expect(next.slice(1).sort()).toEqual(["a", "c", "d"]);
    expect(next[1]).not.toBe("d");
    // With an empty queue it starts a pass, avoiding the photo on screen.
    for (let seed = 0; seed < 50; seed++)
      expect(syncQueue([], ["a", "b"], new Set(["a", "b"]), seeded(seed), { last: "a" })[0]).toBe(
        "b",
      );
    expect(syncQueue(["a"], [], new Set(), random)).toEqual([]);
  });

  test("S35-AC17: two portraits share the frame; a landscape or a lone portrait shows alone", () => {
    const ratio: Record<string, number> = { L1: 4 / 3, L2: 16 / 9, P1: 3 / 4, P2: 9 / 16, S: 1 };
    const of = (id: string) => ratio[id];
    expect(isPortrait(3 / 4)).toBe(true);
    expect(isPortrait(1)).toBe(false);
    expect(isPortrait(undefined)).toBe(false);
    expect(planSlide(["L1", "P1"], of)).toEqual({ show: ["L1"], rest: ["P1"] });
    expect(planSlide(["P1", "P2", "L1"], of)).toEqual({ show: ["P1", "P2"], rest: ["L1"] });
    // A portrait a little further on moves up to sit beside it.
    expect(planSlide(["P1", "L1", "S", "P2", "L2"], of)).toEqual({
      show: ["P1", "P2"],
      rest: ["L1", "S", "L2"],
    });
    // Too far ahead, or not loaded yet: it shows alone.
    const far = ["P1", ...Array.from({ length: PAIR_LOOKAHEAD }, () => "L1"), "P2"];
    expect(planSlide(far, of).show).toEqual(["P1"]);
    expect(planSlide(["P1", "X"], of)).toEqual({ show: ["P1"], rest: ["X"] });
    // Never the same photo twice in one frame.
    expect(planSlide(["P1", "P1"], of).show).toEqual(["P1"]);
    expect(planSlide([], of)).toEqual({ show: [], rest: [] });
  });

  test("S35-AC18: a photo that's ready moves ahead of a slow one, which keeps its place after it", () => {
    expect(promote(["slow", "b", "c", "d"], "c")).toEqual(["c", "slow", "b", "d"]);
    expect(promote(["a", "b"], "a")).toEqual(["a", "b"]);
    expect(promote(["a", "b"], "z")).toEqual(["a", "b"]);
  });
});
