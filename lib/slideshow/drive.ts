import type { Photo } from "./model";
import { isListing, listingUrl, parseFolder } from "./rules";

/**
 * Reads a folder's photos from its public listing page (ADR-051). A failed
 * read, or a page that isn't a listing, falls back to the last good list for
 * that folder, or no photos at all (S35-AC4).
 */
export function createFolderReader(
  fetchPage: (url: string) => Promise<string>,
  warn: (message: string, data: Record<string, unknown>) => void,
) {
  const lastGood = new Map<string, Photo[]>();
  return async (folder: string): Promise<Photo[]> => {
    try {
      const html = await fetchPage(listingUrl(folder));
      if (!isListing(html)) throw new Error("not a folder listing");
      const photos = parseFolder(html);
      lastGood.set(folder, photos);
      return photos;
    } catch (err) {
      warn("slideshow folder read failed", { folder, err: String(err) });
      return lastGood.get(folder) ?? [];
    }
  };
}
