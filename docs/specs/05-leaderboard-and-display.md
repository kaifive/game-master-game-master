# 05: Leaderboard and display

**Status:** Done
**Backlog:** M1
**Depends on:** 04

## Summary

A big-screen page for the room shows how to join and a live leaderboard. Players see a lighter leaderboard on their phones. This first pass is the individual leaderboard; team standings come with teams (spec 03), and the display's other modes (live session, slideshow, message) come with Controls (spec 07), Jeopardy (12) and photos (13).

## Behavior

1. **Ranks:** highest points first; ties share a rank (1, 2, 2, 4). Only active players are listed (spec 04 keeps the summary).
2. **Phone** (the **Leaderboard** tab, its own page at `/[event]/leaderboard`; the host can hide it, spec 07): the top 10, and your own rank and points underneath when you're outside the top 10. Your row is highlighted. It refreshes every 15 seconds.
3. **TV** (`/[slug]/display`), sized for 1920×1080 with no scrolling, and scaling with the screen's height as well as its width so nothing is cut off on a laptop, a browser with toolbars or a TV that crops its edges (Khai, 2026-11-10). The host can hide the standings (spec 07).
   - **Join panel:** a QR code for `/join?code=…`, the short URL and the join code in big type. (The display is the one page that shows the join code; it's on the poster anyway.)
   - **Leaderboard:** the top 10 as a judges' results board. The top three stand on a podium (2, 1, 3; the leader's card in gold), and places 4 to 10 follow in two columns of dense rows, reading down then across. It uses the pack's `LeaderboardRow` (its `podium` variant and `tv` size), with places in gold, silver and bronze for the top three, and each score on a card that flips up when it changes (spec 14 AC-12). The team phase does the same for team standings, with the top players in one column beside it.
   - **Toasts:** each new award shows as a toast ("Mai +40 · Holiday Trivia", "Mai +10 · Holiday Trivia · new best"), at most four at a time (spec 14).
   - **Latest points:** under the join panel, the last three awards stay on screen, so the room always sees what just landed.
   - **Lead change:** when someone new takes first place, a callout plays ("Mai takes the lead!").
   - It refreshes every 3 seconds, and the first load shows no toasts or callouts.
4. No sound (A28).

## Routes

- `GET /api/events/[slug]/leaderboard?playerId=` → `{ top: [{ id, rank, nickname, points }], me: { rank, points } | null }` (top 10).
- `GET /api/events/[slug]/display` → `{ players: [{ id, rank, nickname, points }], recent: [{ id, nickname, points, reason, at }] }` (top 10, newest 20 awards).
- Both are public: nicknames and points only.

## UI

Display uses the event's style pack; the whole page scales with the screen width (rem-based) so a 1080p TV reads from across the room and the top 10 fits without scrolling. Tied players share a rank on the board. Phone uses the pack's `LeaderboardRow`. The display never shows the phones' tab bar (Games, Leaderboard, Team, You), even in a browser that has joined (Khai, 2026-11-24).

## Acceptance criteria

- [x] AC-1: Ranks go highest points first and ties share a rank; only active players are listed.
- [x] AC-2: The phone shows the top 5 players (Khai, 2026-12-18), highlights the player, and adds their own rank and points below when they're outside the top 5, refreshing every 15 seconds; in the team phase every team shows above.
- [x] AC-3: The display (its slideshow, since QA round F) shows a QR code for the join link, which carries the join code, and the URL, and fits 1920×1080 with no scrolling; it scales with the screen's height too, so a shorter screen cuts nothing off. Clicking the QR code shows it big in the middle of the TV until the next click or Escape (Khai, 2026-11-25).
- [x] AC-4: The display shows the top 10 as a results board (top three on a podium, but only those with points, so a 0-0 start crowns nobody) whose score cards flip when scores change, updating every 3 seconds, with the latest three awards beside it.
- [x] AC-5: Each new award since the last update shows as a toast, a replay's marked "new best"; the first load shows none.
- [x] AC-6: When a different player takes first place, a lead-change callout plays.
- [x] AC-7: The phone's leaderboard shows without joining, and the join page links to it ("Just looking? See the leaderboard").
- [x] AC-8: The TV draws nothing from a guess: until it knows which screen the host put on, and has the standings, it shows only the banner (no slideshow flashing up first). Coming to the Leaderboard fetches the standings at once and waits for them, so ending the night goes straight to Champions with no reveal from older standings first (Khai, 2026-12-19).

## Tests

- Unit: ranking, the toast and lead-change diff.
- Component: phone leaderboard (top 10, own rank), display panel.
- E2E: the display shows the join panel and a player's points after they play.

## Out of scope

- Team standings and the team phase (spec 03).
- Display modes from Controls (live session, slideshow, message) (spec 07, 12, 13).
- The points-over-time graph: a later pass.

## Open questions

- None open. Replay improvements: a "new best" toast and the row sliding up (A31).
