import "server-only";
import { requireEvent } from "@/lib/events/server";
import { log } from "@/lib/log";
import { createFolderReader } from "./drive";
import { LIST_CACHE_S, type SlideshowView } from "./model";
import { folderId, folderUrl } from "./rules";

/** Reads a Drive listing page, cached by Next for a minute so many TVs cost one read (S35-AC5). */
const readFolder = createFolderReader(
  async (url) => {
    const res = await fetch(url, {
      next: { revalidate: LIST_CACHE_S },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Drive answered ${String(res.status)}`);
    return res.text();
  },
  (message, data) => {
    log.warn(message, data);
  },
);

/** The event's Drive folder id, from its event file, or null (S35-AC3). */
export const photosFolderOf = (slug: string | string[] | undefined): string | null => {
  const raw = requireEvent(slug).photosFolder;
  return raw ? folderId(raw) : null;
};

/** The folder's link for Controls' TV section, or null. */
export const photosUrlOf = (slug: string | string[] | undefined): string | null => {
  const id = photosFolderOf(slug);
  return id ? folderUrl(id) : null;
};

/** The slideshow's photos, for the TV (S35-AC4, AC5). */
export async function slideshowFor(slug: string | string[] | undefined): Promise<SlideshowView> {
  const folder = photosFolderOf(slug);
  if (!folder) return { photos: [], folder: false };
  return { photos: await readFolder(folder), folder: true };
}

/** The route's cache header: one Drive read a minute however many TVs ask (S35-AC5). */
export const SLIDESHOW_CACHE = `public, s-maxage=${String(LIST_CACHE_S)}, stale-while-revalidate=300`;
