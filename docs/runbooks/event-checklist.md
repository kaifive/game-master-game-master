# Event checklist

Run this before and after every event. Agents: remind Khai of the "Before"
list whenever a new event file is added.

## Two weeks before

- [ ] Event file in `content/events/<slug>.ts` merged: dates, theme,
      scoring mode, join policy, games and content.
- [ ] **Blob has room.** The last event's photos are backed up and cleared
      (see "After"). Vercel Blob usage is under 100 MB. If not, back up
      and clear now.
- [ ] Firebase usage dashboard: nothing left over from the last event that
      is still reading or writing.
- [ ] Re-check free-tier limits (`reference/free-tier-budget.md`) against
      the Firebase and Vercel pricing pages.

## The week before

- [ ] Production deploy with Khai's go-ahead.
- [ ] `ADMIN_PASSPHRASE` set (change it if it was shared at the last event).
- [ ] Join code generated; QR poster printed (URL + code, large).
- [ ] Display tested on the venue's TV or projector, at full screen.
- [ ] Join and play tested on one iPhone and one Android.
- [ ] The database rules in `firebase/database.rules.json` are published to production (Firebase console → Realtime Database → Rules, or `npx firebase deploy --only database`), so screens can listen for changes instead of polling (ADR-055).
- [ ] Load test passes for the expected head count plus 20%.
- [ ] Every showdown played through with every round: `npx playwright test --project showdowns-play --no-deps` passes (`conventions/testing.md`).
- [ ] Slideshow photos in the event's Drive folder (`photosFolder`), shared as "anyone with the link can view"; Controls → TV shows the photo count (spec 35).
- [ ] Name filter reviewed for this crowd (add club or local words).
- [ ] Guest list in the event's Google Sheet (Family, Name, Allergies), shared as "anyone with the link can view", with its link in the event file (`guestSheet`; or `GUEST_SHEET_<SLUG>` in Vercel to keep it private); Controls → Check-in shows the right count. Events without a Sheet upload the RSVP `.csv` there instead. Door helpers have `/[slug]/checkin` and the party code (specs 32, 36).
- [ ] The event's `replayable` and each game's `alwaysOpen` decided. Games left
      `alwaysOpen` for testing let people play (and score) before the start.
- [ ] Test players and plays from before the party cleared with **Clear test
      data** in Controls (it deletes them for good).

## On the day

- [ ] Open Controls on your phone and the display on the TV before doors.
- [ ] Door helpers check guests in on the check-in page; walk-ins are added there. The raffle runs from the TV's Raffle screen or Controls.
- [ ] Glance at "new since you last looked" between activities.
- [ ] Triage photos right before each photo vote or slideshow.

## After (within a week)

- [ ] Set the event to `ended`.
- [ ] Export photos and kept drawings, from your laptop in the repo (ADR-042):
      `ADMIN_PASSPHRASE=<passphrase> npm run photos:export -- <slug> --site https://<site>`.
      It saves every file to `backups/<slug>/` (`photos/`, `drawings/`) with
      `files.csv` (who, when, which game, rating or points) and prints how many.
- [ ] Upload the `backups/<slug>` folder to the backup location (Google Drive
      folder `Game Master/<slug>`) and check Drive shows the same count.
- [ ] Clear them (only once the event is `ended`, and only with the exported
      count, so nothing unsaved is deleted):
      `ADMIN_PASSPHRASE=<passphrase> npm run photos:prune -- <slug> --site https://<site> --backup "Drive: Game Master/<slug>" --count <N>`.
      It deletes the files from Blob and marks each record archived with the
      backup location; Controls then shows "Backed up to …" in their place.
- [ ] Confirm Blob usage dropped.
