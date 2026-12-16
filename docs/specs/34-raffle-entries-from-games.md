# 34: Raffle entries from games, and no more giving points

**Status:** Draft
**Backlog:** M4
**Depends on:** 04 (points ledger), 08 (game framework), 32 (check-in and raffle)

## Summary

Playing solo games earns extra raffle entries, automatically (Khai,
2026-12-16): every 300 points is one more entry, up to 4. Nobody buys
anything. Earned entries go into the raffle under the player's nickname,
beside the one ticket every guest gets for checking in. Phones say "Play games
to win extra raffle entries · 300 points = 1 entry" and show how many entries
the player has earned and how far they are from the next.

Giving points to a team goes away for good (Khai: "no more concept of donating
points"). It was already switched off for the party.

## User stories

- As a guest, I want to know that playing earns raffle entries, and how many I have.
- As Khai, I want games to feed the raffle without me doing anything, capped so nobody grinds away the prizes.

## Behavior

### Earning

1. A player earns `min(4, floor(points / 300))` entries (Khai, 2026-12-16).
   - `points` is the player's total on the leaderboard (spec 04).
   - With giving gone, that total is solo game points, the best run on each game, plus any host bonus.
   - The most a player can score is 1,400 (14 games × 100), so 4 entries means a near-perfect night.
2. Entries are worked out whenever they're needed, from the leaderboard summary (one RTDB read). Nothing is stored per player except entries used up (Behavior 5).
3. A player who's removed or banned (spec 07) has no entries.

### In the raffle (spec 32)

4. The draw is over every **ticket** and every **earned entry** still in, each equally likely.
   - A ticket is a checked-in guest's, under their RSVP name.
   - An earned entry is a player's, under their nickname.
   - The pick is still made on the server at Stop with `crypto.randomInt` (ADR-047).
5. **Claimed** on an earned entry uses up one of that player's entries. The raffle stores the count used up, per player. **Not here** skips that player for this prize only, as it does a guest.
6. The flip names and the counts ("54 people · 61 tickets") include players with entries left.
   - People and entries are counted separately: a guest and a player who are the same person count as two, since they aren't linked (Khai, 2026-12-16).
   - The TV says "entries" rather than "tickets".
7. Controls' Raffle section lists players with entries left (nickname, points, entries), so Khai can see who's earned what.

### On the phone

8. The games list (hub) shows a line under the banner: **"Play games to win extra raffle entries · 300 points = 1 entry."**
9. It also shows **Your raffle entries**:
   - "1 for checking in + 2 earned".
   - "120 more points for the next one", or "All 4 earned!" at the cap.
   - It updates when the points do (S08-AC15).
10. The phone can't tell whether its player is checked in (guests and players aren't linked), so "1 for checking in" is stated, not checked.

### No more giving points

11. Giving points to a team is removed:
    - the Team tab's "Give points to a team";
    - the `donate` API action;
    - Controls' Donations card;
    - the TV's donation toasts and "big donation" celebration;
    - the event file's `donations` flag.
12. Past donation records in the ledger stay as they are; rebuilding points (spec 04) still counts them.

## Data

- `live/{slug}.raffle` adds `playerWins: Record<playerId, number>`: earned entries used up by Claimed.
- The raffle's `skipped` holds guest ids and player ids (prefixed `p:`) for Not here.
- The event file loses `donations`.

## Routes and real-time

- The live raffle steps (spec 32) read the leaderboard summary as well as the guest list.
- `GET /api/events/[slug]/plays` (the hub's points) adds `raffle: { earned, toNext }` for the phone's player.
- The `donate` team action and its route body are removed; a request with it is refused as a bad request.

## UI

- **Phone hub:** the line and the entries card, in the event's pack style, under the player strip.
- **TV raffle:** counts say "entries". Earned entries flip and win under the nickname.
- **Controls Raffle section:** "Earned from games" lists the players with entries left.

## Edge cases

- **Points going down** (a host correction): entries go down too. Entries already used up stay used, and a player can't go below 0.
- **A nickname that matches a guest's RSVP name:** both are in, separately. The TV shows the name either way.
- **Starting over (spec 02)** forfeits the old player's points, so their earned entries go too.

## Acceptance criteria

- [ ] AC-1: A player's earned entries are min(4, floor(points / 300)) from the leaderboard summary; a removed player has none.
- [ ] AC-2: The raffle draws over guests' tickets and players' earned entries, each equally likely; over many seeded draws a player with 2 entries wins about twice as often as a guest with 1 ticket.
- [ ] AC-3: Claimed on an earned entry uses up one of that player's entries; Not here skips the player for this prize only; a new raffle skips no one.
- [ ] AC-4: The TV's flip names and counts include players with entries left, and say "entries".
- [ ] AC-5: The phone's games list says "Play games to win extra raffle entries · 300 points = 1 entry", and shows the player's entries ("1 for checking in + N earned") with the points to the next one, or "All 4 earned!".
- [ ] AC-6: Controls' Raffle section lists players with entries left, with their points and entries.
- [ ] AC-7: Giving points is gone: there's no give-points panel, no Donations card, no donation toast; a `donate` request is refused; past donation entries still count when points are rebuilt.

## Tests

- **Unit:**
  - Earned entries from points, cap and floor (AC-1).
  - The draw over tickets and entries, as a weighted check (AC-2).
  - Raffle steps with player winners (AC-3).
  - `donate` refused; rebuild still counts old donations (AC-7).
- **Component:**
  - The hub line and entries card (AC-5).
  - The TV counts (AC-4).
  - Controls' earned list (AC-6).
  - No give-points panel (AC-7).
- **E2E:** extend `raffle.spec.ts`. A player scores a game to 300+ (via a host bonus), sees "1 earned" on the phone, and the TV's count goes up by one (AC-1, AC-4, AC-5).

## Out of scope

- Buying entries, or paying in the app.
- Linking guests to players.
- Entries from showdowns (team points).

## Open questions

Answered: A85 to A88 in `OPEN_QUESTIONS.md` (Q47 closed).
