import { describe, expect, it } from "vitest";
import { previewMove, previewStart, previewTick } from "./preview";

const T0 = 1_000_000;

describe("game previews (spec 37)", () => {
  it("S37-AC2: a preview plays to the end with the game's own rules, scoring the run out of 100", () => {
    const run = previewStart("staffangle", {}, 7, T0);
    expect(run.over).toBe(false);
    const target = (run.state as { tasks: { target: number }[] }).tasks[0]!.target;
    const done = previewMove("staffangle", {}, run.state, { answer: target }, T0 + 1000);
    if (!done.ok) throw new Error(done.message);
    expect(done.run).toMatchObject({ over: true, points: 100 });
  });

  it("S37-AC2: passing time counts as it would on the server, and a bad move says why", () => {
    const run = previewStart("staffangle", {}, 7, T0);
    expect(previewMove("staffangle", {}, run.state, { nope: 1 }, T0 + 10)).toMatchObject({
      ok: false,
    });
    const late = previewTick("staffangle", {}, run.state, T0 + 60_000);
    expect(late).toMatchObject({ over: true, points: 0 });
  });

  it("S37-AC2: Secret Word takes any five-letter guess, with no dictionary in the browser", () => {
    const content = { answers: ["CHEER"] };
    const run = previewStart("word", content, 1, T0);
    const r = previewMove("word", content, run.state, { type: "guess", word: "QZXVY" }, T0 + 10);
    expect(r.ok).toBe(true);
  });
});
