# 37: Game previews

**Status:** Ready
**Backlog:** M5
**Depends on:** 08 (solo game engine), 23 (game library)

## Summary

Anyone can try the solo games from the home page, with no event and no code
(Khai, 2026-12-31: "eventually it will be on my resume so I'll want to be able
to preview games"). A preview runs the game's own rules in the browser: no
sign-in, nothing saved, no Vercel function or Firebase call, so previews cost
nothing and can never use up an event's quota. Team showdowns aren't
previewed (Khai: "don't include any aspect of the team showdown").

## User stories

- As a visitor (a recruiter, another club), I want to play the games without
  joining an event, so I can see what Game Master is.
- As Khai, I want previews to cost nothing and never touch an event's data.

## Behavior

1. The home page has **Try the games** beside the code entry; it opens
   `/games`.
2. `/games` lists every previewable game: its name and a one-line pitch, each
   with **Play**. Previews are generic and arcade themed (Khai, 2026-12-31:
   nothing from one event, no season, "more fun and arcade themed"): general
   trivia, Secret Word with everyday words, T-Timer, Tap Masher, Pathfinder,
   Stack Attack, Rapid Recall, Color Matcher (a school bus's yellow), Quick
   Draw (a five-pointed star, judged like the logos), Number Slide, Block Fit,
   and the solo Fly-by Count (coins), Bubble Sum and Arrow Angle in their
   arcade look (S28-AC12). Not Guessing Jar, Photo Challenge or Geocache (they
   need a host or a venue), and no team showdowns.
3. `/games/<id>` shows the game's instructions with **Start**, the same 3-2-1
   countdown where the game has one, then the game's own phone screens.
4. The browser creates the run, applies each move and the passing of time with
   the game's rules (`lib/games`), exactly as the server would. Secret Word
   has no dictionary in the browser, so any five-letter guess is taken.
5. At the end a score card shows the run's points out of 100, the game's
   result line, **Play again** and **Back to games**. Each game's best is kept
   in this browser only (localStorage), and `/games` shows the total of your
   bests and each game's best (Khai, 2026-12-31). Nothing goes to the server.
6. Every preview speaks arcade, never presents or snow: Rapid Recall's squares
   are plain neon tiles and Stack Attack's bars plain blocks (`look: "arcade"`),
   and Color Matcher shows its color for 2 s before the wheel (`glimpseMs`), so
   there's nothing subjective to guess.

## Data

None. The previews' content is in `content/previews.ts`; nothing is written.

## Routes and real-time

Pages only: `/games` and `/games/[game]`. No route handlers.

## UI

The Judges' Table pack in its **arcade** variant: deep indigo, neon pink,
arcade yellow, star points, no snow or holly. The library is a plain list with
one action per game.

## Edge cases

- An unknown id shows a friendly not found with a way back to `/games`.
- Leaving mid-game just leaves: there's nothing to lose.

## Acceptance criteria

- [x] AC-1: The home page links to `/games`, which lists the previewable solo games, each with its name, pitch and Play, and no team showdown, Guessing Jar, Photo Challenge or Geocache.
- [x] AC-2: A preview plays a game to the end in the browser with the game's own rules: it starts, takes moves and passing time, ends, and scores the run out of 100, with no request to the server.
- [x] AC-4: Quick Draw's preview star is judged like the logos: its outline, a clean star drawn at any size, and a star drawn the classic way (five lines crossing) all score well; a circle or a scribble scores low.
- [x] AC-3: The result offers Play again (a fresh run) and Back to games.
- [x] AC-5: Rapid Recall and Stack Attack take the arcade look: their words say squares and blocks, not presents, and the screen draws plain tiles and blocks; no preview's instructions mention presents, snow or the holidays.
- [x] AC-6: Color Matcher can show its color first (`glimpseMs`), then hide it for the wheel.
- [x] AC-8: The total of your bests sits in the corner of the library and every game, and a new best flies its gain up to it and counts up, as at an event (S08-AC15).
- [x] AC-7: Each preview's best stays in this browser, and the library shows the total of the bests and each game's best.
