"use client";

import { useState } from "react";

/** `text` with the part that matched `query` marked, ignoring case (spec 33). */
export function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[2px] bg-gm-tile-present px-0.5 text-gm-tile-present-ink">
        {text.slice(at, at + q.length)}
      </mark>
      {text.slice(at + q.length)}
    </>
  );
}

/** Whether "Hide checked in" leaves a guest showing. */
export const stillToCome = (g: { checkedIn: boolean }, hide: boolean) => !hide || !g.checkedIn;

/** A guest's or a family's allergies, as a ⚠ badge (S33-AC14). */
export function AllergyBadge({ text }: { text: string }) {
  return (
    <span
      title={`Allergies: ${text}`}
      className="inline-flex max-w-full items-center gap-1 rounded-gm bg-gm-warning px-2 py-0.5 text-sm font-bold text-gm-bg"
    >
      {/* U+FE0F asks for the color emoji, not the plain text sign. */}
      <span aria-hidden="true">{"\u26A0\uFE0F"}</span>
      <span className="sr-only">Allergies: </span>
      <span className="min-w-0 truncate">{text}</span>
    </span>
  );
}

/**
 * Allergies in Controls (QA round G, Khai: "just show the emoji"): only the
 * ⚠️, with the words as its tooltip on hover and in a bubble on a tap, for
 * phones. A screen reader hears "Allergies: …" either way.
 */
export function AllergyTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        title={`Allergies: ${text}`}
        aria-label={`Allergies: ${text}`}
        aria-expanded={open}
        onClick={(e) => {
          // Inside a guest's check-in label: a tap shows the words, it doesn't check them in.
          e.preventDefault();
          setOpen(!open);
        }}
        onBlur={() => {
          setOpen(false);
        }}
        className="-my-2 grid size-11 place-items-center rounded-gm text-xl hover:bg-gm-bg"
      >
        {"\u26A0\uFE0F"}
      </button>
      {open && (
        <span
          role="status"
          className="absolute top-full left-0 z-10 w-max max-w-[16rem] rounded-gm bg-gm-warning px-2 py-1 text-sm font-bold text-gm-bg shadow-md"
        >
          {text}
        </span>
      )}
    </span>
  );
}

/** The allergies every member of a family shares, to show once on the family; null otherwise. */
export function sharedAllergies(guests: readonly { allergies?: string | null }[]): string | null {
  const first = guests[0]?.allergies ?? null;
  return guests.length > 1 && first && guests.every((g) => (g.allergies ?? null) === first)
    ? first
    : null;
}
