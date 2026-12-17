# Data model

Every Firebase and Blob path. Build paths with `lib/firebase/paths.ts`,
never by hand. Status: **draft**; each spec finalizes its own part.

## Repo: event config

`content/events/<slug>.ts` exports an `EventConfig`:

```ts
type EventConfig = {
  slug: string;              // "holiday-2026"
  name: string;              // "Wushu Holiday Party 2026"
  style: StyleRef;           // { pack: "one-hour-photo", variant?: "holiday", colorMode: "dark" } (ADR-021)
  joinPolicy: "open" | "approval";        // default "open" (ADR-010)
  kind: "event" | "quick";                // quick = one game, code opens it (ADR-020)
  restartsPerDevice: number;              // one player per phone; how often it may start over (ADR-027)
  soloGamePoints: number;                 // every solo game is worth this (spec 08)
  replayable?: boolean;                   // every game can be played again; best run counts (ADR-026)
  blockedNames?: string[];                // extra name-filter words, server-only (spec 02)
  scoring: "individual" | "team" | "both"; // ADR-011
  maxTeams?: number;
  games: Game[];
};

type Game = {
  id: string;                // "daily-word-1", unique in the event
  type: GameType;            // "trivia" | "photo-challenge" | "jeopardy" | ...
  title: string;
  mode: "solo" | "live";
  phase?: "individual" | "team";  // only playable in this phase, if set
  content: unknown;          // validated by the game type's content.ts
  style?: { variant?: string };  // per-game variant override; the pack is the event's
  scoring: { points?: number; awardTo: "player" | "team" };  // solo games take soloGamePoints
  instructions?: { title: string; lines: string[] };  // replaces the type's default box
  alwaysOpen?: boolean;      // playable before the start too
  opensAt?: string;
  closesAt?: string;
  visibility: "listed" | "hidden" | "off"; // hidden: unlisted but its link works; off: not part of the event (spec 23)
  codes?: GameCode[];                      // server-only; never sent to clients
};

type GameCode = {
  code?: string;                           // fixed code, or generated when left out
  action: "open" | "unlock";
  unlockScope?: "player" | "event";        // for unlock
  label?: string;                          // where it's hidden, for the admin: "under the snack table"
};
```

The join code is not in the repo. It is generated at first deploy and kept
in `events/{slug}.joinCode`.

## Firestore: durable records

```
events/{slug}
  status: "upcoming" | "live" | "ended"   set only by the admin (Start, End); missing = upcoming
  phase: "individual" | "team"            both events; missing = individual (spec 03)
  maxTeamSize: number                     set by the host; missing = players ÷ teams
  boardHiddenOnPhones?: boolean           the host hid the standings on phones (S07-AC11)
  boardHiddenOnTv?: boolean               the host hid the standings on the TV
  phase: "individual" | "team"            when scoring is "both"
  joinCode: string                        on the QR poster and display
  adminLastSeenAt: timestamp              for "new since you last looked"

events/{slug}/unlocks/{gameId}_{playerId | "event"}
  via: string                code that unlocked it
  at: timestamp

codes/{code}                 global index, server-only
  slug: string
  target: { kind: "event" } | { kind: "game"; gameId: string }
  action: "join" | "open" | "unlock"
  unlockScope?: "player" | "event"
  active: boolean            false once the event ends

events/{slug}/devices/{uid}
  banned: boolean
  playerId: string | null    the phone's current player (ADR-027)
  playerNickname: string     the current player's name, so most reads need one document
  restarts: number           times it has started over
  playerIds: string[]        every player it has had

events/{slug}/players/{playerId}
  deviceUid: string
  nickname: string
  nicknameKey: string        lower case; accents, spaces and ' - . _ removed (spec 02)
  status: "active" | "pending" | "removed" | "forfeited"   "forfeited" after starting over
  teamId: string | null      set once; only the admin changes it after
  points: number             own points: awards − donations given
  joinedAt: timestamp
  mergedInto?: string

events/{slug}/nicknames/{nicknameKey}
  playerId: string           unique nicknames per event (transaction)

events/{slug}/teams/{teamId}       spec 03, ADR-030
  name: string | null        null until the captain names it ("Team <captain>")
  nameKey: string | null
  color: number              1–8, into --gm-team-N, in order
  captainId: string | null   null if the captain left; the host picks another
  memberIds: string[]
  points: number             the team score, changed only with a ledger entry (like a player's)
  createdAt: timestamp
  (team score = team awards + donations received; members' points don't count)

events/{slug}/teamNames/{nameKey}
  teamId: string             unique team names per event

events/{slug}/ledger/{entryId}      append-only (spec 04)
  kind: "award" | "void"
  points: number             signed: a deduction is a negative award; a void is the opposite of what it voids
  to: { kind: "player" | "team"; id: string }
  from?: { kind: "player"; id: string }   a donation's team award names its giver
  reason: string             "Holiday Trivia", "Holiday Trivia · new best", "Best costume"
  source: { kind: "game" | "manual" | "donation"; id: string }
  voids?: string             entryId this void cancels
  createdAt: timestamp
  createdBy: "server" | "admin"
  Entry ids come from the source (game_{gameId}_{playerId}_{run}), so a retry can't pay twice.
  A donation is two entries in one transaction: donation_{id} (the player, negative) and
  donation_{id}_team (the team), both with source { kind: "donation", id } (S03-AC6).

events/{slug}/plays/{gameId}_{playerId}
  gameId, playerId, deviceUid   for a team game (phase: "team") playerId is the team's id (S03-AC5)
  seed: number               the play's randomness (question draw, answer order)
  state: string              game type's state as JSON text, server-owned
  status: "playing" | "finished"
  scored: boolean            a run has finished
  points: number             this run
  best: number               best finished run: the player's score for the game
  runs: number
  startedAt, finishedAt

events/{slug}/photos/{photoId}
  playerId: string           who took it
  teamId: string | null      set for team challenges
  gameId: string
  promptId: string
  blobUrl: string | null     null after the event is pruned
  blobPath: string           events/{slug}/photos/{photoId}.jpg
  width, height, bytes
  status: "pending" | "approved" | "hidden"
  votes: number              derived
  createdAt, reviewedAt
  archived?: { at: timestamp; backup: string }   ADR-012

events/{slug}/drawings/{drawingId}          ADR-032, kept drawings
  gameId: string
  playerId: string
  run: number                which run of the play
  points: number             what the run scored
  url: string                the SVG in Blob
  createdAt: number          ms

events/{slug}/votes/{gameId}_{promptId}_{playerId}
  photoId: string            one vote per player per prompt
  createdAt
```

## Vercel Blob: files

```
events/{slug}/photos/{photoId}.jpg     shrunk JPEG, about 300 KB
events/{slug}/drawings/{gameId}/{playerId}-{run}-<random>.svg   kept drawing, a few KB
events/{slug}/photos/{gameId}/{playerId}-{photoId}-<random>.jpg   photo challenge (spec 20), kept in the play's state
```

Blob URLs are long and unguessable but public to anyone who has one. Only
send URLs of approved photos to players and the display.

## Realtime Database: live state

```
presence/{slug}/{uid}
  online: true               removed by onDisconnect
  playerId: string | null    the player currently active on this device
  surface: "player" | "display" | "controls"
  lastSeen: server timestamp

leaderboard/{slug}           written only by the server after each ledger entry, one row at a time
  updatedAt
  players/{playerId}: { nickname, teamId, points }
  recent/{time_entryId}: { id, playerId, nickname, points, reason, at, from? }   keyed by time, newest last;
                             playerId and nickname are the team's for team awards; from = a donation's giver
  teams/{teamId}: { name, color, points }     team score; name and color written on every team change

guests/{slug}                spec 32, ADR-047/048: the guest list as one JSON value, changed in
                             transactions by the server; read only by the API
  { guests: [{ id, name, family: string | null, key, checkedIn, checkedInAt: number | null,
               source: "list" | "door", extra: number, won: number }], updatedAt, sheetHash? }
  key = normalized "family|name", for merging uploads
  sheetHash = spec 36: hash of the guest Sheet's CSV at the last merge; an unchanged Sheet writes nothing

live/{slug}.screen           "leaderboard" | "slideshow" | "showdown" | "raffle" (spec 32 adds raffle, spec 35 slideshow)
live/{slug}.raffle           spec 32: { drawId, raffleId, status: "idle" | "flipping" | "landing"
                             | "landed", startedAt, landsAt, winner: { guestId, name } | null,
                             skipped: guestId[] } | null

teams/{slug}                 spec 03, ADR-031: what phones see of teams, as one JSON string
  { phase, maxTeamSize, teams: [{ id, name, named, color, captain, members, room }],
    board: { phones, tv } }   whether the standings show (spec 07)
  Written by the server after every team change; phones poll it instead of reading Firestore.

live/{slug}/settings         admin-set, live display settings
  colorMode: "light" | "dark"   overrides the event file's default, on phones and TV
  displayMode: "leaderboard" | "live" | "slideshow" | "message"
  message?: string

live/{slug}/session          current live session, or null
  id, gameId, type           "jeopardy"
  status: "lobby" | "playing" | "ended"
  board: ...                 type-specific public state
  round: {
    id: string
    status: "idle" | "open" | "locked" | "judged"
    prompt: ...
    openedAt: server timestamp
  }

live/{slug}/captains/{teamId}: { playerId, uid }
  Mirror of captains so RTDB rules can check them
  (RTDB rules cannot read Firestore).

live/{slug}/buzzes/{roundId}/{teamId}
  playerId: string
  at: server timestamp       set with ServerValue.TIMESTAMP; rules enforce it

moments/{slug}/{momentId}    written by the server; the display animates these
  kind: "game-finished" | "lead-change" | "big-donation" | "team-created"
      | "photo-winner" | "phase-change"
  text: string               "Mai finished Daily Word: +100"
  playerId?, teamId?, points?
  at: server timestamp
  Only the last 50 are kept; the display listens to the newest.
```
