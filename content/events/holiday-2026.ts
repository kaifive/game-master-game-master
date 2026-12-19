import type { EventConfig } from "@/lib/events";
import { holidayTrivia } from "./holiday-2026-trivia";
import { wushuTrivia } from "./holiday-2026-wushu-trivia";

/** The Nova Wushu Holiday Party. Started and ended by hand from Controls (ADR-024). */

/** Club photos for Block Fit (Khai, 2026-11-14), cropped 5:4 by Khai, in public/events/holiday-2026/puzzles. */
const PUZZLE_PHOTOS = [
  ["pan-am", "The team with the flag at the Pan American Championships"],
  ["pisco", "The club in uniform outside Pisco y Nazca"],
  ["trials-cup", "The club at the Presidential Wushu Cup and Team Trials"],
  ["team-trials", "The club at the USA National Team Trials"],
  ["mall", "The club posing at the mall show"],
] as const;

export const holiday2026: EventConfig = {
  slug: "holiday-2026",
  name: "Nova Wushu Holiday Party",
  host: "Khai",
  style: { pack: "judges-table", variant: "winter", colorMode: "dark" },
  kind: "event",
  joinCode: "WUSH7",
  joinPolicy: "open",
  scoring: "both",
  restartsPerDevice: 1,
  // Giving points to a team is off for the party (Khai, 2026-11-24).
  soloGamePoints: 100,
  // The TV's slideshow: Khai's "Tv photos" folder, shared as anyone with the link (spec 35).
  photosFolder: "https://drive.google.com/drive/folders/1Ux3XNSEtZWCzxilh48e4On-m6mppwrXT",
  // Guests upload here; its "(File responses)" folder goes inside photosFolder (Khai, 2026-12-19).
  photoForm:
    "https://docs.google.com/forms/d/e/1FAIpQLSdX-cYKBd3T1dKSGr1BRvFFlM9zHtR0sZIi1gqPYXdSQUVbrw/viewform",
  // The guest list (spec 36). Public on purpose (Khai, 2026-12-17): anyone with this link can read it.
  guestSheet:
    "https://docs.google.com/spreadsheets/d/1PoRvCEPeOumSOG-4nOY_7eqLdLPHaFHnKEcZCzHQ8b0/edit",
  // Games can be played again; each player's best run counts. Decide before the party.
  replayable: true,
  games: [
    {
      id: "trivia",
      type: "trivia",
      title: "Holiday Trivia",
      mode: "solo",
      visibility: "listed",
      content: holidayTrivia,
      scoring: { awardTo: "player" },
      // Open now for testing. Decide before the party (runbooks/event-checklist.md).
      alwaysOpen: true,
    },
    {
      // Spec 19: every answer is a wushu word; the instructions don't say so (Khai, 2026-11-13).
      id: "secret-word",
      type: "word",
      title: "Secret Word",
      mode: "solo",
      visibility: "listed",
      content: {
        answers: [
          "SPEAR",
          "SWORD",
          "STAFF",
          "BLADE",
          "FLOOR",
          "HORSE",
          "FRONT",
          "PUNCH",
          "BLOCK",
          "SWEEP",
          "SPLIT",
          "LOTUS",
          "JUMPS",
          "FORMS",
          "KICKS",
          "PALMS",
          "FISTS",
          "COACH",
          "JUDGE",
          "MEDAL",
          "SCORE",
          "STEPS",
          "STAND",
          "SPINS",
          "FLIPS",
          "WUSHU",
          "NANDU",
          "TAOLU",
        ],
      },
      scoring: { awardTo: "player" },
      alwaysOpen: true,
    },
    {
      // Khai, 2026-11-13: club facts and rule codes, apart from the easy holiday set.
      id: "wushu-trivia",
      type: "trivia",
      title: "Wushu Trivia",
      mode: "solo",
      visibility: "listed",
      content: wushuTrivia,
      scoring: { awardTo: "player" },
      alwaysOpen: true,
    },
    // Quick games (spec 16). Open now for testing, like trivia; decide before the party.
    ...(
      [
        ["t-timer", "timer", "T-Timer", { fromSeconds: 1.2, toSeconds: 1.25 }],
        // Every tap plays the next frame of Coach's spear form (Khai, 2026-11-14): 50 frames
        // sampled evenly from the 2009 Team Trials video, one sprite sheet (scripts/film-sheet.sh).
        [
          "tap-masher",
          "taps",
          "Tap Masher",
          {
            // Plays like video (Khai, 2026-11-14): every other frame of the form's first
            // 11.5 s, 172 in all. 50 taps earns all the points; the film is just for show.
            seconds: 5,
            target: 50,
            film: {
              sheet: "/events/holiday-2026/tap-form/coach-form.jpg",
              frames: 172,
              columns: 10,
              width: 256,
              height: 192,
              intro: "Help Coach with the beginning movement!",
              alt: "Coach's spear form at the 2009 US Wushu Team Trials",
            },
          },
        ],
        [
          "pathfinder",
          "trail",
          "Pathfinder",
          {
            size: 7,
            checkpoints: 8,
            floor: "carpet",
            // Danny stands on 1 and walks the trail (Khai, 2026-11-14).
            runner: {
              src: "/events/holiday-2026/danny.png",
              alt: "Danny",
              name: "Danny",
              intro: "Help Danny hit all his jumps!",
            },
          },
        ],
        ["stack-attack", "stacker", "Stack Attack", { rows: 12, width: 7 }],
        ["rapid-recall", "recall", "Rapid Recall", {}],
      ] as const
    ).map(([id, type, title, content]) => ({
      id,
      type,
      title,
      mode: "solo" as const,
      visibility: "listed" as const,
      content,
      scoring: { awardTo: "player" as const },
      alwaysOpen: true,
    })),
    {
      // Spec 18: the target is the logo's purple (public/events/nova-wushu-logo.png).
      id: "color-matcher",
      type: "color",
      title: "Color Matcher",
      mode: "solo",
      visibility: "listed",
      content: { target: "#882E7E", prompt: "Pick the color of the Nova Wushu logo" },
      scoring: { awardTo: "player" },
      alwaysOpen: true,
    },
    {
      // Spec 18: judged against the logo's outline (lib/games/draw/nova-logo.ts).
      id: "quick-draw",
      type: "draw",
      title: "Quick Draw",
      mode: "solo",
      visibility: "listed",
      content: {
        prompt: "Draw the Nova Wushu logo from memory",
        reference: "nova-logo",
        // The logo's purple, on white (Khai, 2026-11-14).
        ink: "#882E7E",
      },
      scoring: { awardTo: "player" },
      alwaysOpen: true,
      // ADR-032: each drawing is kept in Blob for the host (Controls → Drawings).
      keepDrawings: true,
    },
    {
      // Spec 21: the 3×3 sliding tile puzzle (Khai, 2026-11-14).
      id: "number-slide",
      type: "slide",
      title: "Picture Slide",
      mode: "solo",
      visibility: "listed",
      // The logo instead of numbers, on white (Khai, 2026-11-14).
      content: {
        size: 3,
        images: [{ src: "/events/nova-wushu-logo.png", alt: "The Nova Wushu logo" }],
      },
      scoring: { awardTo: "player" },
      alwaysOpen: true,
    },
    {
      // Spec 22: fit the pieces into the board; tap to turn.
      id: "block-fit",
      type: "blocks",
      title: "Block Fit",
      mode: "solo",
      visibility: "listed",
      // Club photos, 5:4 to fit the board (Khai, 2026-11-14).
      content: {
        width: 5,
        height: 4,
        images: PUZZLE_PHOTOS.map(([name, alt]) => ({
          src: `/events/holiday-2026/puzzles/${name}-board.jpg`,
          alt,
        })),
      },
      scoring: { awardTo: "player" },
      alwaysOpen: true,
    },
    {
      // Spec 17: one guess; points when the host scores it in Controls.
      id: "guessing-jar",
      type: "jar",
      title: "Guessing Jar",
      mode: "solo",
      visibility: "listed",
      // The answer stays in Controls: phones never see it (Khai, 2026-12-19).
      content: { prompt: "Guess how many gummy bears are in the jar!", answer: 183 },
      scoring: { awardTo: "player" },
      alwaysOpen: true,
    },
    {
      // Spec 17: placeholder codes and spots. Replace them before the party, then print the codes.
      id: "geocache",
      type: "cache",
      title: "Geocache",
      mode: "solo",
      // Off at the party (Khai, 2026-11-15, spec 23); kept for other events.
      visibility: "off",
      content: {
        caches: [
          { id: "c1", label: "Placeholder: by the front door", code: "SNOW1" },
          { id: "c2", label: "Placeholder: under the snack table", code: "HOLLY2" },
          { id: "c3", label: "Placeholder: behind the TV", code: "GIFT3" },
        ],
      },
      scoring: { awardTo: "player" },
      alwaysOpen: true,
    },
    {
      // Spec 20: the host rates each photo in Controls (Khai, 2026-11-13).
      id: "spot-and-snipe",
      type: "photo-challenge",
      title: "Spot and Snipe",
      mode: "solo",
      visibility: "listed",
      content: {
        prompt: "Snipe a photo of Coach. The funnier, the more points!",
        // One chance: make it count (Khai, 2026-11-13).
        maxPhotos: 1,
      },
      scoring: { awardTo: "player" },
      alwaysOpen: true,
    },
    {
      // A team game: the captain plays on their phone for the team (spec 03). Placeholder questions.
      id: "team-trivia",
      type: "trivia",
      title: "Team Trivia",
      mode: "solo",
      phase: "team",
      // Off at the party (Khai, 2026-11-15, spec 23); kept for later.
      visibility: "off",
      content: holidayTrivia,
      scoring: { awardTo: "team" },
    },
    // Showdowns (specs 24 to 28): team games the host runs on the TV; captains' phones are
    // the controllers. Hidden from the phones' list: the "Live now" banner leads there.
    // In the order Controls lists them (Khai, 2026-12-19: "too similar next to each
    // other"): no two of a kind back to back (count, stop, nerve, turns, perception), an
    // easy watch-and-count opener, the social Share or Snatch mid-night, and a tense
    // turn-by-turn finish.
    ...(
      [
        ["flyby", "Fly-by Count"],
        ["auction", "Auction"],
        ["path", "Memory Path"],
        ["staffangle", "Staff Angle"],
        ["blindstop", "Blind Stop"],
        ["snatch", "Share or Snatch"],
        ["snowsum", "Snow Sum"],
        ["shuffle", "Present Shuffle"],
        ["ribbon", "Cut the Ribbon"],
        ["stockings", "Stocking Stuffer"],
        ["lastsecond", "Last Second"],
        ["to21", "Snowball to 21"],
      ] as const
    ).map(([type, title]) => ({
      id: type,
      type,
      title,
      mode: "live" as const,
      phase: "team" as const,
      visibility: "hidden" as const,
      content: {},
      scoring: { awardTo: "team" as const },
    })),
    // Perception games (spec 28) can also run solo (ADR-040); the solo versions are off
    // until Khai chooses which to put on the menu.
    ...(
      [
        ["staffangle", "Staff Angle"],
        ["ribbon", "Cut the Ribbon"],
      ] as const
    ).map(([type, title]) => ({
      id: `${type}-solo`,
      type,
      title,
      mode: "solo" as const,
      phase: "individual" as const,
      visibility: "off" as const,
      content: {},
      scoring: { awardTo: "player" as const },
    })),
    // Second modes (spec 30, ADR-041): the counting showdowns as solo games, off
    // until Khai puts them on the menu.
    ...(
      [
        ["flyby", "Fly-by Count"],
        ["snowsum", "Snow Sum"],
      ] as const
    ).map(([type, title]) => ({
      id: `${type}-solo`,
      type,
      title,
      mode: "solo" as const,
      phase: "individual" as const,
      visibility: "off" as const,
      content: {},
      scoring: { awardTo: "player" as const },
    })),
    // Spec 12: Who Dis? (Khai, 2026-12-19): a baby or childhood photo with an
    // arrow on someone; teams buzz in and say who it is. The photos are shortcuts
    // in Khai's Who Dis folder to Danny's files, each shared as "anyone with the
    // link" so the TV can show it from Drive (ADR-051). Hidden, so it's only
    // started from Controls. Danny's arrow is on the boy on the right; Jeff's on
    // the baby being held.
    {
      id: "buzzer-round",
      type: "buzzer",
      title: "Who Dis?",
      mode: "live",
      phase: "team",
      visibility: "hidden",
      content: {
        demo: "Who's the arrow on? Wait for green, buzz in, then say who it is!",
        questions: [
          {
            id: "audrey",
            prompt: "Who dis?",
            answer: "Audrey Tran",
            picture:
              "https://drive.google.com/thumbnail?id=1o9boePJgfJJsdn84mEZW9iCdRt02T_ST&sz=w1920",
            pointAt: { x: 54, y: 29, from: "upper-right" },
          },
          {
            id: "jeff",
            prompt: "Who dis?",
            answer: "Jeff Sinor",
            picture:
              "https://drive.google.com/thumbnail?id=1-HNpc_8Z3oNqX78XFdKb2wHioahdpryL&sz=w1920",
            pointAt: { x: 80, y: 23, from: "upper-right" },
          },
          {
            id: "elizabeth",
            prompt: "Who dis?",
            answer: "Elizabeth Le",
            picture:
              "https://drive.google.com/thumbnail?id=1P1H5b6jZJTv9FjmYPk5TI1yXfGdAO2I-&sz=w1920",
            pointAt: { x: 66, y: 15, from: "upper-right" },
          },
          {
            id: "joshua",
            prompt: "Who dis?",
            answer: "Joshua Dai",
            picture:
              "https://drive.google.com/thumbnail?id=1fmYB_8M-Fuq_oBFly-IyphXJXDvIv-_I&sz=w1920",
            pointAt: { x: 80, y: 30, from: "upper-right" },
          },
          {
            id: "stephon",
            prompt: "Who dis?",
            answer: "Stephon Morton",
            picture:
              "https://drive.google.com/thumbnail?id=17EsLX73_maL4oEKrX6FSnH73VfVd5BeX&sz=w1920",
            pointAt: { x: 71, y: 43, from: "upper-right" },
          },
          {
            id: "danny",
            prompt: "Who dis?",
            answer: "Danny Tu",
            picture:
              "https://drive.google.com/thumbnail?id=1JQZjw3uY66kTcZU_yjBC-n03-fd1mCT_&sz=w1920",
            pointAt: { x: 80, y: 20, from: "upper-right" },
          },
        ],
      },
      scoring: { awardTo: "team" },
    },
    {
      id: "jeopardy",
      type: "jeopardy",
      title: "Jeopardy",
      mode: "live",
      phase: "team",
      // Off at the party (Khai, 2026-11-15, spec 23); kept for later.
      visibility: "off",
      content: {},
      scoring: { points: 0, awardTo: "team" },
    },
  ],
};
