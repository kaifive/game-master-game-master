# 27: Showdowns: turn games (Memory Path, Present Shuffle, Snowball)

**Status:** Done (blind-reviewed 2026-11-18: `docs/reviews/showdowns.md`)
**Backlog:** M3
**Depends on:** 11, 24

## Summary

Four showdowns where teams take turns, so who goes first matters and is rotated: cross a path from memory, pick shuffled presents, race to hit a target, and claim land with block pieces.

## Behavior

Every game here follows spec 24: the host's steps, Who's played, the TV demo, 1 to 6 teams, fair play (shared leads, shared clock starts, secret answers), points to teams through the ledger, a mock play-test suite and a blind review.

### Turn-based showdowns

1. In the turn-based showdowns (Present Shuffle, Snowball), turns pass on their own inside the game, and the team sends up a new teammate for each turn, tracked by the host in Who's played (spec 24). In Memory Path, one player crosses for the team each round.

### Memory Path (`path`)

1. Content: grid size (default 5 wide × 9 tall), a level per round (path length and how long it takes to light, a clearly longer path each round: 11 squares over 5.2 s, then 14 over 6.2 s, 17 over 7.4 s, 18 to 19 over 7.6 s, then 19 to 20 over 7.8 s, about as long as a clean path on the board gets; the last level repeats; Khai, 2026-12-18, lengthened 2026-12-19 because a path with no more than 4 squares in a line turns at least twice, so the shortest is 11), seconds per step (default 5), and the finisher's points (left out: the round's share of 150). Each round is harder than the last (Khai, 2026-11-18). The path comes from the seed: it starts on the bottom row, moves one square up, left or right at a time, never back on itself, and ends on the top row. It's one clean line: no square touches an earlier one except the square before it, so there are no blocks or forks to puzzle over (blind review). It never has more than 4 squares in a straight line, the square it turns on counted in both lines (Khai, 2026-12-19: he counts squares, so that's 3 steps the same way at most).
2. At least three rounds, in whole laps of the table so every team leads equally often (two teams play 4, three play 3, four play 4) (spec 24, "Fair for every team"; Khai, 2026-11-24), each with a new path. Show: the path lights up one square at a time on the TV, drawn on the TV's own clock every frame so nothing blinks or jumps between polls, then the whole path stays up for 3 s more ("Take a good look!"), then hides (Khai, 2026-12-18). Phones show "Watch the TV" while it lights up and never get the path. The TV gets the path a moment before the start, so its first square lights on time rather than a poll late, and it hides the path by its own clock the moment the show ends (Khai, 2026-12-19: "refresh blink"). Teams cross one at a time; the order rotates each round so every team goes first equally often (the team going first has nothing lit to learn from).
3. A team's turn: the team starts on the path's first square, given and lit on the TV. The phone is just three big arrows, up, left and right (no grid to scroll); the player watches the TV and steps along the path (Khai, 2026-11-24). Each step must be made within the step time. **A wrong square, or running out of time, knocks the team out**; the TV marks how far they got and says so for 2.5 s ("Time's up for Reds!" or "Reds stepped off the path!") before the next team starts, and the next team's phone says "You're next: get ready!". The crossing team's square right now is filled with its team color, so the room can see where it is. On the TV what's happening sits above the board and the teams in turn order sit centered below it, the team crossing picked out, like Snowball (Khai, 2026-12-18). The squares a team got right stay lit for the teams after them, so each try makes it easier for the next, and **the next team carries on from the last right square**, not from the bottom (Khai, 2026-12-19). The phone takes every arrow tapped, even while the last step is still on its way, and sends them in order; a step that ends the team's turn drops the rest. While Memory Path is played the TV fetches every 300 ms, and every screen fetches again the moment a step's time runs out or the next team starts, so a step shows on the TV at once (Khai, 2026-12-19: "memory path laggy").
4. **Points per round, of its share of 150 (50 with three teams): across, all of it; otherwise 10% for taking part plus up to 60% by the squares the team got itself, out of those left when it started, so one wrong arrow scores 5 of 50 and one square short of across about 33** (Khai, 2026-11-25; it was 80% for any right square and half for none). A team carrying on from another's squares isn't paid for them. The round ends when a team crosses or every team is out. The results show the whole path.

### Present Shuffle (`shuffle`)

1. Content: presents by round (default 6, then 9, then 16, a full square each time, the last repeating, and always one more than teams; Khai, 2026-12-18), point values (default 10 to 100 scaled so the best is the round's share of 150, dealt from the seed), seconds shown (default 4), shuffle time (default 5 s), swaps (default 10, two more each round), seconds per pick (default 15). Every present is wrapped the same, on the TV and the phones, so only following it tells them apart (Khai, 2026-11-24).
2. Show: the presents appear with their points showing, then the lids close and they shuffle around the TV, where everyone can follow them.
3. At least three rounds, in whole laps of the table so every team leads equally often (two teams play 4, three play 3, four play 4) (spec 24, "Fair for every team"; Khai, 2026-11-24), each with fresh presents. Picking: each team picks one present per round, in turn; who picks first rotates so every team picks first equally often. On a team's turn the phone shows the presents where they now stand; the player taps one, and the TV opens it: those points go to the team, and the present is gone for everyone. Too slow: no present that round, and the TV says "Time's up for Reds!" for 2.5 s before the next team's turn starts (Khai, 2026-12-18). On the TV what's happening sits above the presents, the presents are centered, and the teams in turn order sit centered below them, the team picking picked out.
4. Presents left over open at the end of the round for show. **Points: the present a team picked. The best present is worth the round's share of 150 (50 with three teams), the others in step** (ADR-045).

### Snowball (`to21`)

1. At least three rounds, in whole laps of the table so every team leads equally often (two teams play 4, three play 3, four play 4) (spec 24, "Fair for every team"; Khai, 2026-11-24). **Each round has its own target** (Khai, 2026-12-19, reversing 2026-11-25's "21 every round": "between rounds it is a diff target number, dont go too large where it will take too long to finish the game or too small where not everyone goes"). The target comes from the seed, from 3 to 5 a team: at least 3 × teams (never under 10), so even adding 3 every turn each team gets a turn before it's reached; at most 5 × teams (and always at least 6 above the lowest), about two and a half laps at the usual two a turn, so a round stays short. With 4 teams that's 12 to 20; with 6, 18 to 30. No target comes up twice in a game. The TV shows the target beside the snowball ("Make exactly 17"). A fixed `target` in the content overrides it. A shared snowball count starts at 0. Teams take turns in order, and a different team starts each round, so every team starts equally often. On the TV each number on the track fills in the color of the team that added it. The snowball holds the middle of the screen from the start; the last turns list beside it without moving it (Khai, 2026-12-18).
2. On its turn a team adds 1, 2 or 3 to the count (a choice that would go past the target is off), within 10 s; too slow adds 1.
3. **The team that makes the count exactly the target wins the round's share of 150 (50 with three teams); every other team gets half of it (25)** (Khai, 2026-11-24).

(Land Mass was removed after play-testing: its controls were too hard on a phone, ADR-044.)

## Data

Each game's content is validated in the event file and its round state lives in the live session (spec 11). Seeds come from the session, so a round can be replayed in tests.

## UI

- **TV:** the round as described above, then the reveal with every team's answer and points.
- **Captain phone:** one clear control for the round; locked and waiting states.
- **Demo:** each game's looping TV demo and one line of text (spec 24).

## Acceptance criteria

- [x] AC-1: Memory Path deals a path from the seed (bottom to top, up/left/right, never doubling back, never more than 4 squares in a straight line: Khai, 2026-12-19), hides it after showing it, plays at least three rounds in whole laps with a new path that's clearly longer each round, lit one square at a time and then held whole, starts each team on the first square and takes up, left or right steps, and an order that rotates so each team goes first equally often, knocks a team out on a wrong square or a slow step and says so before the next team starts, keeps their right squares lit for the next teams, and pays the round's share of 150 to a team that crosses and, to the rest, 10% plus up to 60% by how far along the path they got.
- [x] AC-2: Present Shuffle shows seeded values, covers and shuffles them on the TV, plays at least three rounds in whole laps with 6, then 9, then 16 presents and one pick each, first pick rotating so each team picks first equally often (each picked present gone for everyone, a slow pick getting nothing, with "Time's up" said before the next team picks), and pays the picked present's value, the best worth the round's share of 150.
- [x] AC-3: Snowball plays at least three rounds in whole laps with each team starting equally often, takes 1, 2 or 3 per turn (never past the target, 1 if too slow), and pays the round's share of 150 to the team that makes the target exactly and half of it to every other team.
- Retired with Land Mass (ADR-044): AC-4.
- [x] AC-5: Snowball deals each round a different target from the seed, between 3 and 5 a team (at least 10, at least 7 to choose from), so every team gets a turn and a round stays short.
- [x] AC-6: In Memory Path a team that goes out leaves its right squares lit and the next team carries on from the last of them; each team scores only the squares it got itself, out of those left when it started.
- [x] AC-7: Memory Path keeps up: the phone sends every arrow tapped, in order, even mid-step, dropping the rest when a step ends the turn; the TV polls every 300 ms while it's played, every screen fetches again when a step's time runs out or the next team starts, and the TV has the path before the start and hides it by its own clock when the show ends.

## Tests

- Unit: each game's dealing and scoring from a seed, and its edge rules.
- Play tests: `lib/live/games/turns.test.ts` on spec 24's bot harness: 1, 2, 3, 4, 5 and 6 teams; perfect, random, cautious, reckless, silent, late and dropped-out teams; ties. Every run also checks each team led the same number of times.
- Component: the TV view and the phone controller for each game.
- E2E: covered by the shared showdown e2e (`e2e/showdowns.spec.ts`) for the engine; turn games wait on every team's turn, so their controls are covered by component tests instead.
- Gallery: `/dev/ui/showdowns?game=path|shuffle|to21&moment=…&on=phone&as=t2` shows any team's phone mid-turn.
- Blind review: findings and fixes in `docs/reviews/showdowns.md`.

## Out of scope

- Other showdown types (`docs/reference/game-ideas.md`).
