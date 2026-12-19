"use client";

import Link from "next/link";
import { AdminRoot } from "@/components/theme";
import type { EventStatus } from "@/lib/events";
import { SignOutButton } from "./sign-in";
import { adminButtonLook, StatusBadge } from "./ui";

export type LibraryEvent = {
  slug: string;
  name: string;
  status: EventStatus;
  /** Solo games guests can play (not `off`). */
  solo: number;
  /** Showdowns the host can start (not `off`). */
  showdowns: number;
  /** Whether the night has a team phase. */
  teams: boolean;
};

const count = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** What an event holds, in one line: "15 solo games · 12 showdowns · Teams". */
const facts = (e: LibraryEvent) =>
  [
    count(e.solo, "solo game", "solo games"),
    e.showdowns > 0 ? count(e.showdowns, "showdown", "showdowns") : null,
    e.teams ? "Teams" : "Individual",
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * Every event, at /admin once signed in (S07-AC1, S33-AC21): a dark bar like
 * Controls' sidebar, then one card per event with what it holds, Open Controls
 * and the TV link, and the game library under them.
 */
export function EventLibrary({ events, games }: { events: LibraryEvent[]; games: number }) {
  return (
    <>
      <AdminRoot colorMode="dark">
        <header className="bg-gm-surface text-gm-text">
          <div className="mx-auto flex min-h-14 w-full max-w-3xl items-center justify-between gap-3 px-4">
            <span className="font-bold">Game Master</span>
            <SignOutButton />
          </div>
        </header>
      </AdminRoot>
      <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-6">
        <h1 className="m-0 text-2xl font-bold">Events</h1>
        {events.length === 0 ? (
          <p className="m-0 text-gm-text-muted">
            No events yet. Add one in <code>content/events</code>.
          </p>
        ) : (
          <ul aria-label="Events" className="m-0 grid list-none gap-3 p-0">
            {events.map((e) => (
              <li
                key={e.slug}
                aria-label={e.name}
                className="grid gap-4 rounded-gm border border-gm-border bg-gm-surface p-4 sm:p-5"
              >
                <div className="grid gap-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="m-0 text-xl font-bold text-balance">{e.name}</h2>
                    <StatusBadge status={e.status} />
                  </div>
                  <p className="m-0 text-sm text-gm-text-muted">{facts(e)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/admin/${e.slug}`}
                    aria-label={`Open Controls for ${e.name}`}
                    className={adminButtonLook("primary")}
                  >
                    Open Controls
                  </Link>
                  {/* Every TV link in admin opens in a new tab (S33-AC6). */}
                  <a
                    href={`/${e.slug}/display`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={adminButtonLook("secondary")}
                  >
                    TV display ↗
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
        {/* Every game that's been built, for planning an event (spec 23). */}
        <Link
          href="/admin/games"
          className="group flex min-h-16 items-center justify-between gap-3 rounded-gm border border-gm-border bg-gm-surface px-4 py-3 text-gm-text no-underline hover:bg-gm-bg"
        >
          <span className="grid gap-0.5">
            <span className="font-bold">Game library</span>
            <span className="text-sm text-gm-text-muted">
              Every game that&apos;s been built: {count(games, "game", "games")}
            </span>
          </span>
          <span aria-hidden="true" className="text-xl text-gm-accent-ink">
            →
          </span>
        </Link>
      </main>
    </>
  );
}
