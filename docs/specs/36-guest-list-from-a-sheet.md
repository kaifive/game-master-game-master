# 36: The guest list comes from a Google Sheet

**Status:** Done
**Backlog:** M4
**Depends on:** 32 (check-in and raffle), 33 (allergies at check-in)

## Summary

The RSVP list lives in a Google Sheet in Khai's Drive instead of a CSV that's
uploaded (Khai, 2026-12-16). Khai, or Claude through the Drive connector,
edits the Sheet, and check-in follows within a minute: no file, no upload. The
code repository is public, so names and allergies stay out of it (ADR-052).

## User stories

- As Khai, I want to fix a name or add a guest in a Sheet, from my phone, and see it at the door.
- As Khai, I want Claude to keep the list for me without handing files back and forth.

## Behavior

1. The event file names the Sheet: `guestSheet`, a Sheet link or id (ADR-053, Khai 2026-12-17: "idc about the security"). The Sheet is shared as "anyone with the link can view", and the repository is public, so anyone who finds the link can read the guest list and allergies; Khai accepted that. `GUEST_SHEET_<SLUG>` in the server's environment (dashes as underscores) still overrides it when set. It never reaches a phone.
2. The Sheet's first tab holds the list with a header row: **Family**, **Name**, **Allergies**, in any order, the same columns and rules as the CSV (spec 32 Behavior 2, S33-AC14). A header row is required: without a Name column the Sheet is not read.
3. **When it's read:** each time the guest list is loaded (the check-in page, Controls' Check-in section, the dashboard), the server reads the Sheet's CSV export, cached for 60 seconds, so Google is asked at most once a minute.
4. **Merge (S36-AC2):** if the Sheet changed since the last merge (kept as a hash on the list), the server merges it in one transaction:
   - new rows are added as `list` guests;
   - rows that match a guest (family and name, as spec 32 Behavior 3) keep that guest, their check-in and tickets; allergies come from the Sheet;
   - `list` guests no longer in the Sheet are removed, **unless they're checked in** (Khai, 2026-12-16), so a slip in the Sheet can't erase someone at the party;
   - guests added at the door are never touched.
   An unchanged Sheet writes nothing.
5. **A Sheet that can't be read** (not shared, deleted, Google down, not CSV, no Name column, or no names at all) changes nothing: check-in shows the list as it is, and the failure is logged. An empty Sheet never empties the list.
6. A changed name is a removal and an addition (a guest who's already checked in under the old name stays, and the new name appears too); fix it in Controls by removing the old one.
7. **Controls, Check-in section:** with a Sheet, the upload is replaced by "Guest list: Google Sheet" with **Open the Sheet ↗** (new tab) and "Changes show here within a minute." Remove, tickets and Add someone work as before. An event with no Sheet set keeps the CSV upload.
8. Check-in, the raffle and tickets are unchanged.
9. End-to-end runs set `GM_GUEST_SHEET=off`, so they never read real guests.

## Data

- `content/events/*.ts`: `guestSheet?: string` (server only, not in `PublicEvent`).
- Server environment, optional: `GUEST_SHEET_<SLUG>` overrides it; `GM_GUEST_SHEET=off` turns the Sheet off.
- `guests/{slug}` (RTDB): adds `sheetHash?: string`, the hash of the last Sheet merged.

## Routes and real-time

- `GET /api/events/[slug]/guests` merges the Sheet first (Behavior 3 to 5), then answers as before.
- Controls' page passes the Sheet's link (`guestSheetUrl`) to the Check-in section, from the server.

## UI

Controls' Guests card, as in Behavior 7. Nothing changes on the check-in page.

## Edge cases

- Two helpers loading at once after a Sheet change: both merge in a transaction; the second sees the hash already stored and writes nothing.
- Duplicate rows in the Sheet: kept once.
- Over 1000 rows: the merge is refused and logged; the list is unchanged.
- Someone deleted from the Sheet after they've won: they were checked in, so they stay.

## Acceptance criteria

- [x] AC-1: A Sheet link or id gives the Sheet's CSV export address; the link comes from the event file's `guestSheet`, or `GUEST_SHEET_<SLUG>` when set, and `GM_GUEST_SHEET=off` reads none.
- [x] AC-2: A changed Sheet adds new guests, keeps matching guests with their check-in and tickets, takes allergies from the Sheet, and removes list guests no longer in it unless they're checked in; door guests are never touched.
- [x] AC-3: An unchanged Sheet writes nothing; the Sheet is read at most once a minute.
- [x] AC-4: A Sheet that can't be read, isn't CSV, has no Name column or has no names changes nothing.
- [x] AC-5: Loading the guest list on the check-in page or in Controls merges the Sheet first.
- [x] AC-6: With a Sheet, Controls' Check-in section links to it and has no upload; without one it keeps the upload.

## Tests

- Unit: Sheet id and export address; the merge rules; the hash short-cut; refusing a bad Sheet.
- Route: GET guests with a stubbed Sheet merges, and a failed read leaves the list.
- Component: the Guests card with and without a Sheet.

## Out of scope

- Writing check-ins back to the Sheet.
- More than one tab, or other columns.

## Open questions

None.
