# 08: Game framework

**Status:** Done
**Backlog:** M2
**Depends on:** 01, 02

## Summary

The contract every game type follows (ADR-007): pure logic, a content shape, and a themeable renderer. Scored solo games run their logic on the server through one shared move route, so answers never reach the phone. Trivia (spec 10) is the first game built on it.

## User stories

- As a player, I want to tap a game on the hub, play it, and see my points.
- As Khai, I want to add a new game type without touching the others.

## Behavior

1. A game type lives in `lib/games/<type>/`: `content.ts` (zod schema for the event file's `content`), `logic.ts` (pure), and a renderer in `components/games/<type>/`. The registry (`lib/games/registry.ts`) maps `type` to it. Event files are checked against each game's content schema at build time (spec 01's validator).
2. The logic contract (`GameLogic`):
   - `create(content, ctx)` → the starting state. `ctx` gives `seed` and `now` (ms), so logic stays pure and testable.
   - `view(state, ctx)` → what the phone may see. Never contains answers that haven't been played.
   - `move(state, move, ctx)` → the next state, or an `invalid` result with a message.
   - `isOver(state)`, and `score(state, scoring)` → points earned.
3. A play is one player's run at one game: `plays/{gameId}_{playerId}` (`reference/data-model.md`). The server owns its state.
4. **One play per player per game**, unless the event is `replayable` (one setting for all its games, ADR-026): then **Play again** starts a new run, and the player's score for the game is their **best** run; a worse run never lowers it. Opening a finished game shows your result; in a replayable event, opening it from the games list (**Again**) or tapping **Play again** shows the instructions first, and **Start** begins the new run (Khai, 2026-11-10).
4a. **Instructions first.** Every game opens with an instructions box (the game type's default, or the event file's `instructions` for that game). The play, and any timer, starts only when the player closes it with **Start**, and the game begins at once: no second Start button on the game screen (Khai, 2026-11-10). A replay shows it again; only a resumed run (still in progress) skips it.
4b. **Closing and reopening it** (Khai, 2026-11-14). A tap on the dimmed space around the box, or Escape, closes it without starting; Start stays on the page. An ⓘ by the game's name in the banner opens it again at any time; mid-game it's a reminder whose button goes back to the game (the game keeps running). The player drawer from the footer closes on a tap outside it too.
4c. **Timed games count 3-2-1** (Khai, 2026-11-14). A game scored on time (trivia, T-Timer, Pathfinder, Stack Attack, Rapid Recall, Picture Slide, Block Fit) shows a big 3-2-1 after Start. The run starts on the server at once with `startIn` (at most 5 s), so its clock starts when the count ends, and the wait for the server hides behind the count. Tap Masher keeps its own countdown. The instructions also carry the game's pictures (`preload`, never trivia's), which the phone loads while they're read. **Leaving forfeits the run** (Khai, 2026-11-15): in a replayable event, any run left midway starts over on return (the instructions, then a new run), so no clock runs on while away, and leaving warns that it will. The games list never says Continue: a game left midway says Again. A one-chance game (`once`, such as the jar or a photo) keeps its run and says Play, and so does any game in an event that isn't replayable.
4d. **Loading never shows 0** (Khai, 2026-11-14). Until a phone's scores arrive, the games menu shows pulsing placeholders for the games-scored bar and each score card, and the totals (the player strip and the header) show a placeholder, not 0. The leaderboard and teams tabs show placeholder rows while they load. The "+points" chip that flies to the header is drawn inside the event's theme, so it has the event's colors.
4b. **Same points for every solo game.** The event file sets `soloGamePoints` (the party uses 100); every solo game is worth that, and a solo game may not set its own `scoring.points`. A game's score is its share of those points.
5. Leaving mid-game and coming back resumes the same play. Anything timed keeps running while you're away.
6. **Score once:** when a play ends, its points are fixed and `scored: true` is set in the same transaction. Spec 04 turns that into a ledger award; until spec 04 ships, the points show on the result screen only.
7. A game is playable while the event is `live`, or before the start too when the game is `alwaysOpen` (for testing or warm-ups), by a player on the calling device. Every game closes when the event ends. Before the start it shows "This game opens when the host starts the party."; after the end, "This game has closed."
8. The games list (the **Games** tab, the party page) is one list of every game, in the event file's order, under progress pips: no sections, and a game with no phone screen yet isn't listed (Khai, 2026-11-10). Each row ends in its score card: "–" for a game not played yet, "???" for one played whose score the host gives later (a jar, a photo), the points once scored (Khai, 2026-11-13). The game's own result card reads "???" the same way and says **Play**, **Continue** (started), **Again** (scored, replayable), **Done** or why it's locked, for the active player.
10. **Tabs:** once joined, every event page has a bottom tab bar: **Games**, **Leaderboard**, **Team** (events with teams) and **You**. You opens a player panel: who's playing, their total, and **Not you? Start over** (spec 02). A game page's header has a back arrow to the games before its title, and a result also has **Back to games** beside **Play again** (Khai, 2026-11-10). Leaving a run in progress (by a tab or the back arrow) asks first: the clock keeps running, so the current question may count as wrong.
11. **Header:** a game page shows the game's title in the banner instead of the event name, for more room.
12. **Header total:** the event banner shows the active player's total, the sum of their best scores (until spec 04's ledger), instead of the Live badge. When a run sets a new best, a "+N" chip flies from the score to the total, which then counts up. Under reduced motion it just updates.
9. The game page shows which player is playing and lets the hub's switcher change it.

## Data

- `events/{slug}/plays/{gameId}_{playerId}`: `playerId`, `deviceUid`, `gameId`, `seed`, `state` (game type's, as JSON text), `status: "playing" | "finished"`, `points` (this run), `best` (best finished run), `runs`, `scored`, `startedAt`, `finishedAt`.
- Event config adds `replayable?: boolean`; game config adds `alwaysOpen?: boolean`.
- Every move is a Firestore transaction on the play document, so a double tap can't apply twice: each move carries the step it answers (`step`), and a move for an old step is ignored and returns the current view.

## Routes

All need the device token (spec 02) and an active player on that device.

- `GET /api/events/[slug]/plays?playerId=` → `{ plays: { [gameId]: { status, points } } }` for the hub.
- `POST /api/events/[slug]/games/[gameId]/play` with `{ playerId, again? }` → starts or resumes the play (`again` starts a new run of a finished replayable game): `{ view, status, points, best, step }`.
- `POST /api/events/[slug]/games/[gameId]/move` with `{ playerId, step, move }` → `{ view, status, points }`.
- Errors: `403 FORBIDDEN` (event not live, not this device's player), `404 NOT_FOUND` (event, game, player), `400 BAD_REQUEST` (invalid move).

## UI

Player phone, in the event's pack: game header (title, "Playing as"), the instructions box, the game's renderer, and a result screen where the run's score is held up as a large score card that flips up on its handle (the pack's `ScoreCard`, size `xl`; it just appears under reduced motion), with "Play again" (replayable events). The header's back arrow returns to the games at any time.

## Edge cases

- Double tap: the step check makes the second move a no-op.
- Two phones, same player: impossible, players live on one device.
- Reload mid-question: resumes; the timer didn't stop.
- Event ended mid-play: further moves are refused; points already fixed stay.

## Acceptance criteria

- [x] AC-1: Every game in an event file is validated against its type's content schema, with errors naming the file, game and field.
- [x] AC-2: The move route runs the game's logic on the server; the phone's view never contains an answer it hasn't played, except trivia's scrambled per-question key (ADR-029).
- [x] AC-3: A player has one play per game unless the event is replayable: starting again resumes an unfinished run, and a finished play shows its result instead of a new game.
- [x] AC-4: A play's points are fixed once, when it ends (`scored: true`), and never change after.
- [x] AC-5: A move for an old step (double tap) changes nothing and returns the current view.
- [x] AC-6: Games can be played only while open, by a player on the calling device.
- [x] AC-7: The games list shows every game in one list (a game with no phone screen yet left out), with its score card and Play, Continue, Again, Done or why it's locked, for the active player.
- [x] AC-8: The memory and Firebase play repos pass the same contract.
- [x] AC-9: Every game opens with an instructions box (the type's default or the event's own), and the play and its timer start only when it is closed with Start, with no second Start in the game; a resumed play skips it.
- [x] AC-10: Every solo game is worth the event's `soloGamePoints`; an event file that sets points on a solo game fails validation.
- [x] AC-11: The result screen holds up the final score as a large score card that flips up (it appears at once under reduced motion), with a way back to the games.
- [x] AC-12: In a replayable event, a finished game offers Play again (and Again on the games list), which shows the instructions and then starts a new run; the game's score is the best run, never lowered by a worse one.
- [x] AC-13: Every game is open while the event is live (ADR-049: `alwaysOpen` no longer changes anything) and closes when the night ends.
- [x] AC-14: Event pages have a tab bar (Games, Leaderboard, Team for events with teams, You) marking where you are; leaving a run in progress asks first.
- [x] AC-16: A game page's banner shows the game's title instead of the event name, with a back arrow to the games before it.
- [x] AC-17: Tapping outside the instructions box or pressing Escape closes it, leaving Start on the page; the ⓘ by the game's name opens it again, and mid-game it's a reminder with a way back instead of Start. The player drawer closes on a tap outside too.
- [x] AC-18: A timed game counts 3-2-1 after Start while its run starts with its clock set to start after the count; in a replayable event any run left midway starts over on return (with a warning on leaving), and Secret Word, Pathfinder and Picture Slide deal a different word, path or picture from the run before (Khai, 2026-11-25) and the games list says Again, never Continue; a one-chance game or a game in an event that isn't replayable resumes and says Play; a game's pictures (not trivia's) come with its instructions to load early.
- [x] AC-19: While loading, the games menu, totals, leaderboard and teams show placeholders instead of 0 or nothing, and the flying "+points" chip takes the event's colors.
- [x] AC-15: The header shows the active player's total (sum of best scores) instead of the Live badge; a new best flies from the result to the total, which then counts up (instant under reduced motion).

## Tests

- Unit: registry and content validation, the play service with memory repos and a fake clock.
- Contract: `lib/games/repo.contract.ts` against memory and Firestore emulator.
- Component: hub game states, game page shell.
- E2E: join, play trivia to the end, see the result, reopen it. E2E runs without Firebase; a `gm-dev-status` cookie sets an event's status, honored only by the in-memory backend.

## Out of scope

- Ledger awards (spec 04), team awards and `awardTo: "team"`.
- Open and close times, and the admin opening or closing a game (spec 07).
- Game codes, hidden games and scavenger hunts: spec 15.

## Open questions

- None open.
