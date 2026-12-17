import type { GuestList } from "./model";
import { hasNameHeader, mergeUpload, parseGuestCsv } from "./rules";

/** The guest list from a Google Sheet (spec 36, ADR-052). */

/**
 * The server environment variable that holds an event's guest Sheet, e.g.
 * GUEST_SHEET_HOLIDAY_2026. The link opens the guest list, so it lives in the
 * deployment's settings, never in the public repository (S36-AC1, ADR-052).
 */
export const sheetEnvName = (slug: string) =>
  `GUEST_SHEET_${slug.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;

/** The Sheet id in a Sheet link, or the id itself; null if it's neither (S36-AC1). */
export function sheetId(input: string): string | null {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{20,}$/.test(s)) return s;
  return /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(s)?.[1] ?? null;
}

/** The Sheet's first tab as CSV: readable without a key when shared "anyone with the link". */
export const sheetCsvUrl = (id: string) =>
  `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/export?format=csv`;

/** The Sheet itself, for Khai to open from Controls. */
export const sheetUrl = (id: string) =>
  `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;

/** A short, stable hash of the Sheet's text (FNV-1a), to skip merging an unchanged Sheet. */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}-${text.length.toString(36)}`;
}

export type SheetSync =
  { ok: true; list: GuestList; hash: string } | { ok: false; message: string };

/**
 * Merges the Sheet into the list (S36-AC2): new rows added, matches kept with
 * their check-in and tickets and the Sheet's allergies, list guests gone from
 * the Sheet removed unless checked in, door guests untouched. A Sheet without
 * a Name column, or without names, changes nothing (S36-AC4).
 */
export function syncSheet(
  list: GuestList,
  csv: string,
  now: number,
  newId: () => string,
): SheetSync {
  if (!hasNameHeader(csv)) return { ok: false, message: "The Sheet has no Name column." };
  const parsed = parseGuestCsv(csv);
  if (!parsed.ok) return { ok: false, message: parsed.message };
  let merged;
  try {
    merged = mergeUpload(list, parsed.rows, now, newId);
  } catch {
    return { ok: false, message: "The Sheet has too many guests." };
  }
  const gone = new Set(merged.missing.filter((g) => !g.checkedIn).map((g) => g.id));
  const hash = hashText(csv);
  return {
    ok: true,
    hash,
    list: {
      guests: merged.list.guests.filter((g) => !gone.has(g.id)),
      updatedAt: now,
      sheetHash: hash,
    },
  };
}
