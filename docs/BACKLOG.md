# Backlog

Work top to bottom. Resume from the first unchecked item. One commit per item.
A feature item needs its spec at `Ready` before it starts.

**Party: Saturday 2026-12-19.** Dates below are targets.

## M0: Foundations (by Nov 14)

- [x] Docs skeleton: architecture, glossary, decisions, conventions, spec list
- [x] Engineering standards, test strategy and AI workflow (ADR-015, ADR-016)
- [x] Review the architecture and standards with Khai; mark them accepted
- [x] Scaffold Next.js + TypeScript strict + Tailwind v4, Prettier, ESLint with boundary rules
- [x] Test harness: Vitest + Testing Library + coverage thresholds, Playwright, shared test builders
- [x] Firebase emulators wired for dev and tests; `npm run test:rules` with a first rules test
- [x] Shared foundations: `AppError`, `defineRoute()`, `variants()`, `lib/firebase/paths.ts`, logger
- [x] Design direction: Judges' Table, winter variant, for the holiday party (`docs/styles/judges-table.md`, ADR-022)
- [x] Spec 09, style packs: slot registry and contracts, defaults, admin theme, Judges' Table winter pack, `/dev/ui` gallery
- [x] Impeccable finish review and `DESIGN.md` (via its documenter), once the first player and TV screens exist
- [x] Spec 14, motion primitives: tokens, `useFlip`, `CountUp`, `BarRace`, `PointsBurst`, toast chain, stage queue, `Celebration` slot, confetti, reduced-motion fallbacks; `/dev/ui/motion`
- [x] `npm run check:ac` (acceptance-criteria-to-test check) and `npm run verify`
- [x] GitHub Actions CI running `verify` and e2e on every PR; PR template; git hooks
- [x] `.claude/commands/` for `/next`, `/spec`, `/verify`
- [x] Firebase project on Spark: Anonymous Auth, Firestore, Realtime Database; env vars in `.env.example`; client and admin wiring (`lib/firebase`)
- [x] Vercel project and Blob store on Hobby; preview deploys per PR (ask before production)

## M1: Core event loop (by Nov 26)

- [x] Spec 01, events and routing: event files, manual status, code-box home, `/join`, event pages in their pack, final standings, not-found pages
- [x] Spec 06, admin auth: passphrase sign-in, signed session cookie (ADR-028), guarded routes
- [x] Spec 02, player join: devices, one player per phone with limited restarts (ADR-027), join code, name filter (kick and ban moved to spec 07)
- [x] Spec 04, points ledger: awards, voids, totals, rebuild (donations with spec 03)
- [x] Spec 03, teams: phases, captains, team names, one-tap join, team games, donations, team standings
- [x] Spec 05, leaderboard and display (individual; teams with spec 03, modes with spec 07)
- [x] Spec 07, controls first pass: event library, Start/End/Reopen, players with fix-ups, rebuild, clear test data (later: "new since you looked", phases, display modes)

## M2: Solo games and photos (by Dec 6)

- [x] Spec 08, game framework: game type contract, move route, results, score once (points reach the ledger with spec 04)
- [x] Spec 09, theming: tokens, color modes, variants, icon sets; holiday variant
- [x] Spec 10, trivia: the first solo game (replaces word guess)
- [x] Spec 16, quick games: T-Timer, Tap Masher, Pathfinder, Stack Attack, Rapid Recall
- [x] Spec 17, Guessing Jar (scored when the host enters the count) and Geocache (hidden codes)
- [x] Spec 18, Color Matcher and Quick Draw (auto-judged against the logo)
- [x] Spec 19, Secret Word: a five-letter word puzzle; wushu answers at the party
- [x] Spec 20, photo challenge (Spot and Snipe): photos rated by the host with a slider
- [x] Spec 21, Number Slide: the 3×3 sliding tile puzzle
- [x] Spec 22, Block Fit: fit grid pieces into a rectangle
- [x] Spec 23, game library: catalog of built games (admin Games page, docs/GAMES.md); games can be turned off per event
- [ ] Spec 13, photos: swipe triage, photo vote, slideshow (the photo challenge is spec 20)
- [x] Photo export and prune scripts (ADR-012, ADR-042)

## M3: Live sessions (by Dec 13)

- [x] Spec 11, live session engine: server-owned sessions, polled views on a shared clock, host steps (ADR-037)
- [x] Spec 12, buzzer round: question on the TV, host opens buzzers, buzz order on Controls with the answer, Right or Wrong
- [ ] Jeopardy board on spec 12's buzzer (spec it first)
- [x] Spec 24, showdown framework: Who's played, the Showdown screen, TV demos, fair leads and clocks, bot play tests
- [x] Spec 25, showdowns: Fly-by Count, Snow Sum, Color Count, Blind Stop, Last Second
- [x] Spec 26, showdowns: Auction, Stocking Stuffer, Share or Snatch
- [x] Spec 27, showdowns: Memory Path, Present Shuffle, Snowball to 21 (Land Mass removed, ADR-044)
- [x] Blind review of every showdown (docs/reviews/showdowns.md)
- [x] Spec 28, perception games, solo and showdown: Staff Angle, Cut the Ribbon (Snow Pile, Sleigh Run, Lion Drum removed, ADR-044)
- [x] Spec 30, second modes (ADR-041): Fly-by Count and Snow Sum as solo (Color Matcher showdown removed, ADR-044)

## M4: Party ready (Dec 14–18)

- [x] Spec 29, team colors: the captain picks the team's color when naming it, used in every game
- [x] Spec 31, team selfies: taken when naming the team; the host adds stickers; the winners' selfie at the finale
- [x] Spec 32, check-in and raffle: RSVP CSV, check-in page with the party code, walk-ins, extra tickets, the TV raffle screen
- [x] Spec 33, Controls in sections: sidebar by the night, dashboard with links and QR codes, no Upcoming, check-in filter and highlight
- [x] Spec 34, raffle entries from games: 300 points = 1 entry, up to 4; giving points removed
- [x] Spec 35, TV section and slideshow: switch the TV in one place; photos from a Drive folder in a frame, leaderboard to the side
- [x] Spec 36, guest list from a Google Sheet: check-in follows the Sheet within a minute; no upload; the link lives in the event file (ADR-053)
- [x] QA round D (Khai, 2026-11-24): TV crash fixes, removals (ADR-044), results as soon as a round is over, no Lock in on showdown phones, 150 points a game scored on how close, short demos
- [x] QA round E (Khai, 2026-11-24): per-game fixes (Snow Sum, Blind Stop, Auction, Stocking Stuffer, Memory Path, Present Shuffle, Snowball to 21, Staff Angle)
- QA round F (Khai, 2026-12-18), all to do before the party:
  - [x] F1 TV menu: the mistletoe in the TV header opens a small view menu (Slideshow, Leaderboard, Showdown, Raffle); the screen's own controls (Start, Stop, Next) stay where they don't cover content; a screen shows only its own controls
  - [x] F2 Slideshow is the main screen: bigger frame filling most of the page; Scan to join above the top players; the QR's link carries the party code so the code isn't shown; latest-points toasts appear here
  - [x] F3 TV leaderboard is the end-of-night reveal: no QR, no latest points; switching to it animates the top players, then 3rd, 2nd and 1st team, announcement style
  - [x] F4 Controls' TV section: tap a view's card to show it on the TV (no separate button)
  - [x] F5 Raffle: the flipping looks like the after-Stop flip (card flips over); coming back to the raffle shows the start, not the last winner; nobody wins more than twice in a night, however many entries; explain the fairness (drawn at Stop from the entries at that moment)
  - [x] F6 Raffle names: winners from game entries show their nickname; "Not you" and Start over keep earned entries with the player who earned them
  - [x] F7 Phone: the raffle entries card goes under the games list, "Raffle entries: N" on the left and "500 pts = 1 raffle entry" on the right; check-in's Hide checked in is a toggle switch
  - [x] F8 Phone leaderboard: top 5 players and yourself with your rank if you're not in the top 5; every team; no need to join to see it
  - [x] F9 Teams without joining: no phases, just teams open or closed; the host picks captains; a captain gets a Team tab (without a refresh) to create the team (name, color, picture; button "Create team"); nobody else joins teams; Controls shows when every captain has created their team; new teams show without a refresh
  - [x] F10 Showdown start: the screen first introduces every team, animated, without scores; Controls shows which captains' phones are on the controller before Next
  - [x] F11 Showdown rounds: submissions revealed between rounds in a fun way, all teams together rather than instantly
  - [x] F12 Showdown fixes: demo hands (left hand up, voice on the right; answers are submitted on the phone); Fly By counts presents and shows their colors after a delay; Blind Stop instructions clearer than "2.71 ?"; Auction blink between instructions and start; Share or Snatch instructions clearer; Present Shuffle centred presents with teams below, 6/9/16 presents by round, a "time's up" before passing to the next team; Memory Path no blinking or jumping, teams below and text above the board, a "time's up" before the next team, the last square in the active team's color, one square revealed at a time and a longer look at the whole path at the end, longer paths each round; Snowball doesn't shift once numbers come in; Staff Angle wraps past 360; Cut the Ribbon shows fractions like 3/8; teams below the game, centred, with the turn highlighted (like Snowball) everywhere
  - [x] F13 Solo games: Trivia with a picture fits every answer without scrolling; the word game uses green and yellow, with a tap on a tile saying what it means; Color Matcher drops brightness and is rescored (the heatmap of points was a one-off check of the scoring, not a feature)
  - [x] F14 Controls dashboard: solo game analytics (games played, most popular games, more of a dashboard)
- [ ] Load test: 60 simulated players, display and controls; check free-tier usage
- [ ] Holiday party event file: games, content, holiday theme
- [ ] Run the "two weeks before" and "week before" lists in `runbooks/event-checklist.md`
- [ ] Dry run with a few real people
- [ ] Production deploy (with Khai's go-ahead)

## Later

- Spec 15, game codes and hidden games: not needed for the holiday party, where every game is open (Khai, 2026-11-07)
- Second solo game (Q6)
- Admin recap page polish; results archive per past event
- Automatic photo screening (Q18; costs money)
- In-app editor for events and game content
- More live session types (Jackbox-style prompts, polls)
- Custom domain
- More style packs from the earlier design options
