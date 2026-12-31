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
   result line, **Play again** and **Back to games**. Nothing is kept.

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
- [x] AC-4: Quick Draw's preview star is judged like the logos: its own outline and a clean star drawn at any size score well, a circle or a scribble low.
- [x] AC-3: The result offers Play again (a fresh run) and Back to games; nothing is saved.
