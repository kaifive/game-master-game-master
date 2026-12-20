import type { EventConfig, GameConfig } from "@/lib/events";
import { holidayTrivia } from "./holiday-2026-trivia";
import { obviantTrivia } from "./obviant26-trivia";

/**
 * Obviant Holiday Arcade (Khai, 2026-12-20): the holiday solo games shared
 * with Obviant. Not a night with a host: no teams phase, no TV, no raffle. A
 * link with the join code filled in (/join/BVANT) is all anyone needs.
 */

/** Played solo and scored per player, open whenever someone has the link. */
const solo = <C>(id: string, type: GameConfig["type"], title: string, content: C) => ({
  id,
  type,
  title,
  mode: "solo" as const,
  phase: "individual" as const,
  visibility: "listed" as const,
  content,
  scoring: { awardTo: "player" as const },
  alwaysOpen: true,
});

export const obviant26: EventConfig = {
  slug: "obviant26",
  name: "Obviant Holiday Arcade",
  host: "Khai",
  style: { pack: "judges-table", variant: "winter", colorMode: "dark" },
  kind: "event",
  joinCode: "BVANT",
  joinPolicy: "open",
  scoring: "individual",
  restartsPerDevice: 1,
  soloGamePoints: 100,
  replayable: true,
  // No raffle: the arcade has no party night to draw at (S34-AC9).
  raffle: false,
  games: [
    solo("trivia", "trivia", "Holiday Trivia", holidayTrivia),
    solo("obviant-trivia", "trivia", "Obviant Trivia", obviantTrivia),
    // Obviant's world (Khai, 2026-12-20): defense acquisition, contracting and data.
    // Every answer is in the game's dictionary.
    solo("secret-word", "word", "Secret Word", {
      answers: [
        "AWARD",
        "FUNDS",
        "FLEET",
        "FORCE",
        "GUARD",
        "RADAR",
        "DRONE",
        "ASSET",
        "AUDIT",
        "BRIEF",
        "GRANT",
        "QUOTE",
        "TREND",
        "CHART",
        "SPEND",
        "PRIME",
        "SCOPE",
        "ORDER",
        "CYBER",
        "INTEL",
        "OFFER",
        "RANGE",
        "SPACE",
        "DATUM",
        "GRAPH",
        "QUERY",
        "PILOT",
        "SONAR",
        "ORBIT",
        "ARMOR",
        "NAVAL",
        "BASES",
      ],
    }),
    solo("t-timer", "timer", "T-Timer", { fromSeconds: 1.2, toSeconds: 1.25 }),
    // A plain tap target (Khai, 2026-12-20: no film).
    solo("tap-masher", "taps", "Tap Masher", {}),
    solo("stack-attack", "stacker", "Stack Attack", { rows: 12, width: 7 }),
    solo("rapid-recall", "recall", "Rapid Recall", {}),
    // The logo's dark blue (Khai, 2026-12-20).
    solo("color-matcher", "color", "Color Matcher", {
      target: "#2A3FFC",
      prompt: "Pick the blue of the Obviant logo",
    }),
    {
      // The two rounded squares of the mark, without the word (lib/games/draw/obviant-logo.ts).
      ...solo("quick-draw", "draw", "Quick Draw", {
        prompt: "Draw the Obviant logo's two squares from memory",
        reference: "obviant-logo",
        ink: "#2A3FFC",
      }),
      keepDrawings: true,
    },
    // Last night's showdowns that also play solo (ADR-040, ADR-041).
    solo("flyby-solo", "flyby", "Fly-by Count", {}),
    solo("snowsum-solo", "snowsum", "Snow Sum", {}),
    // The staff dressed as a candy cane for a crowd that doesn't know wushu (S28-AC9).
    solo("staffangle-solo", "staffangle", "Candy Cane Angle", { look: "candycane" }),
    solo("ribbon-solo", "ribbon", "Cut the Ribbon", {}),
  ],
};
