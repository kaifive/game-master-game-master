# 03: Teams, phases and captains

**Status:** Done
**Backlog:** M1
**Depends on:** 02, 04, 07

## Summary

Two competitions in one event (ADR-030): **individual** (solo games on your own phone) and **team** (team games played on the captain's phone, like one player). Team points never change anyone's individual score. Players can **donate** their own points to a team. At the end of the night the top player and the top team each win a prize.

## Behavior

### Phases

1. An event's `scoring` is `individual`, `team` or `both` (event file). A `both` event starts in the **individual phase**; a `team` event starts in the team phase.
2. In Controls the host switches to the **team phase** (with a confirm) and can switch back if pressed by mistake. Phones show the change within 15 seconds.
3. Solo games stay open in the team phase and still earn individual points.

### Teams and captains

4. In Controls the host makes a player a **captain**. That creates their team in the first team color no other team holds, and the captain is its first member. An event has **at most 6 teams** (Khai, 2026-11-18), so every showdown fits; a seventh captain is refused, and Controls says so.
5. The captain's phone asks them to **name the team**: 2–20 characters, the same characters and name filter as nicknames (spec 02), unique per event, and to pick its color, fixed after that (spec 29). Until named, it shows as "Team <captain's name>".
6. The host sets a **maximum team size** in Controls (suggested: active players ÷ teams, rounded up). Once a team is full, nobody else can join it.
7. **Captains only (Khai, 2026-12-18).** Players don't join teams any more: "it's not worth anything for people to join teams since they can't do anything anyway unless they are a captain". Each captain is their team; passing the phone is tracked in the room (and in Who's played). Controls says **Teams: Open / Closed** in place of the phase (the stored phase is the same thing: open is the team phase). Only a captain gets the **Team** tab, as soon as the host makes them captain (the tab bar polls, so no refresh); the games list nudges them ("You're a captain! Create your team"); the Team tab's form says "Create your team: a name, a color and a selfie" and its button is **Create team**. Anyone else opening the Team tab is told captains run the teams. A join request is refused ("Only captains have teams: the host picks them."); the host can still move someone onto a team. Controls' Teams section re-reads the teams every 5 seconds (one Realtime Database read) and shows each team as Created or Waiting, with "Every captain has created their team." once all have, then **Open teams**. The max team size step is gone. Rules 6 and the picking in 7 below are kept for history only.
7a. (Before 2026-12-18.) Teams live on the **Team** tab (`/[event]/team`), which shows in the tab bar once the team phase starts, or earlier for a captain who has a team to set up (Khai, 2026-11-24); the games list nudges there when teams open or a new captain needs to name their team. In the team phase, a player who isn't on a team sees **Pick your team** on the Team tab: every team with its name, color, captain, members and room left. Joining takes one tap and a confirm ("You can't switch later"). Players can't leave or switch; the host can **move** them.
8. The host can **change a team's captain** to another member, for example if the captain leaves. A team with no captain (its captain was removed) can't play team games until it has one.
8a. **Delete a team (Khai, 2026-12-19).** In Controls' Teams section each team has **Delete**, which asks once more in the row and says what happens. Its members (the captain too) go back to no team, so the host can make them captain again; its name and color are free; its row leaves the standings and its selfie file is deleted. Everyone keeps their own points. The team's ledger entries stay (a rebuild leaves its row nameless, so hidden). A team playing in a running showdown can't be deleted: "That team is in the showdown. End the showdown first."
9. Captains can't start over (ADR-027).

### Team games and team points

10. A game for teams is one with `phase: "team"` in the event file. Only a captain can play it, on their phone, for their team, and only in the team phase. In the game list other members see "Captain plays" (then "Team · +N" once it's played), and opening it says "Your captain plays this one for the team." It plays and scores exactly like a solo game, with the team as the player: one play per team (or replays if the event allows), and the best run counts. The party's placeholder is **Team Trivia**.
11. Team awards go to the team in the ledger (spec 04); they never change a player's points.

### Donations

12. Unless the event turns it off (`donations: false`; off for the holiday party, Khai 2026-11-24), in the team phase any player can **donate** any whole number of their own points, up to what they have, to any team, from the team panel with a confirm ("Give 25 of your points to Cranes? Your score goes down by 25. You can't undo this."). Giving has its own card on the Team tab, apart from your team's. It's two ledger entries in one transaction: a deduction from the player and an award to the team, so the player's individual score goes down. Not once the event has ended.
13. A player can't undo a donation. The host can void it from Controls (both entries): the Donations card loads the list on request, since each donation costs a read.
14. A player who starts over forfeits their points, and their donations are voided from the teams they went to (ADR-027).

### Leaderboards

15. **Team score** = team awards + donations received.
16. **Phone** in the team phase: your team's rank and score above the player leaderboard, and a team list.
17. **TV** in the team phase: team standings as racing bars in team colors, with the top 5 players beside them. Toasts for team awards and donations ("Mai gave 50 to Team Dragon"), and a callout when a team takes the lead.
18. **Ended event:** final standings show the top team and the top player first.

## Data

- `events/{slug}`: `phase`, `maxTeamSize`.
- `events/{slug}/teams/{teamId}`: `name | null`, `nameKey`, `color`, `captainId | null`, `memberIds`, `points`, `createdAt`.
- `events/{slug}/players/{playerId}.teamId`.
- Ledger entries `to: { kind: "team", id }`; donations also have `from: { kind: "player", id }` and `source.kind: "donation"`.
- Plays of team games are keyed by team id: `plays/{gameId}_{teamId}`.
- Leaderboard summary `teams/{teamId}: { name, color, points }`.
- `teams/{slug}` in the Realtime Database: what phones see of teams, rewritten after every team change (ADR-031). Phones, the leaderboard, the TV and team games read this, never Firestore.

## Routes

- `GET /api/events/[slug]/teams?playerId=`: public; the summary and that player's team.
- `POST /api/events/[slug]/teams` (device token): `{ action: "join", playerId, teamId }`, `{ action: "name", playerId, name }`, or `{ action: "donate", playerId, teamId, points }`.
- `GET /leaderboard` adds `phase`, ranked `teams` and `myTeam`; `GET /display` adds `phase` and `teams`.
- Controls actions: `phase`, `teamSize`, `captain`, `moveTeam`, `setCaptain`, `donations`, `voidDonation`.

## Acceptance criteria

- [x] AC-1: A `both` event starts in the individual phase; the host can switch to the team phase and back, with a confirm, and phones follow.
- [x] AC-2: Making a player a captain creates their team in the first free color; the captain names it (filtered, unique, 2–20 characters) and picks its color (spec 29).
- ~~AC-3~~: Replaced by AC-11 (Khai, 2026-12-18): players don't join teams; the host can still move someone onto one.
- [x] AC-4: The host sets the maximum team size, moves players between teams, and changes a team's captain.
- [x] AC-5: Only a captain can play a team game, for their team, and its points go to the team, never to a player.
- ~~AC-6~~: Removed by spec 34 (ADR-050): players no longer give points to teams. Past donation entries still count in the ledger.
- [x] AC-7: Starting over voids the player's donations from teams.
- [x] AC-8: Team score is team awards plus donations, and the phone and TV show team standings in the team phase.
- [x] AC-9: The memory and Firebase team repos pass the same contract, including two players racing for a team's last spot.
- [x] AC-10: An event has at most 6 teams: making a seventh captain is refused with a reason.
- [x] AC-11: Only captains have teams: only a captain gets the Team tab and the nudge, the form's button says Create team, anyone else is told captains run the teams, and a join is refused in either phase.
- [x] AC-12: Controls' Teams section shows each team as Created or Waiting and says when every captain has created theirs; a team created on a phone shows there within 5 seconds, without a refresh.
- [x] AC-13: The host can delete a team after a confirm: its members go back to no team, its name and color are free, it leaves the standings and its selfie goes; members keep their points; refused while the team plays in a running showdown.

## Tests

- Unit: team rules, the teams, donation and team-game services with memory repos.
- Contract: `lib/teams/repo.contract.ts` against memory and the emulators.
- E2E: switch to the team phase, make captains, name a team, join, donate, a captain plays a team game, team bars on the TV.

## Out of scope

- Team photo challenges (spec 13) and Jeopardy buzzing (spec 12), which build on captains.
- Teams formed before the event.

## Open questions

- None open. Decided in ADR-030.
