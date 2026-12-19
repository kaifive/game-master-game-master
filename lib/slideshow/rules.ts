import type { Photo } from "./model";

/** Drive ids are long runs of letters, digits, - and _. */
const ID = /^[A-Za-z0-9_-]{10,}$/;

/** The folder id in a Drive folder link, or the id itself; null if it's neither (S35-AC4). */
export function folderId(input: string): string | null {
  const s = input.trim();
  if (ID.test(s)) return s;
  const m = /\/folders\/([A-Za-z0-9_-]{10,})/.exec(s) ?? /[?&]id=([A-Za-z0-9_-]{10,})/.exec(s);
  return m?.[1] ?? null;
}

/** The public listing page of a folder shared as "anyone with the link" (ADR-051). */
export const listingUrl = (folder: string) =>
  `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folder)}`;

/** The folder's page in Drive, for Khai to add photos. */
export const folderUrl = (folder: string) =>
  `https://drive.google.com/drive/folders/${encodeURIComponent(folder)}`;

/** Drive's image address for a public photo, up to 1920 px wide; HEIC comes back as JPEG. */
export const photoSrc = (id: string) =>
  `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1920`;

const IMAGE_NAME = /\.(jpe?g|png|heic|heif|webp|gif)$/i;

/** Whether the page is a folder listing at all (a sign-in or error page isn't). */
export const isListing = (html: string) => html.includes("flip-entries");

/** The sub-folders in a folder's listing page, in its order (S35-AC4). */
export function subFolders(html: string): string[] {
  const ids: string[] = [];
  for (const part of html.split(/<div class="flip-entry"/).slice(1)) {
    const id = /\/drive\/folders\/([A-Za-z0-9_-]{10,})/.exec(part)?.[1];
    if (id) ids.push(id);
  }
  return ids;
}

/**
 * The images in a folder's listing page, in its order: by the file-type icon,
 * or by the file name when the icon is missing. Sub-folders, videos and other
 * files are skipped (S35-AC4).
 */
export function parseFolder(html: string): Photo[] {
  const photos: Photo[] = [];
  const parts = html.split(/<div class="flip-entry"/).slice(1);
  for (const part of parts) {
    const id = /^[^>]*id="entry-([A-Za-z0-9_-]+)"/.exec(part)?.[1];
    if (!id || part.includes("/drive/folders/")) continue;
    const type = /\/type\/([a-z]+)\/[^"]*"/.exec(part)?.[1];
    const title = /class="flip-entry-title">([^<]*)</.exec(part)?.[1] ?? "";
    const image = type ? type === "image" : IMAGE_NAME.test(title);
    if (image) photos.push({ id, src: photoSrc(id) });
  }
  return photos;
}
