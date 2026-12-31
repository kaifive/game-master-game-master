"use client";

import { useSignal } from "@/components/live/use-signal";
import { useCallback } from "react";
import { useOptionalDevice } from "@/components/players/device";
import { useSlots } from "@/components/slots/registry";
import { standingsApi } from "@/lib/points";
import { SkeletonList } from "@/components/ui/skeleton";
import { usePoll } from "./use-poll";

export const PHONE_POLL_MS = 15_000;

/**
 * The party page's leaderboard: top 5, and your own place below it with your
 * rank if you're further down (S05-AC2). In the team phase, every team and
 * your team's place come first (S03-AC8). Works before joining too.
 */
export function PhoneLeaderboard({ slug }: { slug: string }) {
  const { LeaderboardRow } = useSlots();
  const playerId = useOptionalDevice()?.active?.id ?? null;
  const load = useCallback(async () => {
    const res = await standingsApi.phone(slug, playerId);
    return res.ok ? res.data : null;
  }, [slug, playerId]);
  const standings = usePoll(load, PHONE_POLL_MS, undefined, useSignal(slug, "board"));
  if (!standings) return <SkeletonList label="Loading the leaderboard" rows={6} />;
  if (standings.hidden)
    return (
      <p className="m-0 text-lg">
        The host is keeping the scores secret for now. Keep playing: every point still counts!
      </p>
    );
  const { top, me, teams, myTeam } = standings;
  const inTop = playerId !== null && top.some((r) => r.id === playerId);
  const mine = myTeam ? teams.find((t) => t.id === myTeam.id) : undefined;

  return (
    <>
      {teams.length > 0 && (
        <section aria-labelledby="teams-board-heading" className="grid gap-2">
          <h2 id="teams-board-heading" className="m-0 font-gm-display text-2xl font-bold">
            Teams
          </h2>
          {mine && myTeam && (
            <p className="m-0 text-lg">
              <strong className="font-gm-display">{mine.name}</strong> is{" "}
              <strong>#{myTeam.rank}</strong> with <strong>{myTeam.points}</strong> points
            </p>
          )}
          <ol aria-label="Team standings" className="m-0 list-none p-0">
            {teams.map((t) => (
              <LeaderboardRow
                key={t.id}
                rank={t.rank}
                name={t.name}
                score={t.points}
                team={t.color}
                highlight={t.id === myTeam?.id}
              />
            ))}
          </ol>
        </section>
      )}
      <section aria-labelledby="board-heading" className="grid gap-2">
        <h2 id="board-heading" className="m-0 font-gm-display text-2xl font-bold">
          Players
        </h2>
        {top.length === 0 ? (
          <p className="m-0 text-gm-text-muted">No scores yet. Play a game to get on the board.</p>
        ) : (
          <ol aria-label="Leaderboard" className="m-0 list-none p-0">
            {top.map((r) => (
              <LeaderboardRow
                key={r.id}
                rank={r.rank}
                // The highlight shows it's you; the row says "(you)" to screen readers only (Khai, 2026-12-19).
                name={r.nickname}
                score={r.points}
                highlight={r.id === playerId}
                you={r.id === playerId}
              />
            ))}
            {me && !inTop && (
              <>
                <li aria-hidden="true" className="py-1 text-center text-gm-text-muted">
                  ⋯
                </li>
                <LeaderboardRow rank={me.rank} name="You" score={me.points} highlight />
              </>
            )}
          </ol>
        )}
      </section>
    </>
  );
}
