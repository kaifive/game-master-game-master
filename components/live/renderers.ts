import { buzzerRenderer } from "./games/buzzer";
import { flybyRenderer } from "./games/flyby";
import { auctionRenderer, snatchRenderer, stockingsRenderer } from "./games/nerve";
import { ribbonRenderer, staffangleRenderer } from "./games/perception";
import { snowsumRenderer } from "./games/snowsum";
import { blindstopRenderer, lastsecondRenderer } from "./games/stops";
import { pathRenderer, shuffleRenderer, to21Renderer } from "./games/turns";
import type { LiveRenderer } from "./types";

/** Each showdown type's TV view, phone controller and demo (specs 25 to 27). */
/** What someone in the room calls out in each game's demo, under the drawn TV (Khai, 2026-11-24). */
const SAYS: Readonly<Record<string, string>> = {
  flyby: "5!",
  snowsum: "10!",
  blindstop: "Stop!",
  lastsecond: "Not yet… now!",
  auction: "Bid 7!",
  stockings: "One more!",
  snatch: "Share!",
  path: "Left, then up!",
  shuffle: "That one!",
  to21: "Plus 3!",
  staffangle: "A bit more!",
  ribbon: "Cut here!",
  buzzer: "Buzz!",
};

/** How each game's answer goes in, under the demo: the room talks, the captain's phone answers (Khai, 2026-12-18). */
const PHONE = "Talk it over, then your captain puts it in on their phone.";
const HOWS: Readonly<Record<string, string>> = {
  flyby: PHONE,
  snowsum: PHONE,
  blindstop: "Your captain taps Stop on their phone.",
  lastsecond: "Your captain taps Stop on their phone.",
  auction: "Your captain picks the bid on their phone.",
  stockings: "Your captain taps Open or Bank on their phone.",
  snatch: "Your captain taps Share or Snatch on their phone.",
  path: "Your captain steps with the arrows on their phone.",
  shuffle: "Your captain taps the present on their phone.",
  to21: "Your captain taps +1, +2 or +3 on their phone.",
  staffangle: "Your captain turns the staff on their phone.",
  ribbon: "Your captain taps where to cut on their phone.",
  buzzer: "Your captain buzzes on their phone; then answer out loud.",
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

/** Each showdown type's TV view, phone controller, demo and the demo's call-out (specs 24 to 31). */
export const LIVE_RENDERERS: Readonly<Record<string, LiveRenderer>> = Object.fromEntries(
  Object.entries(SCREENS).map(([type, r]) => [
    type,
    {
      ...r,
      ...(SAYS[type] ? { say: SAYS[type] } : {}),
      ...(HOWS[type] ? { how: HOWS[type] } : {}),
    },
  ]),
);
