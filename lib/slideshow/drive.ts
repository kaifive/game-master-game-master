import type { Photo } from "./model";
import { isListing, listingUrl, parseFolder, subFolders } from "./rules";

/**
 * How deep into sub-folders the slideshow looks: two levels, so a Google
 * Form's "(File responses)" folder, with its folder per question, can be
 * moved into the photos folder (S35-AC4).
 */
export const FOLDER_DEPTH = 2;

/** At most this many folders are read for one list, so a big tree stays cheap. */
export const MAX_FOLDERS = 12;

/**
 * Reads a folder's photos from its public listing page (ADR-051), then those
 * in its sub-folders, two levels down, after its own. A failed read, or a
 * page that isn't a listing, falls back to the last good list for that
 * folder, or no photos at all (S35-AC4).
 */
export function createFolderReader(
  fetchPage: (url: string) => Promise<string>,
  warn: (message: string, data: Record<string, unknown>) => void,
) {
  const lastGood = new Map<string, { photos: Photo[]; folders: string[] }>();
  const readOne = async (folder: string) => {
    try {
      const html = await fetchPage(listingUrl(folder));
      if (!isListing(html)) throw new Error("not a folder listing");
      const got = { photos: parseFolder(html), folders: subFolders(html) };
      lastGood.set(folder, got);
      return got;
    } catch (err) {
      warn("slideshow folder read failed", { folder, err: String(err) });
      return lastGood.get(folder) ?? { photos: [], folders: [] };
    }
  };
  return async (folder: string): Promise<Photo[]> => {
    const photos: Photo[] = [];
    const seen = new Set<string>([folder]);
    let level = [folder];
    for (let depth = 0; depth <= FOLDER_DEPTH && level.length > 0; depth++) {
      const read = await Promise.all(level.map(readOne));
      const next: string[] = [];
      for (const r of read) {
        photos.push(...r.photos);
        for (const f of r.folders)
          if (!seen.has(f) && seen.size < MAX_FOLDERS) {
            seen.add(f);
            next.push(f);
          }
      }
      level = depth < FOLDER_DEPTH ? next : [];
    }
    const ids = new Set<string>();
    return photos.filter((p) => !ids.has(p.id) && ids.add(p.id));
  };
}
