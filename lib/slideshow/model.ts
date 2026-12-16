/** The TV's photo slideshow (spec 35). */

/** One photo in the event's Drive folder, shown from Drive's own image address. */
export type Photo = { id: string; src: string };

/** What the slideshow route answers: the photos, and whether the event names a folder at all. */
export type SlideshowView = { photos: Photo[]; folder: boolean };

/** How long each photo stays up (Khai, 2026-12-16). */
export const SLIDE_MS = 8000;
/** How long a cross-fade takes. */
export const FADE_MS = 1200;
/** How often a TV showing the slideshow asks for the folder's list again (S35-AC8). */
export const RELIST_MS = 120_000;
/** How long the server and CDN keep a folder's list (S35-AC5). */
export const LIST_CACHE_S = 60;
/** Players in the board beside the photo (S35-AC7). */
export const SIDE_TOP = 5;
