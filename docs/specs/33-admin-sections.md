# 33: Controls in sections, with a dashboard

**Status:** Done
**Backlog:** M4
**Depends on:** 06 (admin sign-in), 07 (Controls), 32 (check-in and raffle)

## Summary

Controls has grown into one long page of a dozen cards. It becomes a
traditional admin with a sidebar, split by the phase of the night. Each
section has its own page; the home is a dashboard with the night at a glance
and every link Khai shares (each with a QR code, Open and Copy). Each section
also shows the links for its own screens, so the Raffle section has the
raffle's TV link. Links to the TV open in a new tab. On a phone the sidebar
becomes a drawer behind a menu button.

"Upcoming" goes away (ADR-049): a party is live as soon as its link is out.
The one status control left is End the night (and Reopen).

The check-in page gets a "Hide checked in" filter and highlights what the
search matched; the admin Guests section can add guests too.

## User stories

- As Khai, I want to find the control I need in a couple of taps, on my phone, mid-party.
- As Khai, I want one place with every link and QR code to share or open on the TV.
- As a door helper, I want to hide who's already in and see why a name matched my search.

## Behavior

### Sections and URLs

1. Controls is `/admin/[slug]/…`, one page per section, in this order (Khai, 2026-12-16):

   | Section | Path | What's in it |
   |---|---|---|
   | Dashboard | `/admin/[slug]` | the night at a glance, links and QR codes, End the night |
   | Check-in | `/admin/[slug]/checkin` | guests: upload, add, check in, tickets, remove (spec 32) |
   | Players | `/admin/[slug]/players` | players and their tools (spec 07) |
   | Solo games | `/admin/[slug]/games` | How the games are going (dashboard), Guessing Jar, photos to rate, drawings |
   | Teams | `/admin/[slug]/teams` | team phase, team size, teams, selfies, donations, standings on/off |
   | Showdowns | `/admin/[slug]/showdowns` | the showdown card (spec 24); Who's played is gone (QA round G) |
   | Raffle | `/admin/[slug]/raffle` | the raffle card (spec 32) and tickets left |
   | End of night | `/admin/[slug]/end` | End the night / Reopen, rebuild points, backup and prune, clear test data |

2. Every section page needs an admin session (S07-AC10). A section's data loads
   on its own page only, so the dashboard doesn't fetch photos or drawings.
3. The sidebar shows the event's name, the sections with the current one marked
   (`aria-current="page"`), and a link back to the event library (at the bottom, behavior 17).
   - **Desktop and tablet (≥ 1024 px):** a fixed sidebar on the left.
   - **Phone:** a top bar with the section's name and a menu button that opens
     the sidebar as a drawer. Picking a section, tapping outside or Escape
     closes it.

### Links and QR codes

4. A **link card** shows one shareable link with:
   - Open, in a new tab;
   - Copy;
   - QR, which opens the link's QR code big in a dialog, with the address and,
     where it applies, the party code.
5. The links:
   - **Join:** `/join/[code]`, for guests.
   - **TV:** `/[slug]/display`.
   - **Check-in:** `/[slug]/checkin`, with the party code shown beside it.
   - **Leaderboard:** `/[slug]/leaderboard`, for phones.
6. **Where they appear:**
   - The dashboard shows all four.
   - Each section shows its own: Check-in has the Check-in link; Showdowns and Raffle have the TV link; Teams and Players have Join and Leaderboard.
7. **Every link to the TV display, anywhere in admin, opens in a new tab.**

### Dashboard

8. The dashboard shows, refreshed every 10 s:
   - **Counts:** players joined; guests here of the list; teams; and the phase (Individual or Team).
   - **What the TV shows now:** Leaderboard, a showdown (with its step), or the raffle (with its status). It links to that section.
   - **The links** (Behavior 5).
   - **The night's status:** Live or Ended, with End the night or Reopen (Behavior 9).

### Solo games dashboard (QA F14, 2026-12-18)

Solo games opens on **How the games are going**: tiles for players playing (of all players), games played (runs, replays count), scores in and games per player; then **Most played**, every solo game ranked by how many players started it, each with a bar, its runs, scores, the average and best score against what it's worth. It costs one read per play, so it loads when the section opens and on **Refresh**, never on a timer (about 750 reads for 50 players and 15 games; see the free-tier budget). It loads on its own, without holding up the section's other buttons; if it doesn't come back it says so ("The numbers didn't load…") and Refresh tries again.

### No more "Upcoming" (ADR-049)

9. An event is **live** unless Khai has ended it.
   - Nothing stored counts as live, and so does a stored `upcoming`.
   - There is no Start button and no Upcoming badge.
   - **End the night** (after a confirm) ends it: solo games close and the TV can show the finale (spec 31).
   - **Reopen** (after a confirm) makes it live again.
10. Games that were open only once the party started (`alwaysOpen` false) are
    open whenever the event is live. Joining stays open until it's ended (S02-AC10).
11. **Clear test data** works while the event is live, behind typing CLEAR, in
    End of night. It can't be used once the night is ended.

### Check-in improvements (spec 32)

12. The check-in page and the admin Check-in section have a **Hide checked in**
    switch. While it's on, guests who are checked in aren't listed, and a family
    shows only its members still to come. A family with everyone in is hidden.
    The check-in page remembers the switch on the phone.
13. While searching, the part of each name or family that matched is
    highlighted (`<mark>`), ignoring case.
14. **Several helpers at once:** every check-in, uncheck or add returns the
    whole list as it is on the server, and the page shows that, so a helper's
    next tap brings in everyone else's changes. The page also re-fetches every
    5 s while open (as now).
15. The admin Check-in section has **Add someone** (name, optional family), as
    the check-in page does.
16. **Allergies (Khai, 2026-12-16).** The RSVP file can have a third column,
    `Allergies`. A header row names the columns (`Family,Name,Allergies`, in any
    order); without one, the columns are family, name, allergies. "n/a", "none"
    and "no" count as nothing.
    - **Where it shows:** a guest with allergies shows a ⚠ badge with the text, on the check-in page and in the admin Check-in section. When every member of a family has the same allergies, the badge sits on the family's row instead.
    - **Re-uploading:** the latest file's allergies replace the old ones, as with the other merge rules (S32-AC2).

### QA round G (Khai, 2026-12-19)

17. **The menu.** The event's name heads the sidebar and the phone drawer, ruled off from the sections below it. **All events** sits at the bottom, away from the sections.
18. **No Who's played.** Controls no longer shows the Who's played card (spec 24 behavior 3).
19. **The events library** (`/admin`, "ugly", Khai): a dark top bar like Controls' sidebar with Game Master and Sign out; then one card per event with its name, status, what it holds ("15 solo games · 12 showdowns · Teams"), **Open Controls** and **TV display ↗** (new tab); then the Game library as a row with its game count.
20. **Allergies in Controls are just the ⚠️** (Khai: "just show the emoji for allergy and hover for tooltip"). In the admin Check-in section a guest with allergies shows a ⚠️ beside their name; hovering shows the words as a tooltip, and a tap (phones) shows them in a small bubble; a screen reader hears "Allergies: …". The door helpers' check-in page keeps the full badge with the words.
21. **Sorting players.** The Players section has **Sort by: Score | Name** under the search. Score (the default) lists the highest first, ties by name; Name is alphabetical, ignoring case.
22. **Switches for two-state settings** (Khai: "everywhere in admin where it is like a button switching two states it should be a toggle"). One switch control (role `switch`, 44 px, the admin theme) is used for:
    - **Standings:** Leaderboard on phones, Leaderboard on the TV (no confirm; "Hidden: scores stay secret…" under one that's off). The card has no rule above the first switch.
    - **Teams open** (Teams, step 3), which asks once more either way ("Yes, open teams", "Yes, close teams"); it replaces the Teams: Open/Closed row and its Close teams button.
    - **Show all N guesses** on a Guessing Jar.
    - **Hide checked in** (already a switch).
    Buttons stay buttons when they do something or fetch a list (Show photos, Refresh, Start, the raffle's steps). **End the night** and **Reopen** stay buttons too: ending is an event the room sees (the finale), not a setting.
23. **The night card, where you need it** (Khai: "the end the night button should be somewhere more accessible… I don't want to end and clear the night"). The night card (status, End the night or Reopen, both asking twice) shows on the dashboard, End of night, **TV** and **Showdowns**. While live it says: "For the finale: put the Leaderboard on the TV first to play the reveal (teams in third, second, then first), then end the night." and "Ending puts **Champions!** on the TV with the winning team's dressed-up selfie, closes the solo games and joining, and ends a running showdown. Nothing is deleted: Reopen puts everything back." Once ended: "The night has ended: the TV shows the Champions finale, and games and joining are closed. Reopen to carry on: scores, teams and photos are all still here."

## Data

- `events/{slug}.status`: only `live` or `ended` are written from now on; a
  stored `upcoming` reads as `live`. No migration needed.
- No other changes.

## Routes and real-time

- Pages: the eight sections above, under `app/admin/[slug]/`.
- Controls' existing API routes stay. The `start` action is removed.
  - Admin event actions: `end` and `reopen` stay.
  - Clear test data is refused once the event is ended.
- The check-in page and the admin Check-in section use the guest routes from spec 32.

## UI

Follow the admin theme (ADR-021) and `UI_CONVENTIONS.md`: 44 px tap targets;
no page-level sideways scroll at 375 px. Cards (`Card`) for each block. The
sidebar is dark slate on desktop, like the admin theme's chrome.

## Edge cases

- **Old bookmarks:** `/admin/[slug]` keeps working; it's the dashboard now.
- **Two devices on different sections** each poll their own section.
- **A link copied on a phone without clipboard access:** Copy says "Copy didn't work: press and hold the address" and shows it selected.
- **QR dialog on a phone:** the QR fits the screen width.

### Design pass (Khai, 2026-12-16)

Khai found a player's tools cluttered, select-and-button pairs unclear, teams
hard to set up, and the showdown dropdown hard to use. So:

- **A choice and its button are one control**: the select and its button sit
  joined under one label ("Move to another team" + Move, "Reset one game" +
  Reset). The TV switch is one joined pair of buttons.
- **A player's tools are grouped**: Points, Team (their team, Make captain,
  Move), Games (reset one game), with Give another restart, Remove and Ban
  phone folded under "More: restart, remove, ban".
- **Teams sets up in order**: 1. Choose captains (every player without a
  team, each with Make captain; the first 8 then Show all, and a search once
  there are more than 6),
  2. Set the team size, 3. Start the team phase, then the teams with their
  captain pickers. In the team phase the steps lose their numbers and Back to
  individual sits by the phase.
- **Showdowns are a list**, not a dropdown: every showdown with Start, a
  Played mark on the ones played tonight, "N of M played tonight", and why a
  game can't start (said once above the list when it's the same for all).
  While one runs, its step, Next and End early sit together in one panel.
- **The raffle is one stage**: where the draw is ("Ready to draw", "Names are
  flipping", the winner) and only its next step, with Raffle on the TV above.
- **The admin guest list fits a phone**: name and family on the left, a
  joined tickets stepper and a remove button on the right.
- **The door's check-in page** keeps its search and Hide checked in at the top
  while the list scrolls.

## Acceptance criteria

- [x] AC-1: Controls has the eight sections (nine since spec 35 added TV) at their own paths, in order, each behind the admin session; the current one is marked in the sidebar; old `/admin/[slug]` is the dashboard.
- [x] AC-2: On a phone, a menu button opens the sections as a drawer that closes on a pick, a tap outside or Escape; on a desktop the sidebar is always shown.
- [x] AC-3: A link card has Open (new tab), Copy and QR (a big QR code in a dialog with the address and, for Check-in, the party code).
- [x] AC-4: The dashboard shows players, guests here, teams, the phase, what the TV shows now, all four links, and End the night or Reopen.
- [x] AC-5: Each section shows its own links: Check-in has the check-in link, Showdowns and Raffle have the TV link, Teams and Players have Join and Leaderboard.
- [x] AC-6: Every link to the TV display in admin opens in a new tab.
- [x] AC-7: An event with no status, or a stored `upcoming`, is live: games and joining are open, there's no Start button or Upcoming badge; End the night and Reopen each ask first and work as before.
- [x] AC-8: Clear test data works while live (after typing CLEAR) and is refused once ended.
- [x] AC-9: Hide checked in (a toggle switch, Khai 2026-12-18) hides checked-in guests and fully checked-in families on the check-in page and the admin Check-in section; the check-in page remembers it.
- [x] AC-10: Searching highlights the matched part of names and families, ignoring case.
- [x] AC-11: After any check-in action, the page shows the server's whole list, including other helpers' changes.
- [x] AC-12: The admin Check-in section can add a guest (name, optional family).
- [x] AC-14: An Allergies column in the RSVP file shows as a ⚠ badge on the guest, or on the family when they all share it, on the check-in page and in the admin Check-in section; "n/a", "none" and "no" show nothing; re-uploading updates them.
- [x] AC-13: Every admin section, the dashboard and the drawer pass the layout sweep at 375 px and 1024 px with no page-level sideways scroll.
- [x] AC-15: Showdowns lists every showdown with its own Start, marks the ones played tonight, and says how many have been played.
- [x] AC-16: Teams sets up in order (choose captains, captains create their teams, open teams; QA round F, spec 03 AC-11 and AC-12), and makes a captain straight from the list of players without a team.
- [x] AC-18: Solo games opens on a dashboard: players playing, games played, scores in, games per player, every solo game ranked by players with runs, scores, average and best, it loads on opening and on Refresh only (QA F14).
- [x] AC-17: A player's tools are grouped (Points, Team, Games) with restart, remove and ban folded under More; a select and its button are one control under one label.

- [x] AC-19: The event's name heads the menu with a rule under it, and All events is the menu's last link.
- [x] AC-20: The Showdowns section shows no Who's played card.
- [x] AC-22: In the admin Check-in section a guest's allergies show as only the ⚠️, with the words as its tooltip and in a bubble on a tap.
- [x] AC-23: Players sort by score, highest first (the default), or by name.
- [x] AC-24: Standings, Teams open and a jar's full list are switches; Teams open asks once more; the Standings card has no rule above its first switch.
- [x] AC-25: The night card shows in TV, Showdowns, End of night and the dashboard, says ending shows Champions and deletes nothing, and once ended offers Reopen saying scores, teams and photos are still there.
- [x] AC-21: The events library shows each event's name, status and what it holds, with Open Controls and the TV link (new tab), and the game library with its count.

## Tests

- **Unit:**
  - Status reading: missing or `upcoming` means live (AC-7).
  - Clear test data refused once ended (AC-8).
- **Component:**
  - Sidebar and drawer (AC-1, AC-2).
  - Link card: Open has `target="_blank"`, Copy, QR dialog (AC-3, AC-6).
  - Dashboard (AC-4).
  - Check-in filter, highlight, add, and the list replaced after an action (AC-9 to AC-12).
  - Showdown list with Played marks (AC-15), Teams steps and captain list (AC-16), grouped player tools (AC-17).
- **E2E:** sign in, open each section from the sidebar on a phone and a tablet, check the TV link opens a new tab, and sweep the layout (AC-1, AC-2, AC-5, AC-6, AC-13).

## Out of scope

- Admin accounts or roles beyond the one passphrase.
- Real-time pushes to Controls: polling stays.
- Changing what any card does, beyond the moves and the check-in changes above.

## Open questions

Answered: A81 to A84 in `OPEN_QUESTIONS.md`.
