# 28: Perception games (Staff Angle, Cut the Ribbon)

**Status:** Done (agreed with Khai 2026-11-18)
**Backlog:** M3
**Depends on:** 08, 11, 24

## Summary

Two quick games that test how well you judge what you see: which angle, and how far
along. Snow Pile, Sleigh Run and Lion Drum were removed after play-testing (ADR-044).
They're inspired
by perception puzzles like Perceptle (Khai, 2026-11-18), with their own names and the
event's look. Each game can run solo on players' phones or as a team showdown on the
TV; the event file chooses per game (ADR-040).

## User stories

- As a player, I want quick games that reward a sharp eye, with a score that tells me how close I got.
- As the host, I want to run any of these solo or as a showdown, whichever fits the night.

## Behavior

### Every perception game

1. A game deals **tasks** from a seed at a level from 1 (easy) to 3 (hard), and scores an
   answer by **closeness**, from 0 (way off) to 1 (exact). Each game's closeness rule is below.
2. **Solo** (`mode: "solo"`): three tasks in a row, levels 1, 2 and 3. Each task shows,
   then the player answers on their phone within the answer time; after an answer the
   phone shows how close it was ("92% close") for a moment, then the next task starts.
   Points: the game's points times the average closeness, rounded. No answer in time
   counts as 0 for that task. It starts after the 3-2-1 like the other timed games.
3. **Showdown** (`mode: "live"`, spec 24): three rounds, levels 1 to 3. Every team gets
   the same task on the TV and answers on the captain's phone. Points per round: up to
   50 (a round's share of 150) times the team's own closeness, whatever the other teams
   did; no answer scores 0 (ADR-045). The round runs its full answer time: the phone sends
   the staff or the cut as it moves, so every team being in doesn't end it early (Khai,
   2026-12-19).
4. Answers stay secret until the reveal (S24-AC7); the TV shows who has answered.
   Anything that gives the answer away shows only while it's meant to be seen. A TV or
   phone holding a view from before the start shows Get ready until the next one comes,
   which it fetches the moment the round starts.

### Staff Angle (`staffangle`)

1. The screen says an angle ("Set the staff at 35°"). The player turns a wushu staff on
   their phone by dragging it round. There are no buttons to step it, so the angle can't
   be counted out (Khai, 2026-11-24), and no number on screen to read off while
   turning, only a flat floor line to judge from. Solo locks it in; a showdown phone
   sends where the staff is as the time runs out.
2. Levels (Khai, 2026-11-25 and 2026-12-18): round 1 goes up to 180° in multiples of
   15°, with the staff standing on the floor; round 2 up to 360° in multiples of 5°,
   and round 3 up to 360° in whole degrees with less time, both on a full dial that
   turns from a line pointing right. Past 360° the staff is back at 0° (it was round 3
   to 540°; going all the way round was never an answer of its own). Closeness on the
   full dial is the short way round, so 359° is 3° off 2°. At the
   reveal each team's sweep is drawn beside the right one. 15 s to answer, then 12,
   then 9 (Khai, 2026-11-24).
3. Closeness rewards skill (Khai, 2026-11-25): within 2° is full marks, then it falls
   steeply, the square of what's left of the miss up to 27° (5° off is 0.77, 10° off
   0.46, 15° off 0.23, 27° or more 0).

### Cut the Ribbon (`ribbon`)

1. A ribbon stretches across the screen with no marks on it. The screen says where to cut,
   a different way each round (Khai, 2026-12-19, replacing 2026-12-18's numbers only): round 1
   as a fraction in numbers ("Cut it 2/5 of the way along": halves, thirds, quarters, fifths),
   round 2 in words ("Cut it three quarters of the way along": thirds, quarters, fifths and
   eighths), round 3 as a percentage in steps of 5 ("Cut it 35% of the way along", never 50%).
   The player taps where to cut and can move it.
   Solo locks it in; a showdown phone sends the cut after each tap, and the last one before time's up counts.
2. 10 s to answer. The TV's right answer says the cut the way it was asked, with its
   percentage, since the teams' answers are in percent ("It was three quarters (75%) along").
3. Closeness rewards skill (Khai, 2026-11-25): within 1% of the ribbon is full marks,
   then the square of what's left of the miss up to 12% (5% off is 0.40, 12% or more 0).

## Data

Each game's content is validated in the event file: points and the level settings can
be changed. Solo runs keep their state as other solo games do (spec 08); showdown
rounds live in the live session (spec 11).

## UI

- **Phone (solo):** the task, the input, a clear answer timer, and after each answer how
  close it was. The result shows the average closeness.
- **TV (showdown):** the task big enough for the room, who has answered, then the reveal
  with the right answer marked by a white star and each team's drawn on the scene in its color, each team's
  answer, how close, and the points. Staff Angle shows just each team's angle and its
  points, no "% close" (Khai, 2026-12-19).
- **Captain phone (showdown):** the same input as solo, with no Lock in: each change is sent, the last one counts, and a reloaded phone shows it.
- **Demo:** each game's looping TV demo and one line of text (spec 24).

## Acceptance criteria

- [x] AC-1: Each game deals tasks from a seed at levels 1 to 3 that get harder, and scores answers by closeness from 0 to 1 by its own rule.
- [x] AC-2: Solo runs three tasks, levels 1 to 3, with a show phase and an answer window each, scores the game's points times the average closeness, and counts no answer as 0.
- [x] AC-3: Showdowns run three rounds, levels 1 to 3, every team answering the same task, and score each team up to 50 a round on its own closeness, no answer 0.
- [x] AC-4: Nothing that gives an answer away reaches a phone or the TV outside its show time, and answers stay secret until the reveal.
- Retired with Lion Drum (ADR-044): AC-5, phone-timed taps.
- [x] AC-6: The event file can run any perception game solo or as a showdown, and both appear in the game library.
- [x] AC-7: A showdown round runs its full time: the phone sends the staff or the cut as it moves, so every team being in doesn't end the round early (Khai, 2026-12-19).
- [x] AC-10: A perception or counting game played solo is one task, the hardest (Khai, 2026-12-20: "only one round prob the last round that is the hardest"); Fly-by Count solo is round 3's grid with five fewer presents (10 to 20), counting them all. After the answer the phone says what you said and what it was, with no "% close" (Khai, 2026-12-20). Its instructions say so, and the phone shows no round count.
- [x] AC-11: Before a solo task starts, its show's picture (the presents, the snowflakes), or for a game answered straight away its ask (the angle, the cut), comes with the countdown, up to 4 s early, never the question or the answer, so the phone draws it the moment the countdown ends instead of fetching it then (Khai, 2026-12-20: "round 1 fly by laggy").
- [x] AC-12: A solo perception or counting game can wear the arcade look (content `look: "arcade"`, for the game previews, spec 37): the staff is an arrow, Fly-by's presents are gold coins, Snow Sum's snowflakes are bubbles, and every line says so.
- [x] AC-9: Solo Staff Angle can be dressed as a candy cane (content `look: "candycane"`, for crowds who don't know wushu; Khai, 2026-12-20): a red-and-white striped cane with a hook, and every line says candy cane instead of staff.
- [x] AC-8: Staff Angle's reveal on the TV shows each team's angle and its points, not how many percent close it was (Khai, 2026-12-19).

## Tests

- Unit: each game's dealing by level and its closeness rule; the solo and showdown adapters.
- Play tests: the showdown versions on spec 24's harness, 1 to 6 teams, perfect, random, late, silent and dropped-out teams.
- Component: each game's input on the phone, solo and showdown, and the TV views.
- Smoke: every game at every moment on the TV and phones through the dev gallery.

## Out of scope

- Other modes for the existing games: only where they play better (ADR-041, backlog).
