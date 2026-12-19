# 35: A TV section, and a photo slideshow from Google Drive

**Status:** Done
**Backlog:** M4
**Depends on:** 05 (display), 24 (showdown screen), 32 (raffle screen), 33 (Controls sections)

## Summary

Controls gets a **TV** section, second in the sidebar, holding every screen the
TV can show (Leaderboard, Slideshow, Showdown, Raffle), which one is on, and a
tap to switch. Khai found the raffle hard to find (2026-12-16).

The new **Slideshow** screen is for dinner and the quiet parts of the night:
photos from a shared Google Drive folder, dropping one by one as prints onto a
stack, with the join QR code and a small leaderboard in a column on the right. Khai adds photos by dropping them into the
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
8. The server reads the folder's public listing page (no key, ADR-051) and keeps the images in it (by file type: jpeg, png, heic, webp, gif), in the folder's order, skipping videos and other files. Then it reads the sub-folders, two levels down, and adds their images after the folder's own (Khai, 2026-12-19), at most 12 folders in all; so a Google Form's "(File responses)" folder, with its folder per question, can be moved into the photos folder. The list is cached for 60 seconds, so 1 TV or 10 reading it costs Drive one read a minute.
9. If Drive can't be read (down, or the page changed), the last list read since the server started is used; with none, the slideshow shows its empty state. A broken read is logged.
10. Each photo is shown from Drive's own image address at up to 1920 px wide, so photos cost no Vercel or Firebase bandwidth.
11. The TV shows a new slide (one photo, or two portraits, see 27) every **8 seconds**, counting its drop, looping in a shuffled order (see 23). Each slide drops onto the stack (see 24; at once under reduced motion). It loads the next 3 photos ahead, so a photo never shows half drawn. If the next photo is still loading at 8 seconds, the next one that has loaded goes first and the slow one keeps its place after it, so the loop keeps its pace (Khai, 2026-12-19: "it should preload a couple before so it doesn't consistently go over"); only when none of the 3 has loaded does the slide wait, and a photo still loading after 15 seconds is shown anyway. Only the photos just ahead are kept loaded.
12. The TV asks for the folder's list again every 2 minutes while the slideshow is on, so new photos join the loop without a reload. A photo removed from the folder drops out at the next read.
13. **Layout (1920 x 1080):** replaced by 26. The top 5 players are individual only (Khai, 2026-12-16). The board hides when scores are hidden (S07-AC11) and after the night ends.
14. **The frame (replaced by 24 and 25, 2026-12-19; Khai, 2026-12-17: "more holiday theme, maybe like candy cane border and mints"):** a thick candy-cane border of red and white diagonal stripes, a white mat around the photo, a thin red line around the photo itself, a wrapped peppermint on the top-left and bottom-right corners, turned diagonally so both twisted ends stick out past the frame, and a drop shadow, on the night background. The candy is a prop, so it keeps its real colors (the stickers' fixed palette, spec 31) in every theme. The frame is always the same landscape size (see 22) and hangs straight (Khai, 2026-12-17). Each framed photo settles in over the last (a fade with a little blur and scale).
15. **Empty state:** with no photos, the table holds "Photos coming soon" and, on a signed-in TV only, "Add photos to the Drive folder".

### QA round F (Khai, 2026-12-18)

16. **The slideshow is the TV's main screen.** It shows for most of the night and when guests arrive, so a fresh event starts on it (the TV's default screen). The photos take most of the page (see 26). The right column holds, top to bottom: **Scan to join** (the QR code and the short address), the top 5 players, and the latest-points toasts. The QR code's link already carries the party code, so the code itself isn't shown.
17. **The leaderboard is the end-of-night reveal.** It has no QR code and no latest points. In the team phase, switching to it plays the reveal: the top 10 players come in from the bottom up; after 4 seconds the teams are announced third, second, then first, 3.5 seconds apart, each podium card turning over from "?" to the team's color, name and points, with confetti on the winners. No announcer's heading over the podium (Khai, 2026-12-19: no "Tonight's results" or "And the winners are…"); each card says its place. Places 4 and below stay hidden until 1st place is revealed, then come in, so they can't give the podium away (Khai, 2026-12-19). It starts over each time the TV switches to it; under reduced motion everything shows at once. Before teams exist it is the individual results board; once the night has ended it is the finale (spec 31).
18. **The TV's views menu.** On a signed-in TV, the holly in the banner is a button that opens the views menu: Slideshow, Leaderboard, Showdowns, Raffle, the current one checked. Mid-round only the showdown can be picked ("Other views after this round"). The corner host bar keeps only the current screen's own controls: the raffle's Start, Stop, Claimed and Not here on the Raffle screen; Next and End early on the Showdown screen while one runs; nothing on the slideshow or leaderboard.
19. **Controls' TV section:** the cards are in the order Slideshow, Leaderboard, Showdown, Raffle, and the card itself is the switch ("Tap to show"); the current one says "On the TV". The Showdowns section's "TV shows" switch is Slideshow or Showdown.

### Party day (Khai, 2026-12-19)

20. **The frame's size** (replaced by 24, 2026-12-19). The frame's contents are 58% of the page's width by 62% of its height; the peppermints are a little smaller than before so they stay on screen.
21. **Guests send photos through a Google Form.** The event file names it (`photoForm`, the form's link). Controls' TV section, and the dashboard's links, show a "Send a photo (for guests)" link card with Open, Copy and a QR code; the TV doesn't show it. The form has one File upload question (images only); Google makes guests sign in to upload. Its "(File responses)" folder goes inside the photos folder, so new photos join the loop within 2 minutes (behavior 8 and 12).
22. **No empty space round portraits (replaced by 24 and 27, 2026-12-19; Khai: "I don't like how much empty space there is").** Each photo shows whole, never cropped, over a soft, dimmed, blurred copy of itself that fills the rest of the frame. When a portrait comes up and another portrait is among the next 4 photos already loaded (or is the very next photo), the two share the frame side by side, split by a strip of the white mat, and the second is moved up so it isn't shown again on its own. A landscape photo, a square one, or a portrait with no partner shows alone. Four ways were tried with the party's photos (the frame hugging the photo as before, the blurred fill alone, two portraits hugged side by side, and two portraits in the fixed frame with the blurred fill); the last, with the blurred fill for a lone portrait, fills the frame with photo and keeps the frame still between slides.
23. **Shuffled (Khai, 2026-12-19: "Photos should shuffle on the slideshow not in the drive order").** Each pass through the folder is a fresh shuffle, and a pass never starts with the photo just shown. Photos added to the folder join at random places in what's left of this pass, without starting over; photos removed drop out.

### Prints on a table (Khai, 2026-12-19: the frame felt "off")

Three looks were tried with the party's photos: the frame, a full-screen
screensaver, and prints dropped onto a table. Khai picked the prints.

24. **The stack.** Each slide drops onto a dark table as a print: the whole photo in its own shape, never cropped, as big as the table allows (up to 69% of the screen's height, 56% of its width), in a white border with a deeper bottom edge, a little tilted, a little off center, with a deep shadow. The last 4 slides stay on the table, newest on top; each one further down is a little darker. A print takes 0.9 seconds to drop from a little above and larger, turning to its tilt as its shadow settles. A print is paper: it is fully opaque within the first 0.12 seconds, so one photo never shows through another. Under reduced motion each print is simply there. Only the newest slide's photos are announced to screen readers.
25. **Candy-cane tape.** Each print is held by short strips of red and white striped washi tape (7% by 2.2% of the screen's height, slightly see-through, torn ends), each centered on a corner, half on the border and half off, square across the corner within 12 degrees either way. A print has tape on two corners (opposite each other), three, or all four; which corners and each strip's angle come from the photo, so a print is taped the same way every time and no two look stamped. The tape is a prop, so it keeps its real colors in every theme. No other holiday props on the table.
26. **Layout (1920 x 1080).** The table fills the left of the screen, top to bottom; there is no banner across the top. The right column (28% of the width) holds, top to bottom: the event banner, **Scan to join** with a big QR code (27% of the screen's height, high up so it scans from across the room) and the short address, the top 5 players, and the latest-points toasts.
27. **Portrait pairs.** When a portrait comes up and another portrait is among the next 4 photos already loaded (or is the very next photo), the two land as a pair: side by side, overlapping a little, each at its own tilt (Khai: "maybe still overlapping a bit based on their own unique rotation"). The first drops, then the second half a second later (Khai: "one two drop"). The second is moved up so it isn't shown again on its own. A landscape photo, a square one, or a portrait with no partner lands alone.

## Data

- `content/events/*.ts`: `photosFolder?: string` (Drive folder link or id) and `photoForm?: string` (the form's link). Server only: not in `PublicEvent`.
- Live state `screen` gains `"slideshow"` (RTDB `live/{slug}.screen`). An older stored value still reads as before.

## Routes and real-time

- `GET /api/events/[slug]/slideshow`: public. `{ photos: { id, src }[], folder: boolean }`; `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`. `folder` is false when the event names none.
- Controls `screen` action accepts `"slideshow"`; refused while a showdown round is being played ("Wait for this round to finish.").
- Controls' page passes the folder's link (`photosUrl`) to the TV section, from the server; it never reaches a phone.

## UI

- **Controls, TV section:** tiles in a 2-column grid from 640 px, 1 column on a phone; the current screen's tile has an indigo ring and an "On the TV" check; others have a secondary Show on the TV button. Links in tiles are text links.
- **TV:** as in Behavior 15 and 24 to 27, core tokens only apart from the tape, so any pack skins it.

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
- [x] AC-6: The TV's Slideshow screen drops a new slide onto the stack every 8 seconds, loops, and preloads the next; under reduced motion each print is simply there.
- [x] AC-7: Beside the photo the TV shows the top 5 players and the join code, hidden when scores are hidden or the night has ended.
- [x] AC-8: With no photos the table says "Photos coming soon"; new photos join the loop within 2 minutes without a reload.
- [x] AC-9: The TV section and the Slideshow screen pass the layout sweep (375 px and 1024 px for Controls; 1920 x 1080 for the TV).
- [x] AC-10: The TV starts on the slideshow; on a signed-in TV the banner's holly opens the views menu (mid-round only the showdown), and the host bar shows only the current screen's controls.
- [x] AC-11: The slideshow's right column shows Scan to join (a QR code carrying the party code, and the short address, with no code shown) above the top players, and new points arrive there as toasts.
- [x] AC-12: The leaderboard shows no QR code and no latest points.
- [x] AC-13: In the team phase the leaderboard reveals the top players, then the teams third, second and first, each after a pause, with no heading over the podium; places 4 and below show only once 1st place is revealed.
- [x] AC-14: In Controls' TV section, tapping a screen's card shows it on the TV.
- [x] AC-15: With a `photoForm` in the event file, Controls shows a "Send a photo" link card with its QR code; the TV doesn't.
- [x] AC-16: The photos play shuffled: each pass is a fresh shuffle of every photo, never starting with the photo just shown; new photos join the pass under way and removed ones drop out.
- [x] AC-17: Two portraits in a row land as a pair, side by side, each at its own tilt, the second half a second after the first; a landscape lands alone.
- [x] AC-18: The next 3 photos load ahead; a photo still loading at 8 seconds is passed over for the next one that has loaded, so each slide still changes on time.
- [x] AC-19: The last 4 slides stay on the table as prints, newest on top, each whole in its own shape at its own tilt; only the newest is announced.
- [x] AC-20: Each print is taped across two (opposite), three or four corners, each strip within 12 degrees of square, the same way every time for a photo.
- [x] AC-21: The right column shows, top to bottom, the event banner, the join QR code and short address, the top players and the toasts; the table fills the rest of the screen.

## Tests

- Unit: folder id from a link; the listing parser on a saved listing page (images kept, folders and videos skipped, order kept); fallback to the last good list; the screen action with `slideshow`, refused mid-round.
- Unit: the shuffle, the queue kept in step with the folder, and pairing portraits (`lib/slideshow/order.ts`).
- Unit: which corners are taped and how each strip turns.
- Component: the TV section's tiles and switching; the slideshow's timing, preload, reduced motion, shuffle, the stack, portrait pairs and their one-two drop, the tape, the right column and empty state.
- E2E: switch the TV to the slideshow from the TV section, with the photo list stubbed; layout sweep.

## Out of scope

- Captions, photo order controls, or picking photos in Controls (rename files in Drive to order them).
- Videos.
- Photos taken in games (spec 13's slideshow).

## Open questions

None.
