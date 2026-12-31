import type { GameConfig } from "@/lib/events";
import { previewTrivia } from "./previews-trivia";

/**
 * The games anyone can try at /games (spec 37). Generic and arcade themed
 * (Khai, 2026-12-31): nothing from one event and no season. Solo games only: no team showdowns, and
 * none that need a host or a venue.
 */
export type PreviewGame = Pick<GameConfig, "id" | "type" | "title" | "content">;

/**
 * Best first (Khai, 2026-12-31: "order by the best games"), from the holiday
 * party (2026-12-19, 50 players): runs per player, with games most people
 * maxed out quickly moved up, since a 100 leaves nothing to replay for. Games
 * that party didn't have go last.
 */
export const PREVIEW_GAMES: readonly PreviewGame[] = [
  {
    id: "t-timer",
    type: "timer",
    title: "T-Timer",
    content: { fromSeconds: 1.2, toSeconds: 1.25 },
  },
  {
    id: "color-matcher",
    type: "color",
    title: "Color Matcher",
    // The color shows for 2 s first, so there's nothing to guess (S37-AC6).
    content: { target: "#FF6B35", prompt: "Find the color you just saw", glimpseMs: 2000 },
  },
  { id: "trivia", type: "trivia", title: "Trivia", content: previewTrivia },
  {
    id: "stack-attack",
    type: "stacker",
    title: "Stack Attack",
    content: { rows: 12, width: 7, look: "arcade" },
  },
  {
    id: "quick-draw",
    type: "draw",
    title: "Quick Draw",
    content: { prompt: "Draw a five-pointed star", reference: "star" },
  },
  { id: "tap-masher", type: "taps", title: "Tap Masher", content: {} },
  { id: "block-fit", type: "blocks", title: "Block Fit", content: {} },
  {
    id: "secret-word",
    type: "word",
    title: "Secret Word",
    content: {
      answers: [
        "PLANT",
        "BEACH",
        "SMILE",
        "PIZZA",
        "MUSIC",
        "LIGHT",
        "HOUSE",
        "CHAIR",
        "BREAD",
        "TRAIN",
        "SPACE",
        "DANCE",
        "GAMES",
        "PARTY",
        "STORM",
        "HAPPY",
        "RIVER",
        "CLOUD",
        "APPLE",
        "TIGER",
        "ROBOT",
        "PIXEL",
        "LEVEL",
        "SCORE",
        "BONUS",
        "QUEST",
      ],
    },
  },
  { id: "rapid-recall", type: "recall", title: "Rapid Recall", content: { look: "arcade" } },
  { id: "pathfinder", type: "trail", title: "Pathfinder", content: {} },
  { id: "picture-slide", type: "slide", title: "Number Slide", content: {} },
  { id: "fly-by", type: "flyby", title: "Fly-by Count", content: { look: "arcade" } },
  { id: "bubble-sum", type: "snowsum", title: "Bubble Sum", content: { look: "arcade" } },
  { id: "arrow-angle", type: "staffangle", title: "Arrow Angle", content: { look: "arcade" } },
  { id: "cut-the-ribbon", type: "ribbon", title: "Cut the Ribbon", content: {} },
];

/**
 * A visitor's one line where the game library's pitch is written for the host
 * (options like "can play a video") or for another version of the game.
 */
export const PREVIEW_PITCHES: Readonly<Record<string, string>> = {
  taps: "Tap as fast as you can for a few seconds.",
  trail: "Draw one path through every square, hitting the numbers in order.",
  blocks: "Drag and turn pieces to fill the board exactly.",
  flyby: "Coins fly past: count them all, by eye.",
  snowsum: "Bubbles marked +3, -2 or x2 pop up one at a time; keep the running total.",
  draw: "Draw a shape from memory; a judge scores how close it is.",
  slide: "The classic sliding tile puzzle: put the numbers back in order.",
  staffangle: "Turn an arrow to an angle like 35 degrees by eye.",
};
