# Glossary

Use these words exactly, in code and docs. Add a term here before using a new one.

| Term | Meaning | In code |
|------|---------|---------|
| **Event** | One occasion Khai runs, such as the 2026 Wushu holiday party. Has a slug, a theme and a list of games. | `Event`, `event.slug` |
| **Slug** | The short URL name of an event, such as `holiday-2026`. | `slug` |
| **Library** | The list of every event, past and upcoming, at `/`. | |
| **Game library** | Every game type that's been built, each with a name and a one-line pitch: the admin Games page and `docs/GAMES.md`, both from one catalog (spec 23). | `catalog`, `/admin/games` |
| **Off** (a game) | A game kept in an event file but not part of the event: not listed and not playable. Beside `listed` and `hidden`. | `visibility: "off"` |
| **Device** | A browser with a lasting Firebase anonymous uid. Has one player per event (ADR-027). | `deviceUid` |
| **Player** | A person in one event. Lives on one device; a device can hold several (parent and kids). Not a global account. | `Player`, `playerId` |
| **Start over** | Replacing a phone's player with a new one. The old player is forfeited; limited per phone by `restartsPerDevice`. | `restart` |
| **Forfeited** | A player replaced by starting over: off the leaderboard, points lost, name freed. | `status: "forfeited"` |
| **Nickname** | The name a player shows in an event. Unique within the event. | `player.nickname` |
| **Join policy** | How an event admits players: `open` (instant, default) or `approval` (lobby). | `JoinPolicy` |
| **Join code** | Short code on the QR poster and display, needed to join an event. | `joinCode` |
| **Code** | Any 5-character code a player can enter or scan: an event's join code or a game code. | `code` |
| **Game code** | A code tied to one game, which either opens it (`open`) or reveals it (`unlock`). | `GameCode` |
| **Unlock** | Revealing a hidden or locked game with a code, for one player or the whole event. | `unlocks/` |
| **Quick game** | An event with a single game, whose code opens the game directly. | `kind: "quick"` |
| **Name filter** | The check that rejects inappropriate nicknames and team names as they are typed. | `checkNickname()`, `isBlockedName()` |
| **Ban** | Blocking a device from an event. | `device.banned` |
| **Lobby** | Where players wait for approval under the `approval` policy. | |
| **Scoring mode** | Whether an event is `individual`, `team` or `both`. | `scoring` |
| **Phase** | In a `both` event, whether it is in the `individual` or `team` phase. Admin switches it. | `event.phase` |
| **Team** | A captain and their team. The host makes a captain, which creates the team; the captain creates it (name, color, selfie). Since 2026-12-18 nobody else joins: the captain plays for the team. | `Team` |
| **Buzzer round** | A host-run quiz on the TV: the host opens the buzzers, captains buzz on their phones, and the host judges each team's spoken answer in buzz order (spec 12). | `buzzer` |
| **Who Dis?** | The party's buzzer round: a childhood photo on the TV with an arrow on someone; teams buzz in and say who it is (spec 12). | `pointAt` |
| **Captain** | A player the admin promotes to lead a team. Also called team leader. Names the team, plays its team games and buzzes for it. | `team.captainId` |
| **Team game** | A game with `phase: "team"`: the captain plays it on their phone for the team, and its points go to the team (ADR-030). | `game.phase` |
| **Team score** | Team awards + donations to the team. Members' own points don't count (ADR-030). | `team.points` |
| **Team selfie** | The photo a captain takes when naming the team; the host adds stickers to it, and the winners' shows on the TV at the finale (spec 31). | `selfie` |
| **Donation** | Removed (spec 34, ADR-050): a player giving some of their own points to a team. Past ones stay in the ledger as two entries. | `source.kind: "donation"` |
| **Game type** | A generic, reusable game, such as `trivia` or `jeopardy`. Code, not content. | `GameType` |
| **Game** | An instance of a game type in one event: type + content + theme variant + scoring. | `Game` |
| **Solo game** | A game a player plays alone at their own pace. Also called a mini game. | `mode: "solo"` |
| **Live session** | A game the admin runs for the whole room at once, such as Jeopardy. | `LiveSession` |
| **Round** | One question or prompt inside a live session. Opened, buzzed, judged, closed. | `Round` |
| **Buzz** | A captain pressing the buzzer during an open round. Stamped with server time. | `Buzz` |
| **Showdown** | A team game on the TV with each captain's phone as the controller: Fly-by Count, Memory Path, Blind Stop, Present Shuffle, Auction, Snowball to 21, Stocking Stuffer, Snow Sum, Share or Snatch, Last Second and more (spec 24, `docs/GAMES.md`). | `flyby`, `path`, `blindstop`, `shuffle`, `auction`, `to21`, `stockings`, `snowsum`, `snatch`, `lastsecond` |
| **Who's played** | The host's list in Controls of each team's people (joined players plus names added by hand), marked once they've played a showdown turn, so nobody goes again until everyone has. Kept for the whole event (ADR-038). | `played`, `Played` |
| **Slideshow** | The TV screen of photos from the event's shared Google Drive folder, dropped one slide at a time as prints onto a stack, with the join QR code and a small leaderboard in a column beside them (spec 35, ADR-051). | `screen: "slideshow"`, `photosFolder` |
| **Print** | One photo on the slideshow's table: the whole photo in a white border, tilted, taped at two to four corners (spec 35). The last 4 slides' prints make the stack. | `Print`, `tapeFor`, `STACK_DEPTH` |
| **TV section** | The Controls section that switches what the TV shows: Leaderboard, Slideshow, Showdown or Raffle (spec 35). | `/admin/[slug]/tv` |
| **Showdown screen** | The TV screen that shows showdowns, which the host switches to and from like the leaderboard (ADR-038). | `screen: "showdown"` |
| **Judge** | The admin marking a buzz right or wrong. | `judge()` |
| **Result** | The finished outcome of one player's solo game. One scored result per player per game. | `GameResult` |
| **Award** | One grant of points, to a player or a team. Always a ledger entry. | `Award` |
| **Ledger** | The append-only list of every award, donation and void. Source of truth for points. | `ledger` |
| **Void** | Cancelling an award by adding a reversing entry. Nothing is deleted. | `voidAward()` |
| **Total** | A player's or team's points, derived from the ledger. | `total` |
| **Leaderboard** | Ranked totals, kept as a summary for live screens. | `LeaderboardSummary` |
| **Teams summary** | What phones see of teams, rewritten by the server after every team change so polls never read Firestore (ADR-031). | `TeamsSummary` |
| **Photo** | A picture a player uploaded in an event. File in Vercel Blob, record in Firestore. | `Photo` |
| **Photo challenge** | A solo game type that asks for photos of something; the host rates each from 0 to 100 and the best rating sets the points (spec 20). Spot and Snipe at the holiday party. | `type: "photo-challenge"` |
| **Triage** | The admin swiping through pending photos: right to approve, left to hide. | `/admin/[event]/photos` |
| **Photo vote** | Approved photos for one prompt sent to every player to vote for the best. | `/[event]/vote/[game]` |
| **Recap** | Final standings and approved photos of an event. Admin only. | `/admin/[event]/recap` |
| **Kept drawing** | A finished run's drawing from a game with `keepDrawings`, saved as an SVG in Vercel Blob with a Firestore record (ADR-032). | `DrawingRecord` |
| **Secret Word** | A five-letter word puzzle game (`type: "word"`): guess the event's secret word in a few tries (spec 19). | `word` |
| **Number Slide** | The sliding tile puzzle game (`type: "slide"`): put numbered tiles back in order (spec 21). | `slide` |
| **Block Fit** | The shape-fitting game (`type: "blocks"`): fit grid pieces into a rectangle (spec 22). | `blocks` |
| **Moment** | Something worth celebrating on the display (a lead change, a game finished). Written by the server. | `moments/{slug}` |
| **Toast chain** | The stack of small, auto-expiring toasts on the display for frequent moments. | `<ToastChain>` |
| **Stage** | The lane for big, rare moments: one at a time, full celebration. Small moments go to the toast chain. | `laneFor()` |
| **Celebration** | The animation and sound played for a moment or a finished game. | `celebrate()` |
| **Presence** | Whether a player is connected right now. | `presence` |
| **Controls** | The admin's page for running an event. | `/admin/[event]` |
| **Display** | The read-only big-screen page for the room. | `/[event]/display` |
| **Style pack** | A complete look an event can pick: tokens, fonts, slot skins, icons, motion presets. Applies to the player client and TV. | `StylePack`, `style.pack` |
| **Slot** | A generic component name, such as `ScoreCard` or `Tile`, with one props contract and a default. A style pack may supply its own version. | `useSlots()` |
| **Theme** | The resolved look on screen: a style pack + variant + color mode. The admin layer has its own fixed theme. | `Theme` |
| **Variant** | A named override on top of a style pack, such as `holiday`. | `style.variant` |
| **StyleRoot** | The root of every player and TV page: applies the event's pack, variant and color mode and provides its slots. | `<StyleRoot>` |
| **AdminRoot** | The root of every admin page: the fixed admin theme and default slots. | `<AdminRoot>` |
| **Admin layer** | Library, sign-in, controls, triage and recap. One standard look for every event. | |
| **Color mode** | Light or dark within a theme. | `colorMode` |
| **Renderer** | The React view of a game type. Uses theme tokens only. | `Renderer.tsx` |
| **Logic** | The pure functions of a game type: create, apply move, is over, score. | `logic.ts` |
| **Play** | One player's single run at one solo game. Server-owned; scored once when it ends. | `PlayRecord`, `plays/{gameId}_{playerId}` |
| **Instructions box** | The rules shown before a game starts; the play begins when it is closed. | `Instructions` |
| **Guest** | A person on the event's RSVP list or added at the door, checked in or not (spec 32). Not a player: a guest needn't have joined on a phone. | `Guest` |
| **Check-in** | Marking a guest as here; the check-in page, opened with the party code, is for door helpers (spec 32). | `checkedIn`, `x-checkin-code` |
| **Guest Sheet** | The Google Sheet in Khai's Drive that holds an event's guest list (Family, Name, Allergies); check-in merges it within a minute (spec 36). | `guestSheet`, `GUEST_SHEET_<SLUG>`, `sheetHash` |
| **Ticket** | One raffle entry. A checked-in guest holds 1 + extra − won (spec 32). | `extra`, `won` |
| **Raffle** | One prize drawn on the TV's Raffle screen: names flip, Stop draws a ticket, then Claimed or Not here (spec 32). | `raffle` |
| **Draw** | One flip-and-stop inside a raffle; Not here starts another draw for the same raffle. | `drawId` |
