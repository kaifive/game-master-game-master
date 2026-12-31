import type { GameConfig } from "@/lib/events";
import { holiday2026 } from "./events/holiday-2026";

/**
 * The games anyone can try at /games (spec 37): the holiday party's solo
 * games with its real content, minus those that need a host or a venue, plus
 * the solo versions of the perception and counting games. No team showdowns
 * (Khai, 2026-12-31).
 */
const NEEDS_A_HOST = new Set(["jar", "photo-challenge", "cache"]);
const SOLO_VERSIONS = new Set(["flyby", "snowsum", "staffangle", "ribbon"]);

export type PreviewGame = Pick<GameConfig, "id" | "type" | "title" | "content" | "instructions">;

export const PREVIEW_GAMES: readonly PreviewGame[] = holiday2026.games
  .filter(
    (g) =>
      g.mode === "solo" &&
      g.phase !== "team" &&
      !NEEDS_A_HOST.has(g.type) &&
      (g.visibility !== "off" || SOLO_VERSIONS.has(g.type)),
  )
  .map(({ id, type, title, content, instructions }) => ({
    id,
    type,
    title,
    content,
    ...(instructions ? { instructions } : {}),
  }));

/**
 * A visitor's one line where the game library's pitch is written for the host
 * (options like "can play a video") or for the showdown version.
 */
export const PREVIEW_PITCHES: Readonly<Record<string, string>> = {
  taps: "Tap as fast as you can for a few seconds.",
  trail: "Draw one path through every square, hitting the numbers in order.",
  blocks: "Drag and turn pieces to fill the board exactly.",
  flyby: "Presents fly past: count them all, by eye.",
};
