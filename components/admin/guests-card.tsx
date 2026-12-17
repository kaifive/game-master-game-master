"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { guestsApi, MAX_EXTRA, type GuestAdminAct, type GuestsView } from "@/lib/guests";
import { AllergyBadge, Highlight, stillToCome } from "@/components/guests/highlight";
import { CrossIcon } from "@/components/icons/game";
import { AdminButton, Card, field } from "./ui";

const stepper =
  "grid h-11 w-11 place-items-center text-lg font-bold text-gm-text hover:bg-gm-bg disabled:cursor-not-allowed disabled:opacity-40";

/**
 * Controls' Guests card (spec 32): upload the RSVP list (or link to the
 * event's guest Sheet, spec 36), see who's here, check people in, give extra
 * raffle tickets, and remove guests.
 */
export function GuestsCard({ slug, sheetUrl = null }: { slug: string; sheetUrl?: string | null }) {
  const id = useId();
  const [view, setView] = useState<GuestsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [hide, setHide] = useState(false);
  const [name, setName] = useState("");
  const [family, setFamily] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await guestsApi.list(slug, null);
    if (res.ok) setView((prev) => (prev?.upload ? { ...res.data, upload: prev.upload } : res.data));
  }, [slug]);
  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => {
      if (!document.hidden) void load();
    }, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  async function run(p: Promise<{ ok: true; data: GuestsView } | { ok: false; message: string }>) {
    setBusy(true);
    setError(null);
    const res = await p;
    setBusy(false);
    if (res.ok) {
      // The upload's result stays up until the next upload.
      const upload = res.data.upload;
      setView((prev) => {
        const kept = upload ?? prev?.upload;
        return kept ? { ...res.data, upload: kept } : res.data;
      });
    } else setError(res.message);
  }
  const admin = (body: GuestAdminAct) => run(guestsApi.admin(slug, body));

  const q = query.trim().toLowerCase();
  const shown = (view?.guests ?? []).filter(
    (g) =>
      stillToCome(g, hide) &&
      (!q || g.name.toLowerCase().includes(q) || (g.family?.toLowerCase().includes(q) ?? false)),
  );
  const missing = (view?.upload?.missing ?? []).filter((m) =>
    view?.guests.some((g) => g.id === m.id),
  );

  // With a guest Sheet the list is kept there, so there's nothing to upload (S36-AC6).
  const upload = sheetUrl ? (
    <div className="grid gap-1">
      <p className="m-0 text-sm font-bold">Guest list: Google Sheet</p>
      <a
        href={sheetUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center justify-self-start text-sm font-bold text-gm-accent-ink"
      >
        Open the Sheet ↗
      </a>
      <p className="m-0 text-sm text-pretty text-gm-text-muted">
        Changes show here within a minute.
      </p>
    </div>
  ) : (
    <div className="grid gap-1">
      <label htmlFor={`${id}-csv`} className="text-sm font-bold">
        Upload the RSVP list (.csv: names, or family then name)
      </label>
      <input
        id={`${id}-csv`}
        type="file"
        accept=".csv,text/csv"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void file.text().then((csv) => admin({ action: "upload", csv }));
        }}
        className="w-full min-w-0 text-sm text-gm-text-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-gm file:border file:border-solid file:border-gm-border file:bg-gm-surface file:px-4 file:text-sm file:font-bold file:text-gm-text"
      />
      <p className="m-0 text-sm text-pretty text-gm-text-muted">
        Uploading again adds new names and keeps who&apos;s checked in.
      </p>
    </div>
  );

  return (
    <Card
      title={view ? `Guests (${String(view.here)} of ${String(view.total)} here)` : "Guests"}
      actions={
        <Link
          href={`/${slug}/checkin`}
          className="inline-flex min-h-11 items-center text-sm font-bold text-gm-accent-ink"
        >
          Check-in page
        </Link>
      }
    >
      <div className="grid gap-5">
        {error && (
          <p role="alert" className="m-0 text-sm font-bold text-gm-danger">
            {error}
          </p>
        )}
        {view?.upload && (
          <div role="status" className="grid gap-2 rounded-gm bg-gm-bg p-3 text-sm">
            <p className="m-0 font-bold">
              Added {view.upload.added}, already there {view.upload.kept}, not in this file{" "}
              {missing.length}.
            </p>
            {missing.length > 0 && (
              <ul aria-label="Not in this file" className="m-0 grid list-none gap-1 p-0">
                {missing.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {m.family ? `${m.family} · ` : ""}
                      {m.name}
                    </span>
                    <AdminButton
                      tone="danger"
                      disabled={busy}
                      onClick={() => void admin({ action: "remove", id: m.id })}
                    >
                      Remove
                    </AdminButton>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {view?.notice && (
          <p role="status" className="m-0 text-sm font-bold text-gm-success">
            {view.notice}
          </p>
        )}
        {view?.total === 0 && (
          <>
            <p className="m-0 text-sm text-gm-text-muted">
              {sheetUrl
                ? "No guests yet. Add names to the Sheet, or add someone below."
                : "No guests yet. Upload the RSVP list, or add someone below."}
            </p>
            {upload}
          </>
        )}
        {view && view.total > 0 && (
          <div className="grid gap-3">
            <p className="m-0 text-sm">
              In the raffle: {view.people} {view.people === 1 ? "person" : "people"}, {view.tickets}{" "}
              {view.tickets === 1 ? "ticket" : "tickets"}
            </p>
            <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end sm:gap-4">
              <label className="grid gap-1">
                <span className="text-sm font-bold">Find a guest</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                  }}
                  className={field}
                />
              </label>
              <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
                <input
                  type="checkbox"
                  checked={hide}
                  onChange={(e) => {
                    setHide(e.target.checked);
                  }}
                  className="size-5 accent-gm-accent"
                />
                Hide checked in
              </label>
            </div>
            <ul
              aria-label="Guest list"
              className="m-0 grid list-none rounded-gm border border-gm-border p-0"
            >
              {shown.map((g) => (
                <li
                  key={g.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-t border-gm-border py-1 pr-1 pl-3 first:border-t-0"
                >
                  <label className="flex min-h-11 min-w-0 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={g.checkedIn}
                      disabled={busy}
                      onChange={() =>
                        void run(
                          guestsApi.act(slug, null, {
                            action: "checkIn",
                            ids: [g.id],
                            checkedIn: !g.checkedIn,
                          }),
                        )
                      }
                      className="size-5 shrink-0 accent-gm-accent"
                    />
                    <span className="grid min-w-0 justify-items-start gap-0.5 py-1">
                      <span className="max-w-full font-bold break-words">
                        <Highlight text={g.name} query={query} />
                      </span>
                      {g.family && (
                        <span className="max-w-full text-sm break-words text-gm-text-muted">
                          <Highlight text={g.family} query={query} />
                        </span>
                      )}
                      {g.allergies && <AllergyBadge text={g.allergies} />}
                    </span>
                  </label>
                  {removing === g.id ? (
                    <span className="flex gap-1">
                      <AdminButton
                        tone="danger"
                        disabled={busy}
                        onClick={() => {
                          setRemoving(null);
                          void admin({ action: "remove", id: g.id });
                        }}
                      >
                        Yes, remove
                      </AdminButton>
                      <AdminButton
                        tone="secondary"
                        onClick={() => {
                          setRemoving(null);
                        }}
                      >
                        Cancel
                      </AdminButton>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      {/* One joined stepper: fewer, the count, more. */}
                      <span
                        className="flex items-center rounded-gm border border-gm-border"
                        aria-label={`${g.name}'s tickets`}
                        role="group"
                      >
                        <button
                          type="button"
                          aria-label="One ticket fewer"
                          disabled={busy || g.extra <= 0}
                          onClick={() =>
                            void admin({ action: "tickets", id: g.id, extra: g.extra - 1 })
                          }
                          className={stepper}
                        >
                          −
                        </button>
                        <span className="w-16 text-center text-xs leading-tight tabular-nums">
                          {g.tickets} {g.tickets === 1 ? "ticket" : "tickets"}
                        </span>
                        <button
                          type="button"
                          aria-label="One more ticket"
                          disabled={busy || g.extra >= MAX_EXTRA}
                          onClick={() =>
                            void admin({ action: "tickets", id: g.id, extra: g.extra + 1 })
                          }
                          className={stepper}
                        >
                          +
                        </button>
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${g.name}`}
                        disabled={busy}
                        onClick={() => {
                          setRemoving(g.id);
                        }}
                        className="grid size-11 place-items-center rounded-gm text-gm-text-muted hover:bg-gm-bg hover:text-gm-danger disabled:opacity-50"
                      >
                        <CrossIcon size={16} />
                      </button>
                    </span>
                  )}
                </li>
              ))}
              {shown.length === 0 && (
                <li className="px-3 py-3 text-sm text-gm-text-muted">
                  {hide && !q ? "Everyone's here." : "No one by that name."}
                </li>
              )}
            </ul>
          </div>
        )}
        <form
          aria-label="Add someone"
          className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const body = { action: "add" as const, name, ...(family.trim() ? { family } : {}) };
            setName("");
            setFamily("");
            void run(guestsApi.act(slug, null, body));
          }}
        >
          <h3 className="m-0 text-base font-bold sm:col-span-3">Add someone</h3>
          <label className="grid gap-1">
            <span className="text-sm font-bold">Name</span>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
              }}
              maxLength={60}
              autoComplete="off"
              className={field}
            />
          </label>
          <label className="grid gap-1">
            <span className="text-sm font-bold">Family (optional)</span>
            <input
              value={family}
              onChange={(e) => {
                setFamily(e.target.value);
              }}
              maxLength={60}
              autoComplete="off"
              className={field}
            />
          </label>
          <AdminButton type="submit" disabled={busy || !name.trim()}>
            Add
          </AdminButton>
        </form>
        {view && view.total > 0 && upload}
      </div>
    </Card>
  );
}
