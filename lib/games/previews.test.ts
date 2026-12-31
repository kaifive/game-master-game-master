import { describe, expect, it } from "vitest";
import { PREVIEW_GAMES } from "@/content/previews";
import { CATALOG } from "./catalog";
import { contentErrors, gameLogic } from "./registry";

describe("the games anyone can preview (spec 37)", () => {
  it("S37-AC1: the party's solo games and the solo perception games, never a showdown or a game that needs a host", () => {
    const types = PREVIEW_GAMES.map((g) => g.type);
    for (const t of [
      "trivia",
      "word",
      "timer",
      "taps",
      "draw",
      "color",
      "flyby",
      "staffangle",
      "ribbon",
      "snowsum",
    ])
      expect(types).toContain(t);
    for (const t of ["jar", "photo-challenge", "cache", "buzzer", "auction", "to21"])
      expect(types).not.toContain(t);
    // Each has a pitch to show in the list.
    for (const t of types) expect(CATALOG.find((c) => c.type === t)?.pitch).toBeTruthy();
    expect(new Set(PREVIEW_GAMES.map((g) => g.id)).size).toBe(PREVIEW_GAMES.length);
    // Generic (Khai, 2026-12-31): nothing from one event.
    const text = JSON.stringify(PREVIEW_GAMES);
    for (const word of [
      "Nova",
      "wushu",
      "Wushu",
      "nova-wushu-logo",
      "/puzzles/",
      "Coach",
      "Danny",
      "logo",
    ])
      expect(text).not.toContain(word);
    // No preview's instructions talk about presents, snow or the holidays (Khai, 2026-12-31).
    for (const g of PREVIEW_GAMES) {
      const logic = gameLogic(g.type);
      const i = logic?.instructions(logic.content.parse(g.content));
      expect(`${i?.title ?? ""} ${i?.lines.join(" ") ?? ""}`).not.toMatch(
        /present|snow|holly|santa|christmas|gift|candy/i,
      );
    }
    // Every game's content is valid for its type.
    for (const g of PREVIEW_GAMES) expect(contentErrors(g.type, g.content)).toEqual([]);
  });
});
