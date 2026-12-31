# Game Master

Party games for live events. Players scan a QR code, pick a nickname and a team,
then play quick solo mini games and host-run live games from their phones. The
host runs the night from an admin dashboard, with a big-screen TV display for
the room.

**Live:** [game-master-game-master.vercel.app](https://game-master-game-master.vercel.app)
(joining a game needs an event code from the host)

Built in about six weeks and run at two holiday parties in December 2026.

## What it does

- **Solo games** on each player's phone: trivia, a five-letter word puzzle,
  sliding tiles, a block-fitting puzzle, a photo challenge, a drawing game judged
  against a logo, and timing and perception games.
- **Live showdowns** on the TV: a buzzer round, auctions, memory and counting
  games, all on a shared server clock so every phone sees the same moment.
- **Teams and points:** captains name their team and pick its color, a points
  ledger with voids and rebuilds, and live individual and team leaderboards.
- **Running the night:** check-in from a Google Sheet guest list, a raffle with
  entries earned from games, a photo slideshow, and an end-of-night reveal.
- **Events and themes:** each event has its own URL and join code, and games
  are reskinned through style packs without changing their logic.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v4 ·
Firebase (Anonymous Auth, Firestore, Realtime Database) · Vercel + Vercel Blob ·
Zod · Vitest + Testing Library · Playwright

Everything runs on free tiers (Firebase Spark, Vercel Hobby). The usage math is
in [`docs/reference/free-tier-budget.md`](docs/reference/free-tier-budget.md).

## How it's built

The project is docs-first. Every feature has a spec with acceptance criteria,
and `npm run check:ac` fails the build if a criterion has no test. Decisions
are recorded as ADRs.

- [`docs/README.md`](docs/README.md): start here
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): the system on one page
- [`docs/specs/`](docs/specs/README.md): one spec per feature
- [`docs/DECISIONS.md`](docs/DECISIONS.md): architecture decisions
- [`docs/GAMES.md`](docs/GAMES.md): every game in the library

CI runs typecheck, lint, unit, security-rules and end-to-end tests on every pull
request, and `main` only accepts changes that pass.

## Develop

Needs Node 22 and the Firebase CLI (for the emulators).

```bash
npm install
cp .env.example .env.local
npm run emulators   # in one terminal
npm run dev         # in another
npm run verify      # everything CI runs
```
