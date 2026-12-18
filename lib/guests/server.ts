import "server-only";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { requireAdmin } from "@/lib/admin/server";
import { AppError } from "@/lib/errors";
import { requireEvent } from "@/lib/events/server";
import { codeMatches } from "@/lib/players";
import { log } from "@/lib/log";
import { guestRepo } from "./runtime";
import { sheetCsvUrl, sheetEnvName, sheetId, sheetUrl } from "./sheet";
import {
  AdminGuestAction,
  adminGuestAction,
  CheckinAction,
  checkinAction,
  guestsView,
  syncGuestSheet,
  viewOf,
  type GuestDeps,
} from "./service";

/** Server-only entry for check-in (spec 32). */
export const guestDeps = (): GuestDeps => ({
  guests: guestRepo(),
  now: () => Date.now(),
  id: () => randomUUID().replaceAll("-", "").slice(0, 16),
});

type Slug = string | string[] | undefined;

/** The header the check-in page sends its code in. */
export const CHECKIN_HEADER = "x-checkin-code";

/**
 * Check-in needs the event's join code (Khai, 2026-11-25: easy for helpers,
 * not secret) or the admin session (S32-AC5).
 */
export async function requireCheckin(request: Request, slug: Slug) {
  const event = requireEvent(slug);
  if (codeMatches(request.headers.get(CHECKIN_HEADER) ?? undefined, event.joinCode)) return event;
  try {
    await requireAdmin(request);
    return event;
  } catch {
    throw new AppError("NOT_SIGNED_IN", "That check-in code isn't right.");
  }
}

export { AdminGuestAction, CheckinAction };

/** How long the server keeps the Sheet before asking Google again (S36-AC3). */
const SHEET_CACHE_S = 60;

/** Reads the Sheet's CSV export, cached by Next so Google is asked at most once a minute. */
async function readSheet(id: string): Promise<string> {
  const res = await fetch(sheetCsvUrl(id), {
    next: { revalidate: SHEET_CACHE_S },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google answered ${String(res.status)}`);
  // A Sheet that isn't shared answers with a sign-in page, not CSV (S36-AC4).
  if (!(res.headers.get("content-type") ?? "").includes("text/csv"))
    throw new Error("not CSV: is the Sheet shared as anyone with the link?");
  return res.text();
}

/** The event's guest Sheet id, from the server's environment, or null (spec 36). */
const guestSheetOf = (slug: Slug): string | null => {
  // End-to-end runs turn it off, so they never read real guests.
  if (process.env.GM_GUEST_SHEET === "off") return null;
  const event = requireEvent(slug);
  // The server's environment wins; otherwise the event file's link (Khai, 2026-12-17).
  const raw = process.env[sheetEnvName(event.slug)] ?? event.guestSheet;
  return raw ? sheetId(raw) : null;
};

/** The Sheet's link for Controls' Check-in section, or null (S36-AC6). */
export const guestSheetUrlOf = (slug: Slug): string | null => {
  const id = guestSheetOf(slug);
  return id ? sheetUrl(id) : null;
};

/** The guest list, with the event's Sheet merged in first when it has one (S36-AC5). */
export async function guestsFor(request: Request, slug: Slug) {
  const event = await requireCheckin(request, slug);
  const id = guestSheetOf(event.slug);
  if (!id) return guestsView(guestDeps(), event);
  const list = await syncGuestSheet(
    guestDeps(),
    event,
    () => readSheet(id),
    (message, data) => {
      log.warn(message, data);
    },
  );
  return viewOf(list);
}
export const runCheckin = async (
  request: Request,
  slug: Slug,
  body: z.infer<typeof CheckinAction>,
) => checkinAction(guestDeps(), await requireCheckin(request, slug), body);
export const runGuestAdmin = (slug: Slug, body: z.infer<typeof AdminGuestAction>) =>
  adminGuestAction(guestDeps(), requireEvent(slug), body);
export { guestRepo };
