# 38: Events from the dashboard

**Status:** Draft
**Backlog:** M5
**Depends on:** 01 (events), 23 (game library), 24 (showdowns), 33 (admin sections), 37 (previews)

## Summary

Khai makes and edits events in the admin dashboard instead of in code
(Khai, 2026-12-31: "make it easier for me to make an event from the admin
dashboard so I can choose solo games, choose if there is a team mode and
choose games ... so either I can do it manually or so that it is easier for
you to set up new events"). Today every event is a file in the repo
(ADR-003), so a new one means a code change and a deploy. Events made in the
dashboard are stored in Firestore and work exactly like file events.

## User stories

- As Khai, I want to make an event in a few minutes from my phone or laptop:
  name, look, scoring, games, showdowns, then share its link.
- As Khai, I want to start from an existing event (copy Nova's party) and
  change what's different.
- As Claude, I want to set up an event by handing the dashboard one JSON
  definition, checked by the same rules as an event file, without a deploy.

## Behavior

1. **Admin home → New event.** A form, one section at a time:
   1. **Basics:** name; the link name (slug) suggested from it; the join code
      generated (5 characters, no look-alikes), with a button for a new one;
      the host's first name.
   2. **Look:** Winter (the party), Arcade (the previews) or Plain, light or
      dark, with a live preview of the banner.
   3. **Scoring:** solo only, or solo then teams (the team phase, spec 03).
      Raffle on or off (spec 34). Replays on or off.
   4. **Solo games:** every built solo game from the game library (spec 23)
      as a checklist with its pitch. Each starts from ready-made content: the
      previews' generic content (spec 37), or the party's where it makes sense
      (Holiday Trivia, the winter words). Order by drag or up/down.
   5. **Showdowns** (only with teams): every showdown as a checklist, in the
      order they'll run, with the party's order as the default.
   6. **Extras (optional):** the slideshow's Drive folder, the guest Sheet, the
      photo form (specs 35, 36).
2. **Save** checks the whole event with the same rules as an event file
   (`validateEvent`, spec 01) and says what's wrong next to the field. A saved
   event is live at once: its link and QR show in Controls as for any event.
3. **Edit** opens the same form for a dashboard event. Changing games mid-event
   is allowed; removing a game keeps the points already scored for it.
4. **Copy** makes a new dashboard event from any event, file or dashboard,
   with a new name, link name and join code.
5. **Import JSON** (for Claude, and power use): paste an event definition; it's
   checked the same way and saved, or the errors are listed.
6. File events (Nova's party, the Obviant arcade) keep working unchanged and
   show in the dashboard as "in code", read-only, copyable.

## Data

- `eventConfigs/{slug}` in Firestore: the event definition (`EventConfig`),
  server-only (it holds the join code, ADR-020). Runtime state is unchanged
  (`events/{slug}` and the rest).
- A slug and a join code must be unique across file and dashboard events.

## Routes and real-time

- `POST /api/admin/event-configs` (create or import), `PUT
  /api/admin/event-configs/[slug]` (edit): admin only, body an `EventConfig`.
- The event registry (`lib/events`) reads file events and dashboard events;
  dashboard events are cached on the server for a minute and refreshed on save.

## UI

Admin theme (ADR-021), the shell's sections (spec 33). Phone first: one
section per screen with Back and Next on phones, all on one page on a laptop.

## Edge cases

- Two events can't share a slug or join code (refused with which one has it).
- A game type with no ready-made content (Who Dis?, Jeopardy, Geocache) can't
  be ticked in v1; it says why and points to an event file.
- Deleting a dashboard event: only once it has no players, behind a confirm.

## Open questions

See `docs/OPEN_QUESTIONS.md` (A107 to A110).

## Acceptance criteria

To be written once the open questions are answered.
