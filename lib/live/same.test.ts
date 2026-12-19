import { describe, expect, it } from "vitest";
import { keepSame } from "./same";

describe("keeping unchanged parts of a fresh reply (spec 11)", () => {
  it("S11-AC9: an unchanged part of the view keeps its identity, a changed part is new", () => {
    const old = {
      serverNow: 1,
      game: { order: ["a", "b"], board: { x: 1 } },
      teams: [{ id: "t1" }],
    };
    const fresh = {
      serverNow: 2,
      game: { order: ["a", "b"], board: { x: 2 } },
      teams: [{ id: "t1" }],
    };
    const out = keepSame(old, fresh);
    expect(out).toEqual(fresh);
    expect(out.teams).toBe(old.teams);
    expect(out.game.order).toBe(old.game.order);
    expect(out.game.board).not.toBe(old.game.board);
    expect(out).not.toBe(old);
    // Nothing changed at all: the very same object comes back.
    const same = { ...old, game: { ...old.game } };
    expect(keepSame(old, same)).toBe(old);
    expect(keepSame(null, fresh)).toBe(fresh);
    expect(keepSame([1, 2], [1, 2, 3])).toEqual([1, 2, 3]);
  });
});
