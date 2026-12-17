# 35: A TV section, and a photo slideshow from Google Drive

**Status:** Done
**Backlog:** M4
**Depends on:** 05 (display), 24 (showdown screen), 32 (raffle screen), 33 (Controls sections)

## Summary

Controls gets a **TV** section, second in the sidebar, holding every screen the
TV can show (Leaderboard, Slideshow, Showdown, Raffle), which one is on, and a
tap to switch. Khai found the raffle hard to find (2026-12-16).

The new **Slideshow** screen is for dinner and the quiet parts of the night:
photos from a shared Google Drive folder, one at a time in a themed frame, with
a small leaderboard off to the side. Khai adds photos by dropping them into the
folder; nothing else is needed (ADR-051).

## User stories

- As Khai, I want one place that switches the TV, so I don't hunt for the raffle.
- As Khai, I want photos I drop in a Drive folder to show on the TV through the night, without uploading them anywhere else.
- As a guest at dinner, I want to see the night's photos, with the scores still there but not in the way.

## Behavior

### TV section

1. Controls' sections become: Dashboard, **TV**, Check-in, Players, Solo games, Teams, Showdowns, Raffle, End of night. The TV section is at `/admin/[slug]/tv`.
2. It shows the TV link card, then one tile per screen, in order: **Leaderboard**, **Slideshow**, **Showdown**, **Raffle**. Each tile has a name, one line on what it shows, and either "On the TV" (marked, the current screen) or a **Show on the TV** button.
3. While a showdown round is being played, the TV can't leave the showdown (the round would vanish from the room): the other tiles' buttons are disabled with "After this round".
4. The Showdown tile links to the Showdowns section to run one; the Raffle tile links to the Raffle section to draw. Showing the showdown screen with no showdown running shows the showdowns menu, as now.
5. The Slideshow tile says how many photos are in the folder ("12 photos") and has **Open the folder ↗** (new tab) to add more. With no folder in the event file it says so and can't be shown.
6. The dashboard's "On the TV" line links to the TV section ("Change").

### Slideshow

7. The event file names the Drive folder: `photosFolder`, a folder link or id. The folder must be shared as "anyone with the link can view".
8. The server reads the folder's public listing page (no key, ADR-051) and keeps the images in it (by file type: jpeg, png, heic, webp, gif), in the folder's order, skipping sub-folders, videos and other files. The list is cached for 60 seconds, so 1 TV or 10 reading it costs Drive one read a minute.
9. If Drive can't be read (down, or the page changed), the last list read since the server started is used; with none, the slideshow shows its empty state. A broken read is logged.
10. Each photo is shown from Drive's own image address at up to 1920 px wide, so photos cost no Vercel or Firebase bandwidth.
11. The TV shows one photo at a time, **8 seconds** each, looping. It cross-fades between photos (at once under reduced motion) and loads the next photo before showing it, so a slow photo never shows half drawn; a photo still loading after 15 seconds is shown anyway.
12. The TV asks for the folder's list again every 2 minutes while the slideshow is on, so new photos join the loop without a reload. A photo removed from the folder drops out at the next read.
13. **Layout (1920 x 1080):** the event banner on top; the photo in a frame filling about three quarters of the width; on the right, a narrow column with the top 5 players (individual only, Khai 2026-12-16), and the join code and a small QR code. The board hides when scores are hidden (S07-AC11) and after the night ends.
14. **The frame (Khai, 2026-12-17: "more holiday theme, maybe like candy cane border and mints"):** a thick candy-cane border of red and white diagonal stripes, a white mat around the photo, a thin red line around the photo itself, a wrapped peppermint on the top-left and bottom-right corners, turned diagonally so both twisted ends stick out past the frame, and a drop shadow, on the night background. The candy is a prop, so it keeps its real colors (the stickers' fixed palette, spec 31) in every theme. The frame hugs each photo (portrait or landscape) without cropping, and hangs straight (Khai, 2026-12-17). Each framed photo settles in over the last (a fade with a little blur and scale).
15. **Empty state:** with no photos, the frame holds "Photos coming soon" and, on a signed-in TV only, "Add photos to the Drive folder".

## Data

- `content/events/*.ts`: `photosFolder?: string` (Drive folder link or id). Server only: not in `PublicEvent`.
- Live state `screen` gains `"slideshow"` (RTDB `live/{slug}.screen`). An older stored value still reads as before.

## Routes and real-time

- `GET /api/events/[slug]/slideshow`: public. `{ photos: { id, src }[], folder: boolean }`; `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`. `folder` is false when the event names none.
- Controls `screen` action accepts `"slideshow"`; refused while a showdown round is being played ("Wait for this round to finish.").
- Controls' page passes the folder's link (`photosUrl`) to the TV section, from the server; it never reaches a phone.

## UI

- **Controls, TV section:** tiles in a 2-column grid from 640 px, 1 column on a phone; the current screen's tile has an indigo ring and an "On the TV" check; others have a secondary Show on the TV button. Links in tiles are text links.
- **TV:** as in Behavior 13 to 15, core tokens only, so any pack skins it.

## Edge cases

- A folder with hundreds of photos: the listing page shows them all; the TV loads one ahead at a time.
- HEIC photos from iPhones: Drive's image address serves them as JPEG.
- A photo still uploading: Drive lists it once done.
- The TV switching away and back: the slideshow carries on from the start; fine for a loop.
- Two Controls open: the last tap wins, as now.

## Acceptance criteria

- [x] AC-1: Controls has a TV section, second in the sidebar, with Leaderboard, Slideshow, Showdown and Raffle tiles; the current screen is marked, and Show on the TV switches the TV to that screen.
- [x] AC-2: While a showdown round is being played, the TV section can't switch away from the showdown, and the server refuses it too.
- [x] AC-3: The Slideshow tile shows the folder's photo count and opens the folder in a new tab; the Showdown and Raffle tiles link to their sections; the dashboard's On the TV line links to the TV section.
- [x] AC-4: The server reads a public Drive folder's listing without a key, keeps only images in order, and serves them with Drive image addresses; a failed read falls back to the last good list.
- [x] AC-5: The slideshow route answers from a 60-second cache and says when the event names no folder.
- [x] AC-6: The TV's Slideshow screen shows one framed photo at a time for 8 seconds, loops, and preloads the next; under reduced motion it switches without fading.
- [x] AC-7: Beside the photo the TV shows the top 5 players and the join code, hidden when scores are hidden or the night has ended.
- [x] AC-8: With no photos the frame says "Photos coming soon"; new photos join the loop within 2 minutes without a reload.
- [x] AC-9: The TV section and the Slideshow screen pass the layout sweep (375 px and 1024 px for Controls; 1920 x 1080 for the TV).

## Tests

- Unit: folder id from a link; the listing parser on a saved listing page (images kept, folders and videos skipped, order kept); fallback to the last good list; the screen action with `slideshow`, refused mid-round.
- Component: the TV section's tiles and switching; the slideshow's timing, preload, reduced motion, side board and empty state.
- E2E: switch the TV to the slideshow from the TV section, with the photo list stubbed; layout sweep.

## Out of scope

- Captions, photo order controls, or picking photos in Controls (rename files in Drive to order them).
- Videos.
- Photos taken in games (spec 13's slideshow).

## Open questions

None.
