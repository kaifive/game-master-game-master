# Open questions

Questions for Khai. Non-blocking ones proceed on the stated default.
Move answered ones to the bottom with the answer.

## Open

| # | Question | Blocks | Default until answered |
|---|----------|--------|------------------------|
| Q16 | Can a captain lead a team without anyone else joining? | Spec 03 | Yes |
| Q17 | Photo vote: can players vote for their own team's photo? | Spec 13 | No |
| Q18 | Automatic photo screening with AI later? Costs roughly $1 per few hundred photos. | ADR-010 | Not for the party |
| Q20 | Can a player use the same unlock code twice, or share it with friends? | Spec 08 | Each player's unlock counts once; sharing a code is allowed (it's a party) |
| Q21 | Should codes expire after the event ends? | Spec 08 | Yes, codes stop working once the event is `ended` |
| Q19 | Where should photo backups go? | Runbook | Google Drive folder `Game Master/<slug>` |
| Q23 | Pathfinder: what counts as skipping a number (red)? | Spec 16 | Reaching a later number before an earlier one turns the missed ones red; after that nothing turns green until the trail is undone past the skip. The number reached early stays grey. |
| Q24 | T-Timer: "stop in the range of 1 sec 20ms or 1 sec 25ms": is the window 1.20 to 1.25 s? (A literal 1.020 to 1.025 s is 5 ms, shorter than one screen frame.) And how fast should points fall off outside it? | Spec 16 | 1.20 to 1.25 s; full points inside, falling to 0 at 0.5 s outside |
| Q27 | Tap Masher film: which part of the video, and how many frames? | Spec 16 | Khai (2026-11-14): play like video (skip at most one frame) using the form's first 11.5 s, and 50 taps is all the points (the video is styling). So 172 frames, every other frame, at 256 × 192 to keep the sheet to 1.3 MB; nobody reaches the end in 5 s. |
| Q34 | Team selfies: who puts the stickers on, the host in Controls or the captain on their phone? | Spec 31 | The host, in Controls, so the finale is a surprise (Khai first said "from the admin side") |
| Q35 | Buzzer round: what questions, how many, and how many points each? | Spec 12 | Build with a short sample set marked hidden; Khai writes the real ones in the event file (10 to 15 questions, 100 points each) |
| Q36 | Turn showdowns now play at least three rounds in whole laps (two teams play 4). Is 150 split over those rounds right? | ADR-045 | Yes: 150 over the rounds, so the game is worth the same however many teams; Memory Path's 50/40/25 becomes the same shares of each round |

## Answered

| # | Question | Answer |
|---|----------|--------|
| A1 | Player accounts? | No accounts; join with a nickname. |
| A2 | Stack? | Same as Wushu Toolkit, free to run. |
| A3 | Admins? | Only Khai; a shared login is fine. |
| A4 | Big screen? | Yes: separate Display and Controls. |
| A5 | First event and size? | Wushu holiday party, Saturday 2026-12-19, about 50 players. Never more than 100 at once. |
| A6 | Domain? | None; the Vercel domain and QR codes. |
| A7 | Join policy? (was Q2) | No approval for every player; Khai can't watch all night. Instant join with a name filter, join code and kick or ban (ADR-010). Lobby stays an option. |
| A8 | Shared phones? | A parent and kids must be able to play separately on one phone (ADR-009). |
| A9 | Solo or team points? (was Q3) | Events can be individual, team or both, with an individual phase then a team phase. Captains name teams; players join teams; players can donate points to teams (ADR-011). |
| A10 | Switch teams? (was Q4) | Players can't switch themselves; joining must be easy. |
| A11 | Teams fixed in advance? (was Q5) | No; captains create them in the team phase. |
| A12 | Photo approval? (was Q10) | All photos are saved; only approved ones reach players, through a quick swipe triage. Team photos can go to a player vote. |
| A13 | Recap visibility? (was Q11) | Admin only. |
| A14 | Players delete own photos? (was Q12) | No. Once uploaded, only the admin sees or removes it. |
| A16 | Nickname style? (was Q13) | A plain text box; no generated names (ADR-013). |
| A17 | Who controls live games? | Only team captains, since teams have different sizes and phone counts (ADR-014). No max team size. |
| A18 | Code quality bar? | Production grade: test-driven, reusable components, DRY, enforced by tooling (ADR-015, ADR-016). |
| A19 | Game codes? | All of it: codes that jump straight to a game, codes that unlock hidden games (scavenger hunts), and quick single-game sessions, with the code carried in the URL for QR codes (ADR-020). The platform should be highly configurable per event. |
| A20 | Holiday party look? | Judges' Table with a winter variant. Games play in any order; scores must scale past three. |
| A21 | How do event styles plug in? | Generic component slots with defaults; each pack overrides what it needs (ADR-022). |
| A22 | Ended events? (spec 01) | Show final standings; games closed. Photos and recap stay admin-only. |
| A23 | Home page? (spec 01) | An "enter a code" page; the library moves to `/admin`. |
| A24 | Before start? (spec 01) | Players can join early; games unlock at the start (or when opened early). |
| A25 | Party time? (was Q22) | Saturday Dec 19, 4:30 pm Eastern. No automatic start or end: Khai starts and ends it by hand (ADR-024). |
| A15 | Photo storage over time? | Back up and clear photos after each event; checklist reminder before each event (ADR-012). |
| A26 | Solo games for the party? (was Q6) | Trivia with placeholder questions for now; no word guess. Photo challenge and the ornament hunt stay. |
| A27 | Phone leaderboard? (was Q8) | Top 10 plus your own rank. |
| A28 | Sound on the display? (was Q9) | No sound. |
| A29 | Donate to a team you're not on? (was Q14) | Yes. |
| A30 | Solo points in the team phase? (was Q15) | Still go to the player, so they count for their team. |
| A31 | Showing a replay improvement? | A "+10 new best" toast on the TV, and the row slides up. |
| A32 | Game library: choose an event's games in the admin? (spec 23) | No: the library is reference only; Claude edits the event file on request. |
| A33 | Game library: where? (spec 23) | Both an admin Games page and `docs/GAMES.md`, made from one catalog. |
| A34 | Game library: what per game? (spec 23) | Name and a one-line pitch. No reorder in the admin; the file's order stands. |
| A35 | Turning a game off for an event? (spec 23) | Fully off: off the list and its link stops working; points earned stay. Geocache, Team Trivia and Jeopardy are off at the party. |
| A36 | Showdowns: who plays each round? (spec 24) | The captain picks; nobody repeats until everyone on the team has gone, across all showdowns in the event. One device per team: the captain's. |
| A37 | Showdowns: points? (spec 24) | Per game. Fly-by Count: exact 100, one off 50. Memory Path: only the finisher scores. Blind Stop: ranked by closeness, 100/70/50/30, then 10, plus 50 for exactly 10.00. |
| A38 | Memory Path: taking too long on a step? (spec 24) | Out, like a wrong step. |
| A39 | Showdowns: pacing? (spec 24) | The host taps Next in Controls for every step. |
| A40 | Animated how-to-play? (spec 24) | On the TV, for showdowns first; solo games later in their own spec. |
| A41 | Land Mass rules? (spec 24) | Pieces go anywhere they fit; the game ends when nothing in the tray fits (after one fresh tray); a new teammate plays each turn; points ranked by squares held (150/100/70/50/30, then 10). |
| A42 | Auction: reuse numbers? (spec 24) | No: each team has 1 to 10, each once per game. Tied bids cancel; the highest untied bid wins. |
| A43 | Present Shuffle: how do teams pick? (spec 24) | One at a time in turn order; a picked present is gone for everyone. |
| A44 | Stocking Stuffer: turns or together? (spec 24) | All at once each round: Open or Bank; coal empties the round's pot. |
| A45 | Snowball: points? (spec 24) | Three rounds, a different team starting each; making exactly 21 scores 100. |
| A46 | Share or Snatch: who plays whom? (spec 24) | Random pairs for three rounds over a pot of 100; an odd team sits a round out. |
| A47 | Last Second: is the countdown visible? Points? (spec 24) | Fully visible. Ranked by how late you stopped before zero (100/70/50/30, then 10); hitting zero scores 0. |
| A48 | Color Count: points? (spec 24) | Ranked by closeness (100/70/50/30, then 10). The color to count is only asked at the end. |
| A49 | Live games for the party? (was Q7) | Showdowns (specs 24 to 27); Jeopardy later. |
| A50 | Fairness? (spec 24) | Going first rotates so every team leads equally; starts use a shared server clock; secret answers stay hidden; every game is play-tested with bots and blind-reviewed. |
| A51 | Who's up with players who have no phone? (spec 24) | Khai (2026-11-17): the app doesn't pick. The host tracks Who's played in Controls: joined players plus names added by hand, colored once they've played. |
| A52 | How do showdowns get on the TV? (spec 24) | Khai (2026-11-17): Showdown is its own TV screen, swapped to like the leaderboard. |
| A53 | How many teams? (spec 24) | Khai (2026-11-17): 1 to 10, usually 4 or 5. Superseded by A54. |
| A54 | Long showdowns with 7 to 10 teams? (was Q28) | Khai (2026-11-18): at most 6 teams per event, so one round per team stays short (ADR-039). |
| A55 | Memory Path: first team across ends the round? (was Q29) | Khai (2026-11-18): yes, that's the point: going early is the chance, but it's hard. Each round gets harder (longer path, less time to learn it). |
| A56 | Share or Snatch: a penalty when both snatch? (was Q30) | Khai (2026-11-18): yes, both lose 20 game points. Game points only set the order; the final order pays the showdown points (150/100/70/50/30, then 10). |
| A57 | Land Mass: ranked points or per square? (was Q31) | Khai (2026-11-18): points per square (5 each), and more irregular pieces (4 to 6 squares, no lines or rectangles). |
| A58 | Perceptle-style games? | Khai (2026-11-18): yes, five separate games (quantity, angle, movement, rhythm, proportion), each solo or showdown per event (spec 28, ADR-040). |
| A59 | Team colors: can a team change its color after naming? (was Q33) | Khai (2026-11-19): no. One color, picked when the team is named, fixed for the event (spec 29). |
| A60 | Which existing games get their other mode? (was Q32) | Khai (2026-11-19): only where it plays better that way (ADR-041): Color Matcher as a showdown; Fly-by Count, Snow Sum and Color Count as solo. Last Second and Tap Masher stay as they are. Nothing else. |
| A61 | Leaving a solo game midway? (was Q37) | Khai (2026-11-25): it resets, and Pathfinder, Secret Word and Picture Slide deal a different puzzle next time so a reset gives no advantage. |
| A62 | Grinding replays to 100? (was Q38) | Khai (2026-11-25): fine. |
| A63 | Show answers? (was Q39) | Khai (2026-11-25): not in Trivia (people would remember them as they play); Secret Word shows its word, there are plenty of answers. |
| A64 | Rapid Recall and Trivia speed? (was Q40) | Khai (2026-11-25): fine, most players are younger. |
| A65 | A re-run showdown pays again? (was Q41) | Khai (2026-11-25): fine, every team gets the chance to play it. |
| A66 | Steeper skill scoring? (was Q42) | Khai (2026-11-25): unsure what it needs; no change for now. |
| A67 | Cheating with devtools? (was Q43) | Khai (2026-11-25): fine. |
| A68 | Wording? (was Q44) | Khai (2026-11-25): fine. |
| A69 | Team colors? (was Q45) | Khai (2026-11-25): remove Slate; make Orange distinct from Red; no colorblind set needed. |
| A70 | TV readability? (was Q46) | Khai (2026-11-25): the QR code is fine, and clicking it shows it big. The Latest points ticker now says the new best beside a replay's gain. |
| A71 | Raffle: who's in the draw? (spec 32) | Khai (2026-11-25): checked-in guests; later perhaps tickets for game points or paid in person, and Khai adding entries. |
| A72 | Where does the raffle run? (spec 32) | Khai (2026-11-25): both on the TV laptop (space or click) and from Controls. |
| A73 | A winner who isn't there? (spec 32) | Khai (2026-11-25): out for this prize only; they stay in for later raffles. |
| A74 | Checking in families? (spec 32) | Khai (2026-11-25): tap the family to check everyone in, untick anyone missing. |
| A75 | Extra raffle tickets? (spec 32) | Khai (2026-11-25): Khai adds them by hand in Controls; points-for-tickets later (Q47). |
| A76 | Who checks people in? (spec 32) | Khai (2026-11-25): helpers with a separate check-in code that opens only the check-in page. |
| A77 | Prize names and a winners list? (spec 32) | Khai (2026-11-25): nothing kept; Claimed just uses up the ticket. |
| A78 | Uploading the CSV again? (spec 32) | Khai (2026-11-25): merge, keeping check-ins; names gone from the file are listed to remove. |
| A79 | How the raffle stops, and a wheel? (spec 32) | Khai (2026-11-25): it slows down over 3 to 4 s onto a winner drawn the moment Stop is pressed; flip mode only, no wheel; as fair as possible. Claimed uses up just that one ticket. |
| A80 | The check-in code? (was A76, spec 32) | Khai (2026-11-25): no separate passphrase; just the game's party code, checked on the server but not secret (ADR-048). |
| A81 | Controls sections? (spec 33) | Khai (2026-12-16): by the night: Dashboard, Check-in, Players, Solo games, Teams, Showdowns, Raffle, End of night. |
| A82 | Without Upcoming, how does the night end? (spec 33) | Khai (2026-12-16): live from the start; keep End the night (asks first) and Reopen. |
| A83 | Controls on a phone? (spec 33) | Khai (2026-12-16): a top bar with a menu button that opens the sections as a drawer. |
| A84 | One page or a page per section? (spec 33) | Khai (2026-12-16): a page per section, so Back works and sections can be bookmarked. |
| A85 | Raffle entries from games? (was Q47, spec 34) | Khai (2026-12-16): automatic, 300 points = 1 extra entry, up to 4; no buying. |
| A86 | How do earned entries get into the draw? (spec 34) | Khai (2026-12-16): under the player's nickname, beside the guest's check-in ticket; guests and players stay unlinked. |
| A87 | Which points count, and giving points? (spec 34) | Khai (2026-12-16): game points; giving points to teams is removed. Phone text kept super simple. |
| A88 | Allergies at check-in? (spec 33) | Khai (2026-12-16): show an indicator; the RSVP file can carry an Allergies column. |
| A89 | How does the slideshow get its photos? (spec 35) | Khai (2026-12-16): from the shared "Tv photos" Drive folder, read without a key (ADR-051). |
| A90 | What's beside the slideshow, and how fast? (spec 35) | Khai (2026-12-16): the individual leaderboard only; 8 seconds a photo. |
| A91 | Where does the guest list live instead of a CSV? (spec 36) | Khai (2026-12-16): a Google Sheet in Khai's Drive. Keeping it in code was ruled out: the repository is public, so names and allergies can't go in it (ADR-052). |
| A92 | Someone deleted from the Sheet? (spec 36) | Khai (2026-12-16): they drop off check-in, unless they're already checked in. |
| A93 | Fewer earned raffle entries? (spec 34, changes A85) | Khai (2026-12-17): one per 500 points, no explicit cap; the games total under 1,500, so 2 at most. |
| A94 | The same raffle winner twice in a row? (spec 32) | Khai (2026-12-17): no; the last prize's winner sits out the next draw. |
| A95 | Playing a team game again? (spec 24) | Khai (2026-12-17): every run adds to the team's score and nothing is removed; only the host starts showdowns, so they can't be farmed. |
| A96 | The Sheet link without the Vercel setting? (spec 36) | Khai (2026-12-17): put it in the event file; the security doesn't matter to him (ADR-053). |
| A97 | Which screen does the TV start on? (spec 35) | Khai (2026-12-18): the slideshow shows most of the night and when guests arrive, so it's the default, with the QR code; the leaderboard is the end-of-night reveal. Default taken: the Showdowns section's TV switch offers Slideshow or Showdown. |
| A98 | How does the TV switch screens? (spec 35) | Khai (2026-12-18): a menu behind the banner's holly ("mistletoe"); each screen keeps only its own controls; in Controls, tap a card to show it. |
| A99 | The raffle across the night? (spec 32) | Khai (2026-12-18): several raffles; coming back to the raffle starts fresh, and nobody wins more than twice. Default taken: leaving with a winner on screen counts as Claimed; a draw mid-flip is dropped. A guest and a nickname still aren't linked, so the cap counts them apart. |
| A100 | Raffle names, Not you and Start over? (spec 34) | Khai (2026-12-18) asked. Default taken: earned entries show under the nickname; a player who starts over keeps their earned entries under the old nickname, and the new player starts from 0. |
| A101 | The phone leaderboard? (spec 05) | Khai (2026-12-18): the top 5 and yourself with your rank, every team, and no need to join to see it. |
| A102 | Do players still join teams? (spec 03) | Khai (2026-12-18): no; the host picks captains, each captain creates their team from a Team tab, and Controls shows when they're all done. "Phase" becomes Teams open or closed. Default taken: the team size setting is gone from Controls; the host can still move someone onto a team. |
| A103 | Staff Angle past 360°? (spec 28) | Khai (2026-12-18): going all the way round should just take off 360°. Default taken: round 3 now goes up to 360° in whole degrees (it was 540°), and closeness is measured the short way round. |
| A104 | Memory Path and Present Shuffle sizes? (spec 27) | Khai (2026-12-18): Present Shuffle 6, 9, then 16 presents; Memory Path longer each round. Default taken: paths of 9 to 10, 13 to 14, then 17 to 18 squares, topping out at 19 to 20 (about the longest clean path on the 5 by 9 board); "Time's up" or "stepped off" shows for 2.5 s before the next team. |
| A105 | Color Matcher without brightness: how strict? (spec 18) | Khai (2026-12-18): drop brightness, recalibrate, and show a heatmap of points. Default taken: the wheel is drawn at the target's brightness and only the wheel counts; full points within 0.03, none at 0.4 (Khai, 2026-12-19: tighter, "make it harder"; 10° off ≈ 77%, 20° off ≈ 46%, 30° off ≈ 15%, 40° off nothing). Khai (2026-12-18, later): the heatmap was only to check the scoring, not an admin feature; it's a one-off image, not in Controls. |
| A106 | What goes on the solo games dashboard? (spec 33) | Khai (2026-12-18): more analytics, games played, most popular games. Default taken: players playing, games played, scores in, games per player, every game ranked by players with runs, scores, average and best; loaded on opening the section and on Refresh, never polled (one read per play). |

## A107: Content editing in the event builder (spec 38)
Should v1 let Khai edit game content in the dashboard (trivia questions, Secret Word answers, Quick Draw's shape, Color Matcher's color), or only pick from ready-made content and use Import JSON for anything custom? **Default:** ready-made content plus Import JSON in v1; editors for trivia and word lists next.

## A108: Which looks to offer (spec 38)
Winter, Arcade and Plain (the Judges' Table without decorations)? **Default:** those three.

## A109: Editing a live event (spec 38)
May games be added or removed while an event is live? **Default:** yes; removing keeps points already scored.

## A110: Move the file events into the dashboard? (spec 38)
Keep Nova's party and the Obviant arcade as files (read-only, copyable in the dashboard), or move them into Firestore? **Default:** keep them as files.

