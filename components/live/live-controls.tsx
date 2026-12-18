"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { sectionHref } from "@/lib/admin";
import { slideshowApi } from "@/lib/slideshow";
import { AdminButton, adminButtonLook, Card, field, Segmented } from "@/components/admin/ui";
import { EndEarly } from "./game-menu";
import { CheckIcon } from "@/components/icons/game";
import {
  adminLiveApi,
  type AdminLiveAct,
  type AdminLiveView,
  type Roster,
  type Screen,
} from "@/lib/live";
import { cx } from "@/lib/ui";
import { LIVE_RENDERERS } from "./renderers";
import { useHeld, useLive } from "./use-live";

const STEP_NAME: Record<string, string> = {
  intro: "How to play",
  play: "Playing",
  results: "Results",
  final: "Standings update",
};

type Act = (a: AdminLiveAct) => void;

const swatch = (color: number) => `var(--gm-team-${String(color)})`;

/**
 * What the TV shows: the slideshow or the showdown (S24-AC9; the slideshow is
 * the TV's main screen, QA 2026-12-18). Not the slideshow while a round is
 * being played, which would hide it from the room (QA, 2026-11-25).
 */
function ScreenSwitch({ view, act, busy }: { view: AdminLiveView; act: Act; busy: boolean }) {
  const playing = view.active && view.session.step === "play";
  return (
    <div className="grid gap-1">
      <Segmented<Screen>
        label="TV shows"
        value={view.screen}
        disabled={busy}
        options={[
          {
            value: "slideshow",
            label: "Slideshow",
            disabled: playing && view.screen !== "slideshow",
          },
          { value: "showdown", label: "Showdown" },
        ]}
        onChange={(screen) => {
          act({ action: "screen", screen });
        }}
      />
      {playing && view.screen === "showdown" && (
        <span className="text-sm text-gm-text-muted">Slideshow after the round.</span>
      )}
    </div>
  );
}

/**
 * Every showdown in a list, with which have been played tonight, and Start on
 * each. One that can't run with these teams says why (S24-AC11).
 */
function ShowdownList({ view, act, busy }: { view: AdminLiveView; act: Act; busy: boolean }) {
  if (view.games.length === 0)
    return <p className="m-0 text-gm-text-muted">This event has no showdowns.</p>;
  const finished = view.finished ?? [];
  const played = view.games.filter((g) => finished.includes(g.id)).length;
  // One reason for every game (like "Start the team phase first.") is said once, above the list.
  const reasons = new Set(view.games.map((g) => g.blocked));
  const shared = reasons.size === 1 ? view.games[0]?.blocked : null;
  return (
    <div className="grid gap-2">
      {shared && (
        <p role="status" className="m-0 rounded-gm bg-gm-bg px-3 py-2 text-sm font-bold">
          {shared}
        </p>
      )}
      <p className="m-0 text-sm text-gm-text-muted">
        {played} of {view.games.length} played tonight
      </p>
      <ul
        aria-label="Showdowns"
        className="m-0 grid list-none rounded-gm border border-gm-border p-0"
      >
        {view.games.map((g) => {
          const done = finished.includes(g.id);
          return (
            <li
              key={g.id}
              className="flex items-center justify-between gap-3 border-t border-gm-border px-3 py-2 first:border-t-0"
            >
              <span className="grid min-w-0 gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className={cx("font-bold", done && "text-gm-text-muted")}>{g.title}</span>
                  {done && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gm-bg px-2 py-0.5 text-xs font-bold text-gm-text-muted ring-1 ring-gm-border">
                      <CheckIcon size={12} />
                      Played
                    </span>
                  )}
                </span>
                {g.blocked && !shared && (
                  <span className="text-sm text-gm-text-muted">{g.blocked}</span>
                )}
              </span>
              <button
                type="button"
                aria-label={`Start ${g.title}`}
                disabled={busy || g.blocked !== null}
                onClick={() => {
                  act({ action: "start", gameId: g.id });
                }}
                className={cx(
                  adminButtonLook(done || g.blocked ? "secondary" : "primary"),
                  "shrink-0",
                )}
              >
                {done ? "Again" : "Start"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** One team in Who's played: tap a name when they've played (S24-AC2). */
function TeamPlayed({ team, act, busy }: { team: Roster; act: Act; busy: boolean }) {
  const inputId = useId();
  const [name, setName] = useState("");
  return (
    <li className="grid gap-2 border-t border-gm-border pt-3 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block size-3 shrink-0 rounded-full"
            style={{ background: swatch(team.color) }}
          />
          <span className="truncate font-bold">{team.name}</span>
          <span className="text-sm text-gm-text-muted tabular-nums">
            {team.done} of {team.total} played
          </span>
        </span>
        {team.everyone && (
          <AdminButton
            tone="secondary"
            disabled={busy}
            onClick={() => {
              act({ action: "reset", teamId: team.teamId });
            }}
          >
            Everyone&apos;s played: start over
          </AdminButton>
        )}
      </div>
      <ul aria-label={`${team.name} people`} className="m-0 flex list-none flex-wrap gap-2 p-0">
        {team.people.map((p) => (
          <li key={p.id} className="flex">
            <button
              type="button"
              aria-pressed={p.played}
              disabled={busy}
              onClick={() => {
                act({ action: "played", teamId: team.teamId, personId: p.id, played: !p.played });
              }}
              className={cx(
                "inline-flex min-h-11 items-center gap-1 border-2 px-3 text-sm font-bold text-gm-text",
                p.added ? "rounded-l-full" : "rounded-full",
                p.played ? "" : "border-dashed border-gm-border bg-gm-surface",
              )}
              style={
                p.played
                  ? {
                      borderColor: swatch(team.color),
                      background: `color-mix(in srgb, ${swatch(team.color)} 40%, transparent)`,
                    }
                  : undefined
              }
            >
              {p.played && <CheckIcon size={16} />}
              {p.name}
            </button>
            {p.added && (
              <button
                type="button"
                aria-label={`Remove ${p.name}`}
                disabled={busy}
                onClick={() => {
                  act({ action: "remove", teamId: team.teamId, personId: p.id });
                }}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-r-full border-2 border-l-0 border-gm-border bg-gm-surface text-gm-text-muted"
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          act({ action: "add", teamId: team.teamId, name });
          setName("");
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Add someone to {team.name}
        </label>
        <input
          id={inputId}
          value={name}
          maxLength={28}
          placeholder="Add someone without a phone"
          autoComplete="off"
          onChange={(e) => {
            setName(e.target.value);
          }}
          className={field}
        />
        <AdminButton type="submit" tone="secondary" disabled={busy || !name.trim()}>
          Add
        </AdminButton>
      </form>
    </li>
  );
}

/** Who's played, every team (S24-AC2, ADR-038). */
export function WhosPlayed({ view, act, busy }: { view: AdminLiveView; act: Act; busy: boolean }) {
  return (
    <Card title="Who's played">
      {view.played.length === 0 ? (
        <p className="m-0 text-gm-text-muted">Teams show here once they&apos;re made.</p>
      ) : (
        <div className="grid gap-3">
          <p className="m-0 text-sm text-pretty text-gm-text-muted">
            Tap someone once they&apos;ve played. Kept all night, across every showdown.
          </p>
          <ul aria-label="Who's played" className="m-0 grid list-none gap-3 p-0">
            {view.played.map((t) => (
              <TeamPlayed key={t.teamId} team={t} act={act} busy={busy} />
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/**
 * The Showdown card in Controls (S11-AC1, S24-AC1, AC9): what the TV shows,
 * start a showdown, step it with Next (labelled with what it'll do), end it,
 * and see each team's points.
 */
/**
 * Before round 1: how many captains' phones are on the controller, so the host
 * knows the room is ready before Next (QA, 2026-12-18).
 */
function ControllersReady({ view }: { view: AdminLiveView & { active: true } }) {
  const ready = new Set(view.controllers);
  const waiting = view.teams.filter((t) => !ready.has(t.id));
  return (
    <p role="status" className="m-0 text-base">
      {waiting.length === 0 ? (
        <span className="flex items-center gap-1 font-bold text-gm-tile-correct">
          <CheckIcon size={18} /> Every captain&apos;s phone is on the controller.
        </span>
      ) : (
        <>
          <strong>
            {view.teams.length - waiting.length} of {view.teams.length}
          </strong>{" "}
          captains&apos; phones are on the controller. Waiting for{" "}
          {waiting.map((t) => t.name).join(", ")}.
        </>
      )}
    </p>
  );
}

export function LiveCard({ view, act, busy }: { view: AdminLiveView; act: Act; busy: boolean }) {
  const held = useHeld(view.active ? view.nextInMs : null);
  const ready = new Set(view.controllers);
  return (
    <Card title={view.active ? `Showdown: ${view.session.title}` : "Showdown"}>
      <div className="grid gap-4">
        <ScreenSwitch view={view} act={act} busy={busy} />
        {!view.active ? (
          <ShowdownList view={view} act={act} busy={busy} />
        ) : (
          <>
            <div className="grid gap-3 rounded-gm bg-gm-bg p-3">
              <p className="m-0 text-xl font-bold" aria-live="polite">
                {STEP_NAME[view.session.step] ?? view.session.step}
                {view.session.round > 0 &&
                  view.session.step !== "final" &&
                  ` · round ${String(view.session.round)} of ${String(view.session.rounds)}`}
              </p>
              {(() => {
                const Host = LIVE_RENDERERS[view.session.type]?.Host;
                return Host && view.host ? (
                  <Host view={view} host={view.host} act={act} busy={busy} />
                ) : null;
              })()}
              {view.session.step === "intro" && <ControllersReady view={view} />}
              <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
                {view.next && (
                  <AdminButton
                    disabled={busy || held}
                    onClick={() => {
                      act({
                        action: "next",
                        at: { step: view.session.step, round: view.session.round },
                      });
                    }}
                  >
                    {view.next}
                  </AdminButton>
                )}
                {/* Asked twice, and not on the last step, where Next ends it (QA, 2026-11-25). */}
                {view.session.step !== "final" && (
                  <EndEarly
                    disabled={busy}
                    onEnd={() => {
                      act({ action: "end" });
                    }}
                    className={adminButtonLook("danger")}
                  />
                )}
              </div>
            </div>
            <ul aria-label="Teams in the showdown" className="m-0 grid list-none gap-2 p-0">
              {view.teams.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-gm border border-gm-border px-3 py-2"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="inline-block size-3 shrink-0 rounded-full"
                      style={{ background: swatch(t.color) }}
                    />
                    <span className="truncate font-bold">{t.name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span
                      className={cx(
                        "flex items-center gap-1 text-sm font-bold",
                        ready.has(t.id) ? "text-gm-tile-correct" : "text-gm-text-muted",
                      )}
                    >
                      {ready.has(t.id) ? (
                        <>
                          <CheckIcon size={16} /> Phone on
                        </>
                      ) : (
                        "No phone yet"
                      )}
                    </span>
                    <span className="font-bold tabular-nums">
                      {t.roundPoints ? `+${String(t.roundPoints)} · ` : ""}
                      {t.score}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Card>
  );
}

/** The Showdown card and Who's played, following the session (S11-AC4) and sending the host's actions. */
/**
 * The raffle (spec 32): put it on the TV, then one stage that says where the
 * draw is and offers only its next step: Start, Stop, then Claimed or Not here
 * once the winner has landed. Each step carries its draw (S32-AC11).
 */
export function RaffleCard({ view, act, busy }: { view: AdminLiveView; act: Act; busy: boolean }) {
  const r = view.raffle;
  // Landing until landsAt, on this device's clock from the server's (S32-AC9).
  const landing = useHeld(
    r.status === "landing" && r.landsAt !== null ? r.landsAt - view.serverNow : null,
  );
  const status = r.status === "landing" && !landing ? "landed" : r.status;
  const step = (s: "start" | "stop" | "claim" | "notHere") => {
    act({ action: "raffle", step: s, ...(r.drawId ? { drawId: r.drawId } : {}) });
  };
  const onTv = view.screen === "raffle";
  const midRound = view.active && view.session.step === "play";
  const headline =
    status === "idle"
      ? "Ready to draw"
      : status === "flipping"
        ? "Names are flipping"
        : status === "landing"
          ? "Drawing…"
          : (r.winner ?? "No winner");
  return (
    <Card title="Raffle">
      <div className="grid gap-4">
        {view.notice && (
          <p role="status" className="m-0 text-sm font-bold text-gm-danger">
            {view.notice}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {onTv ? (
            <p className="m-0 inline-flex items-center gap-2 font-bold" role="status">
              <CheckIcon size={16} />
              The raffle is on the TV
            </p>
          ) : (
            <AdminButton
              tone="secondary"
              disabled={busy || midRound}
              onClick={() => {
                act({ action: "screen", screen: "raffle" });
              }}
            >
              Raffle on the TV
            </AdminButton>
          )}
          {!onTv && midRound && (
            <span className="text-sm text-gm-text-muted">After this showdown round.</span>
          )}
        </div>

        <div className="grid gap-3 rounded-gm bg-gm-bg p-4 text-center">
          <p
            className={cx(
              "m-0 font-bold text-balance",
              status === "landed" ? "text-3xl" : "text-xl",
              status === "landing" && "text-gm-text-muted",
            )}
            role="status"
          >
            {headline}
          </p>
          <p className="m-0 text-sm text-gm-text-muted">
            {status === "landed"
              ? "Are they here?"
              : `${String(r.tickets)} ${r.tickets === 1 ? "entry" : "entries"}, ${String(r.people)} ${r.people === 1 ? "person" : "people"} in the draw`}
          </p>
          <div className="grid gap-2 sm:flex sm:justify-center">
            {status === "idle" && (
              <AdminButton
                disabled={busy}
                onClick={() => {
                  step("start");
                }}
              >
                Start the raffle
              </AdminButton>
            )}
            {status === "flipping" && (
              <AdminButton
                disabled={busy}
                onClick={() => {
                  step("stop");
                }}
              >
                Stop
              </AdminButton>
            )}
            {status === "landed" && (
              <>
                <AdminButton
                  disabled={busy}
                  onClick={() => {
                    step("claim");
                  }}
                >
                  Claimed
                </AdminButton>
                <AdminButton
                  tone="secondary"
                  disabled={busy}
                  onClick={() => {
                    step("notHere");
                  }}
                >
                  Not here
                </AdminButton>
              </>
            )}
          </div>
          {status === "landed" && (
            <p className="m-0 text-xs text-pretty text-gm-text-muted">
              Not here draws again for the same prize.
            </p>
          )}
        </div>

        {view.earned.length > 0 && (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">
              Earned from games ({view.earned.length})
            </summary>
            <ul
              aria-label="Earned from games"
              className="m-0 grid list-none rounded-gm border border-gm-border p-0 text-sm"
            >
              {view.earned.map((p) => (
                <li
                  key={p.name}
                  className="flex justify-between gap-3 border-t border-gm-border px-3 py-2 first:border-t-0"
                >
                  <span className="min-w-0 truncate font-bold">{p.name}</span>
                  <span className="shrink-0 text-gm-text-muted tabular-nums">
                    {p.points} pts · {p.entries} {p.entries === 1 ? "entry" : "entries"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {/* Closed, its list is hidden on purpose: not cut off (layout sweep). */}
        <details data-allow-clip>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold">
            How the draw is fair
          </summary>
          {/* Khai, 2026-12-18: "idk how the raffle fairness is working" (S32-AC19). */}
          <ul className="m-0 grid gap-1 pl-5 text-sm text-pretty text-gm-text-muted">
            <li>
              Nothing is picked ahead of time: the winner is drawn on the server the moment you
              press Stop, from everyone&apos;s entries at that moment.
            </li>
            <li>
              Every entry is one equal chance: a checked-in guest&apos;s tickets, plus 1 entry per
              500 game points under the player&apos;s nickname. Points earned between raffles count
              in the next draw.
            </li>
            <li>
              Claimed uses up that entry. Nobody wins twice in a row, or more than twice in a night.
            </li>
            <li>Not here skips them for this prize only. The flipping names are just for show.</li>
          </ul>
        </details>
      </div>
    </Card>
  );
}

/** What the TV shows now, in a line, for the dashboard (spec 33), with a link to switch it (S35-AC3). */
export function TvNow({ view, href }: { view: AdminLiveView; href?: string }) {
  const r = view.raffle;
  const what =
    view.screen === "raffle"
      ? `Raffle: ${r.status === "idle" ? "ready" : r.status === "flipping" ? "names flipping" : r.winner ? `winner ${r.winner}` : "drawing"}`
      : view.screen === "slideshow"
        ? "Slideshow"
        : view.screen === "showdown"
          ? view.active
            ? `Showdown: ${view.session.title}, ${view.session.step === "play" ? `round ${String(view.session.round)} of ${String(view.session.rounds)}` : view.session.step}`
            : "Showdowns menu"
          : "Leaderboard";
  return (
    <p className="m-0 flex flex-wrap items-center gap-x-3 text-base" role="status">
      <span>
        <span className="font-bold">On the TV:</span> {what}
      </span>
      {href && (
        <Link
          href={href}
          className="inline-flex min-h-11 items-center text-sm font-bold text-gm-accent-ink underline underline-offset-4"
        >
          Change
        </Link>
      )}
    </p>
  );
}

const SCREEN_TILES: { screen: Screen; name: string; what: string }[] = [
  {
    screen: "slideshow",
    name: "Slideshow",
    what: "Most of the night: photos, how to join, the top 5 and new points.",
  },
  {
    screen: "leaderboard",
    name: "Leaderboard",
    what: "The end-of-night reveal: top players, then teams third to first.",
  },
  { screen: "showdown", name: "Showdown", what: "The team game running, or the showdowns menu." },
  { screen: "raffle", name: "Raffle", what: "The raffle draw." },
];

/** How many photos the slideshow has, read once when the TV section opens. */
function usePhotoCount(slug: string, on: boolean): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    void slideshowApi.photos(slug).then((res) => {
      if (alive && res.ok) setCount(res.data.photos.length);
    });
    return () => {
      alive = false;
    };
  }, [slug, on]);
  return count;
}

/**
 * The TV section (spec 35): every screen the TV can show, which is on, and a
 * tap to switch. Mid-round, the TV stays on the showdown (S35-AC2).
 */
export function TvScreens({
  slug,
  view,
  act,
  busy,
  photosUrl,
}: {
  slug: string;
  view: AdminLiveView;
  act: Act;
  busy: boolean;
  photosUrl: string | null;
}) {
  const playing = view.active && view.session.step === "play" && view.screen === "showdown";
  const photos = usePhotoCount(slug, photosUrl !== null);
  const extra = (screen: Screen) => {
    if (screen === "slideshow")
      return photosUrl ? (
        <div className="flex flex-wrap items-center gap-x-3 text-sm">
          <span className="text-gm-text-muted">
            {photos === null
              ? "Counting photos…"
              : `${String(photos)} ${photos === 1 ? "photo" : "photos"}`}
          </span>
          <a
            href={photosUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center font-bold text-gm-accent-ink underline underline-offset-4"
          >
            Open the folder ↗
          </a>
        </div>
      ) : (
        <p className="m-0 text-sm text-gm-text-muted">No photo folder in the event file.</p>
      );
    return null;
  };
  const sectionLink = (screen: Screen) => {
    const to = screen === "showdown" ? "showdowns" : screen === "raffle" ? "raffle" : null;
    if (!to) return null;
    return (
      <Link
        href={sectionHref(slug, to)}
        className="inline-flex min-h-11 items-center text-sm font-bold text-gm-accent-ink underline underline-offset-4"
      >
        {screen === "showdown" ? "Run a showdown" : "Draw the raffle"}
      </Link>
    );
  };
  const head = (t: (typeof SCREEN_TILES)[number], on: boolean) => (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="text-lg font-bold">{t.name}</span>
        {on ? (
          <span className="inline-flex items-center gap-1 text-sm font-bold text-gm-accent-ink">
            <CheckIcon size={16} />
            On the TV
          </span>
        ) : (
          <span className="text-sm font-bold text-gm-accent-ink">Tap to show</span>
        )}
      </span>
      <span className="text-sm text-pretty text-gm-text-muted">{t.what}</span>
    </>
  );
  return (
    <Card title="What the TV shows">
      <ul aria-label="TV screens" className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        {SCREEN_TILES.map((t) => {
          const on = view.screen === t.screen;
          const blocked = playing && t.screen !== "showdown";
          const noFolder = t.screen === "slideshow" && !photosUrl;
          return (
            <li
              key={t.screen}
              aria-label={t.name}
              aria-current={on ? "true" : undefined}
              className={cx(
                "grid content-start overflow-hidden rounded-gm border",
                on ? "border-gm-accent ring-2 ring-gm-accent" : "border-gm-border",
              )}
            >
              {/* The card itself is the switch (Khai, 2026-12-18): tap it to show it on the TV. */}
              {on ? (
                <div className="grid content-start gap-1 p-4 pb-2">{head(t, true)}</div>
              ) : (
                <button
                  type="button"
                  aria-label={`Show the ${t.name.toLowerCase()} on the TV`}
                  disabled={busy || blocked || noFolder}
                  onClick={() => {
                    act({ action: "screen", screen: t.screen });
                  }}
                  className="focus-visible:ring-gm-focus grid min-h-11 content-start gap-1 p-4 pb-2 text-left hover:bg-gm-surface-raised focus-visible:ring-4 focus-visible:outline-none focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {head(t, false)}
                </button>
              )}
              <div className="grid gap-1 px-4 pb-4">
                {extra(t.screen)}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {sectionLink(t.screen)}
                  {blocked && <span className="text-sm text-gm-text-muted">After this round</span>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/**
 * The live cards for one Controls section (spec 33): the showdown and Who's
 * played, the raffle, or just what the TV shows now.
 */
export function LiveControls({
  slug,
  show: part = "all",
  photosUrl = null,
}: {
  slug: string;
  show?: "all" | "showdowns" | "raffle" | "tv" | "screens";
  /** The slideshow's Drive folder, for the TV section (spec 35). */
  photosUrl?: string | null;
}) {
  const load = useCallback(() => adminLiveApi.view(slug), [slug]);
  const { view, error, show } = useLive<AdminLiveView>(load);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  if (!view) return null;
  const act: Act = (a) => {
    setBusy(true);
    setRefused(null);
    void adminLiveApi.act(slug, a).then((res) => {
      setBusy(false);
      if (res.ok) show(res.data);
      else setRefused(res.message);
    });
  };
  return (
    <>
      {(refused ?? error) && (
        <p role="alert" className="m-0 text-sm font-bold text-gm-danger">
          {refused ?? error}
        </p>
      )}
      {part === "tv" && <TvNow view={view} href={sectionHref(slug, "tv")} />}
      {part === "screens" && (
        <TvScreens slug={slug} view={view} act={act} busy={busy} photosUrl={photosUrl} />
      )}
      {(part === "all" || part === "showdowns") && <LiveCard view={view} act={act} busy={busy} />}
      {(part === "all" || part === "raffle") && <RaffleCard view={view} act={act} busy={busy} />}
      {(part === "all" || part === "showdowns") && <WhosPlayed view={view} act={act} busy={busy} />}
    </>
  );
}
