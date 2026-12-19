import { buzzerRenderer } from "./games/buzzer";
import { flybyRenderer } from "./games/flyby";
import { auctionRenderer, snatchRenderer, stockingsRenderer } from "./games/nerve";
import { ribbonRenderer, staffangleRenderer } from "./games/perception";
import { snowsumRenderer } from "./games/snowsum";
import { blindstopRenderer, lastsecondRenderer } from "./games/stops";
import { pathRenderer, shuffleRenderer, to21Renderer } from "./games/turns";
import type { LiveRenderer, PhoneDemo } from "./types";

/**
 * The captain's phone beside each game's demo: what it shows and which button
 * gets tapped, so the room sees the answer goes in on one phone (Khai,
 * 2026-12-19: the drawn people with hands up and call-outs were unclear).
 */
const PAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const PHONES: Readonly<Record<string, PhoneDemo>> = {
  flyby: { top: "How many?", field: "5", keys: PAD, tap: 4, cols: 3 },
  snowsum: {
    top: "The total?",
    before: "1",
    field: "10",
    keys: [...PAD.slice(0, 6), "−", "0", "⌫"],
    tap: 7,
    cols: 3,
    loopMs: 6000,
  },
  blindstop: { top: "Stop at 10.00", keys: ["STOP"], tap: 0 },
  lastsecond: { top: "Stop it late!", keys: ["STOP"], tap: 0 },
  auction: {
    top: "Your bid",
    keys: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
    tap: 8,
    cols: 5,
  },
  stockings: { top: "Open or bank?", keys: ["Open", "Bank"], tap: 0, cols: 1 },
  snatch: { top: "In secret", keys: ["Share", "Snatch"], tap: 0, cols: 1 },
  path: { top: "Your step", keys: ["←", "↑", "→"], tap: 1 },
  shuffle: { top: "Your pick", keys: ["gift", "gift", "gift"], tap: 2 },
  to21: { top: "Your turn: 18", keys: ["+1", "+2", "+3"], tap: 2 },
  // These two answer on a drawing, as the real phones do (S24-AC16).
  staffangle: {
    top: "Set the staff at 35°",
    keys: [],
    tap: 0,
    loopMs: 4000,
    scene: { kind: "staff", angle: 35, max: 180, line: "You can change it until time's up." },
  },
  ribbon: {
    top: "Cut it 1/3 of the way along",
    keys: [],
    tap: 0,
    loopMs: 4000,
    scene: { kind: "ribbon", at: 0.34, line: "Tap where to cut. Tap again to move." },
  },
  buzzer: { top: "Green? Buzz!", keys: ["BUZZ"], tap: 0 },
};

/**
 * Who does what, under the demo: the team talks, and its captain's phone is
 * the one that answers (Khai, 2026-12-18, reviewed 2026-12-19 against what
 * each phone really does).
 */
const TYPE_IT = "Talk it over; your captain types the number on their phone.";
const HOWS: Readonly<Record<string, string>> = {
  flyby: TYPE_IT,
  snowsum: TYPE_IT,
  blindstop: "Count in your heads; your captain taps Stop at 10.00.",
  lastsecond: "Your captain taps Stop. Only the last 4 seconds score: the later, the more.",
  auction:
    "Your captain picks your bid in secret. Each number works once a game; tied bids cancel out.",
  stockings: "Each turn, your captain taps Open or Bank.",
  snatch: "Your captain picks Share or Snatch in secret.",
  path: "On your team's turn, your captain steps up, left or right with the arrows.",
  shuffle: "On your team's turn, your captain taps a present. A picked present is gone.",
  to21: "On your team's turn, your captain taps +1, +2 or +3.",
  staffangle: "Your captain drags the staff round on their phone.",
  ribbon: "Your captain taps the ribbon on their phone where to cut.",
  buzzer: "Your captain buzzes on their phone; the first team in answers out loud.",
};

/** What the captain does on their own phone, said there at the intro (Khai, 2026-12-19). */
const YOUS: Readonly<Record<string, string>> = {
  flyby: "When your team agrees, type the number here.",
  snowsum: "When your team agrees, type the total here.",
  blindstop: "Tap Stop when your team thinks it's 10.00.",
  lastsecond: "Tap Stop as late as your team dares.",
  auction: "Pick your team's bid here, in secret.",
  stockings: "Each turn, tap Open or Bank here.",
  snatch: "Pick Share or Snatch here, in secret.",
  path: "On your team's turn, step with the arrows here.",
  shuffle: "On your team's turn, tap a present here.",
  to21: "On your team's turn, tap +1, +2 or +3 here.",
  staffangle: "Drag the staff round here.",
  ribbon: "Tap the ribbon here where to cut.",
  buzzer: "Buzz here when it turns green; then answer out loud.",
};

const SCREENS: Readonly<Record<string, LiveRenderer>> = {
  flyby: flybyRenderer,
  snowsum: snowsumRenderer,
  blindstop: blindstopRenderer,
  lastsecond: lastsecondRenderer,
  auction: auctionRenderer,
  stockings: stockingsRenderer,
  snatch: snatchRenderer,
  path: pathRenderer,
  shuffle: shuffleRenderer,
  to21: to21Renderer,
  staffangle: staffangleRenderer,
  ribbon: ribbonRenderer,
  buzzer: buzzerRenderer,
};

/** Each showdown type's TV view, phone controller, demo and the demo's phone (specs 24 to 31). */
export const LIVE_RENDERERS: Readonly<Record<string, LiveRenderer>> = Object.fromEntries(
  Object.entries(SCREENS).map(([type, r]) => [
    type,
    {
      ...r,
      ...(PHONES[type] ? { phone: PHONES[type] } : {}),
      ...(HOWS[type] ? { how: HOWS[type] } : {}),
      ...(YOUS[type] ? { you: YOUS[type] } : {}),
    },
  ]),
);
