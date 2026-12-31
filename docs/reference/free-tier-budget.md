# Free-tier budget

Game Master must run free (ADR-002). Check these numbers before adding
anything that reads or writes in a loop. Limits are as of late 2026;
re-check Firebase and Vercel pricing pages before each event.

## Limits

| Service | Free limit | Our ceiling |
|---------|------------|-------------|
| Realtime Database | **100 simultaneous connections** | Counted per device. Party: ~45 devices + display + controls. Up to 100 players fits if some share phones. |
| Realtime Database | 10 GB download per month, 1 GB stored | Small |
| Firestore | 50,000 reads per day | Watch this one |
| Firestore | 20,000 writes per day | Fine |
| Firestore | 1 GiB stored | Fine |
| Anonymous Auth | Free | Fine |
| Vercel Hobby | Non-commercial use; generous function limits | Fine for a private party |
| Vercel Blob (Hobby) | 1 GB stored, 10 GB transfer, 2,000 uploads per month | **Over the limit, Blob is blocked for 30 days, not billed** |

## Following live games (ADR-055)

Screens listen for a pushed signal and fetch only when something changed, with
a fallback poll every 30 s. Each listening device holds one Realtime Database
connection, so on Spark about 95 devices listen at once (the limit is 100,
and server instances take a few); the rest fall back to polling (700 ms in a
game, 4 s otherwise), which costs Vercel requests and Firestore reads as
before. On Blaze the limit is 200,000. A signal is a few bytes, so listening
costs almost no download. Before ADR-055, polling cost about 5,000 requests
an hour per phone during games, and a TV left on about 115k a day.

## Photos

At about 300 KB per photo:

| | Photos | Stored | Uploads used |
|---|--------|--------|--------------|
| Holiday party: 50 players × 5 photos | 250 | ~75 MB | 250 of 2,000 |

Showing a 250-photo slideshow on the display 10 times uses about 750 MB of
transfer. Comfortable.

The TV slideshow (spec 35) shows photos straight from Google Drive, so it uses
none of Blob, Vercel or Firebase transfer. Its photo list is one Drive read a
minute (cached), and a TV showing it asks our server once every 2 minutes.

The guest Sheet (spec 36) is read from Google at most once a minute (cached),
only while someone has check-in or Controls open. The guest list is written
only when the Sheet changed, so it adds no Realtime Database writes in a loop.

Kept drawings (ADR-032) are SVGs of a few KB, one upload per finished run
of a game with `keepDrawings`: 50 players × 3 Quick Draw runs is ~150
uploads and under 10 MB.

Rules: always shrink on the phone first; cap at 2 MB per file; cap photos
per player per prompt. After every event, back up and clear its photos
(ADR-012, `runbooks/event-checklist.md`), so each event starts with the
full 1 GB.

## Estimate: holiday party, 50 players, 3 hours

| Activity | Count | Firestore reads | Firestore writes | RTDB download |
|----------|-------|-----------------|------------------|---------------|
| Joins and team picks | 50 | ~500 | ~200 | small |
| Solo games: 50 players × 8 games × ~8 moves | 3,200 moves | ~6,400 | ~6,400 | none |
| Awards (solo + live) | ~600 | ~1,800 | ~1,800 | small |
| Leaderboard: display + controls live, 50 phones every 15 s | 36,000 fetches | 0 | 0 | ~500 MB |
| Player hub listening to own player doc | 50 × ~30 changes | ~1,500 | 0 | none |
| Teams panel: 50 phones every 15 s, from the RTDB summary (ADR-031) | 36,000 fetches | 0 | 0 | ~100 MB |
| Team changes (captains, names, joins, moves), each rewriting the summary | ~100 | ~6,000 | ~200 | small |
| Donations | ~100 | ~300 | ~400 | small |
| Controls open all night, refreshing every minute (~55 reads each) | 180 | ~10,000 | 0 | small |
| Solo games dashboard in Controls, opened or refreshed (one read per play, ~750 each; never polled, spec 33) | ~10 | ~7,500 | 0 | none |
| Showdowns: 50 phones, TV and Controls polling the live view every 700 ms for 30 minutes (ADR-037) | ~130,000 fetches | 0 | ~2,000 | ~300 MB |
| Memory Path: the TV alone polls every 300 ms while it's played (S27-AC6), about 5 minutes a game | ~1,000 fetches | 0 | 0 | ~3 MB |
| **Total** | | **~33,500** | **~9,000** | **< 1 GB** |

About two thirds of Firestore's daily read limit, 45% of writes. Fine, with room
for a rehearsal the same day. Controls pauses its refresh while its tab is
hidden.

## Things that would break the budget

- Polling anything built from Firestore on every phone. 50 phones every
  15 seconds is 12,000 polls an hour: publish an RTDB summary instead
  (ADR-031).
- Players listening live to a Firestore collection of all players or the
  ledger. Each change costs one read per listener. Use the RTDB summary.
- Re-reading event config from Firestore. It comes from the repo.
- More than ~90 devices at once (RTDB connections). Plan B: player phones
  connect to Realtime Database only on the live page, and presence falls
  back to a Firestore heartbeat every 2 minutes. Plan C: Blaze (about $0
  at this volume, but needs a card; ask first).
