"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useReducedMotion } from "@/components/motion";
import { keepSame } from "@/lib/live";
import {
  DROP_MS,
  PAIR_DELAY_MS,
  planSlide,
  PRELOAD_AHEAD,
  promote,
  RELIST_MS,
  SLIDE_MS,
  slideshowApi,
  syncQueue,
  type Photo,
  type Random,
} from "@/lib/slideshow";
import { STICKER_PALETTE } from "@/lib/themes";
import { cx } from "@/lib/ui";

/**
 * The TV's photo slideshow (spec 35): the event's Drive folder, shuffled, as
 * prints dropped onto a stack, one slide every 8 seconds, the next photos
 * loaded first. Two portraits in a row land as a pair (S35-AC17).
 */

/** How long, from when it starts loading, to wait for a slow photo before showing it anyway. */
const PRELOAD_GIVE_UP_MS = 15_000;

/**
 * Loads a photo before it's shown, so it never appears half drawn (S35-AC6).
 * Resolves with whether it loaded (false once it has taken 15 seconds) and
 * its width over height, when known.
 */
function preload(src: string): Promise<{ loaded: boolean; ratio: number | undefined }> {
  const img = new Image();
  img.src = src;
  const ready = typeof img.decode === "function" ? img.decode().catch(() => undefined) : null;
  const ratio = () =>
    img.naturalWidth > 0 && img.naturalHeight > 0
      ? img.naturalWidth / img.naturalHeight
      : undefined;
  return Promise.race([
    (ready ?? Promise.resolve()).then(() => ({ loaded: true, ratio: ratio() })),
    new Promise<{ loaded: boolean; ratio: undefined }>((r) =>
      setTimeout(() => {
        r({ loaded: false, ratio: undefined });
      }, PRELOAD_GIVE_UP_MS),
    ),
  ]);
}

/** One slide: a photo, or two portraits side by side. `key` counts slides, for the fade. */
type Slide = { key: number; ids: string[] };

/** Where the show is: the folder's list as last seen, the photos to come, and the slide up now. */
type Show = { list: Photo[] | null; queue: string[]; slide: Slide | null };

/** The show, in step with a new list from the folder (S35-AC8, AC16). */
function syncShow(s: Show, list: Photo[] | null, random: Random): Show {
  if (!list) return { ...s, list };
  const ids = list.map((p) => p.id);
  const known = new Set((s.list ?? []).map((p) => p.id));
  const last = s.slide?.ids.at(-1);
  let queue = syncQueue(s.queue, ids, known, random, last === undefined ? {} : { last });
  let slide = s.slide?.ids.every((id) => ids.includes(id)) ? s.slide : null;
  const first = queue[0];
  if (!slide && first !== undefined) {
    slide = { key: (s.slide?.key ?? -1) + 1, ids: [first] };
    queue = syncQueue(queue.slice(1), ids, new Set(ids), random, { last: first });
  }
  return { list, queue, slide };
}

/** The next slide, from the photos to come and the shapes of those loaded (S35-AC16, AC17). */
function advance(s: Show, ratioOf: (id: string) => number | undefined, random: Random): Show {
  if (!s.list || !s.slide) return s;
  const { show, rest } = planSlide(s.queue, ratioOf);
  if (show.length === 0) return s;
  const ids = s.list.map((p) => p.id);
  return {
    list: s.list,
    queue: syncQueue(rest, ids, new Set(ids), random, { last: show.at(-1) as string }),
    slide: { key: s.slide.key + 1, ids: show },
  };
}

/** The folder's photos, asked for now and every 2 minutes while shown (S35-AC8); null until known. */
export function useSlideshowPhotos(slug: string): Photo[] | null {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.hidden) return;
      void slideshowApi.photos(slug).then((res) => {
        // The same list again keeps the same array, so the show runs on undisturbed (S11-AC9).
        if (alive && res.ok) setPhotos((prev) => keepSame(prev, res.data.photos));
      });
    };
    const first = setTimeout(load, 0);
    const t = setInterval(load, RELIST_MS);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(t);
    };
  }, [slug]);
  return photos;
}

/** What the stack needs from the show: the last few slides, and whether the newest is landing. */
type ShowState = {
  /** The last few slides, oldest first, ending with the one up now; empty until there's a photo. */
  recent: { key: number; photos: Photo[] }[];
  /** Whether the slide up now is still dropping onto the stack. */
  entering: boolean;
};

/** How many slides the stack shows (S35-AC19). */
export const STACK_DEPTH = 4;

/**
 * The show's timing and order (spec 35): shuffled, 8 seconds a slide, the
 * next 3 photos loaded ahead, a slow one passed over, two portraits in a row
 * sharing a slide (S35-AC6, AC16, AC17, AC18).
 */
function useShow(photos: Photo[] | null, random: Random): ShowState {
  const reduced = useReducedMotion();
  const [show, setShow] = useState<Show>(() =>
    syncShow({ list: null, queue: [], slide: null }, photos, random),
  );
  // A new list from the folder: bring the show in step (removed photos drop out, new ones join).
  if (show.list !== photos) setShow(syncShow(show, photos, random));
  const [prev, setPrev] = useState<Slide | null>(null);
  const [history, setHistory] = useState<Slide[]>([]);
  const ratios = useRef(new Map<string, number | undefined>());
  const loading = useRef(new Map<string, Promise<void>>());
  const ready = useRef(new Set<string>());
  const byId = useMemo(() => new Map((show.list ?? []).map((p) => [p.id, p])), [show.list]);

  // Every 8 seconds the next slide fades in over this one. The next 3 photos load ahead; one
  // still loading at 8 seconds is passed over for the next one that's ready (S35-AC18).
  useEffect(() => {
    const { list, queue, slide } = show;
    if (!list || list.length < 2 || !slide) return;
    const ahead = [...new Set(queue.slice(0, PRELOAD_AHEAD))].filter(
      (id) => !slide.ids.includes(id),
    );
    // Only the photos just ahead stay loaded, so a long night keeps a few images in memory.
    for (const id of loading.current.keys()) {
      if (!ahead.includes(id)) {
        loading.current.delete(id);
        ready.current.delete(id);
      }
    }
    const load = (id: string): Promise<unknown> => {
      const known = loading.current.get(id);
      if (known) return known;
      const url = byId.get(id)?.src;
      if (url === undefined) return Promise.resolve();
      const p = preload(url).then((r) => {
        if (!r.loaded) return;
        ratios.current.set(id, r.ratio);
        ready.current.add(id);
      });
      loading.current.set(id, p);
      return p;
    };
    const ratioOf = (id: string) => ratios.current.get(id);
    const all = ahead.map(load);
    let alive = true;
    const go = () => {
      if (!alive) return;
      const next = ahead.find((id) => ready.current.has(id));
      setPrev(slide);
      setHistory((h) => [...h, slide].slice(-(STACK_DEPTH - 1)));
      setShow((s) =>
        advance(next === undefined ? s : { ...s, queue: promote(s.queue, next) }, ratioOf, random),
      );
    };
    const t = setTimeout(() => {
      // None ready yet: wait for the first that is.
      if (ahead.some((id) => ready.current.has(id)) || all.length === 0) go();
      else void Promise.race(all).then(go);
    }, SLIDE_MS);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [show, byId, random]);

  // The new slide has landed once its drop is over.
  useEffect(() => {
    if (!prev) return;
    const t = setTimeout(
      () => {
        setPrev(null);
      },
      // A pair has landed once its second print has.
      reduced ? 0 : DROP_MS + PAIR_DELAY_MS,
    );
    return () => {
      clearTimeout(t);
    };
  }, [prev, reduced]);

  const photosOf = (s: Slide) =>
    s.ids.map((id) => byId.get(id)).filter((p): p is Photo => p !== undefined);
  const recent = [...history, ...(show.slide ? [show.slide] : [])]
    .map((s) => ({ key: s.key, photos: photosOf(s) }))
    .filter((s) => s.photos.length > 0);
  return { recent, entering: prev !== null && !reduced };
}

/** The photo's alt text; only the newest slide's prints have it, the rest are decoration. */
const ALT = "A photo from the night";

/** Each slide's tilt and offset, in turn: a stack that looks dropped by hand, never in a line. */
const LIE = [
  { tilt: -4, dx: -3, dy: -1 },
  { tilt: 3, dx: 2.5, dy: 0.8 },
  { tilt: -2, dx: -1, dy: 1.6 },
  { tilt: 5, dx: 3.2, dy: -1.2 },
  { tilt: -3.5, dx: -2.2, dy: 1 },
  { tilt: 2, dx: 1, dy: -1.8 },
];

/** The second print of a pair leans its own way, a little more than the first. */
const PAIR_TILT = [4, -5, 3, -3.5, 5.5, -2.5];

type Corner = "tl" | "tr" | "br" | "bl";

/** Where each corner's strip sits, and its angle square across the corner. */
const CORNER: Record<Corner, { place: string; shift: string; angle: number }> = {
  tl: { place: "top-0 left-0", shift: "-50%, -50%", angle: -45 },
  tr: { place: "top-0 right-0", shift: "50%, -50%", angle: 45 },
  br: { place: "right-0 bottom-0", shift: "50%, 50%", angle: -45 },
  bl: { place: "bottom-0 left-0", shift: "-50%, 50%", angle: 45 },
};

/** A small stable number from a photo id and a salt, so a print is taped the same way every time. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Which corners of a print are taped, and how each strip is turned: two, three
 * or all four corners, each strip within 12 degrees of square across its corner
 * (Khai, 2026-12-19), all seeded by the photo so the stack never looks stamped.
 */
export function tapeFor(id: string): { corner: Corner; turn: number }[] {
  const h = hash(id);
  const count = 2 + (h % 3);
  const skip = (["tl", "tr", "br", "bl"] as const)[(h >>> 4) % 4] ?? "tl";
  const corners: Corner[] =
    count === 4
      ? ["tl", "tr", "br", "bl"]
      : count === 3
        ? (["tl", "tr", "br", "bl"] as const).filter((c) => c !== skip)
        : (h >>> 8) % 2 === 0
          ? ["tl", "br"]
          : ["tr", "bl"];
  return corners.map((corner) => ({ corner, turn: (hash(id + corner) % 25) - 12 }));
}

/**
 * A short strip of candy-cane washi tape across one corner of a print, half on
 * the border and half off, like photo-corner tape: red and white stripes on
 * thin, slightly see-through paper (the stickers' fixed prop palette, so it
 * stays red and white in every theme).
 */
function CornerTape({ corner, turn }: { corner: Corner; turn: number }) {
  const { place, shift, angle } = CORNER[corner];
  return (
    <span
      aria-hidden="true"
      data-tape={corner}
      className={cx(
        "absolute z-10 h-[2.2vh] w-[7vh] opacity-90 shadow-[0_0.2vh_0.4vh_rgb(0_0_0/0.25)]",
        place,
      )}
      style={{
        transform: `translate(${shift}) rotate(${String(angle + turn)}deg)`,
        background:
          "repeating-linear-gradient(-45deg, var(--sticker-red) 0 0.8vh, var(--sticker-white) 0.8vh 1.6vh)",
        // Torn ends, like tape pulled off the roll.
        clipPath:
          "polygon(0 8%, 3% 0, 97% 4%, 100% 0, 98% 50%, 100% 100%, 96% 94%, 2% 100%, 0 92%, 2% 50%)",
      }}
    />
  );
}

/**
 * One print: the photo in its own shape, never cropped, as big as the table
 * allows, in a white border with a deeper bottom edge.
 */
function Print({
  photo,
  tilt,
  pair,
  newest,
  dropping,
  delayed,
  dim,
}: {
  photo: Photo;
  tilt: number;
  pair: boolean;
  newest: boolean;
  dropping: boolean;
  /** The second of a pair lands half a second after the first (Khai, 2026-12-19: "one two drop"). */
  delayed: boolean;
  dim: number;
}) {
  return (
    <figure
      className={cx(
        "relative m-0 shrink-0 bg-[var(--sticker-white)] p-[1.4vh] pb-[6vh] shadow-[0_2.5vh_5vh_rgb(0_0_0/0.55)]",
        // 900 ms: DROP_MS.
        dropping && "motion-safe:animate-[gm-print-drop_900ms_cubic-bezier(0.2,0.9,0.3,1.15)_both]",
      )}
      style={
        {
          "--tilt": `${String(tilt)}deg`,
          "--dx": "0vw",
          "--dy": "0vh",
          transform: "rotate(var(--tilt))",
          filter: dim > 0 ? `brightness(${String(1 - dim * 0.12)})` : undefined,
          animationDelay: delayed ? `${String(PAIR_DELAY_MS)}ms` : undefined,
        } as CSSProperties
      }
    >
      {tapeFor(photo.id).map((t) => (
        <CornerTape key={t.corner} corner={t.corner} turn={t.turn} />
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element -- Drive serves the photo (ADR-051). */}
      <img
        src={photo.src}
        alt={newest ? ALT : ""}
        aria-hidden={newest ? undefined : "true"}
        referrerPolicy="no-referrer"
        className={cx(
          "block h-auto w-auto",
          pair ? "max-h-[66vh] max-w-[27vw]" : "max-h-[69vh] max-w-[56vw]",
        )}
      />
    </figure>
  );
}

/**
 * The slideshow (S35-AC19): prints dropped onto a table. Each slide lands as a
 * white-bordered print in the photo's own shape, a little tilted, taped at the
 * corners, on top of the last few (newest on top); two portraits in a row land
 * as a pair, side by side and overlapping a little, each at its own tilt, the
 * second half a second after the first. Under reduced motion each is simply there.
 */
export function Slideshow({
  photos,
  hint = false,
  random = Math.random,
}: {
  photos: Photo[] | null;
  hint?: boolean;
  /** The shuffle's source of chance; tests pass their own. */
  random?: Random;
}) {
  const { recent, entering } = useShow(photos, random);
  const top = recent.at(-1)?.key;
  return (
    <div
      className="relative h-full overflow-hidden bg-[radial-gradient(ellipse_at_50%_45%,var(--color-gm-surface-raised),var(--color-gm-bg)_75%)]"
      style={STICKER_PALETTE as CSSProperties}
    >
      {top === undefined ? (
        <div className="grid h-full place-items-center text-center" aria-live="polite">
          {photos && (
            <div className="grid gap-[1.5vh]">
              <p className="m-0 font-gm-display text-[6vh] leading-none font-bold">
                Photos coming soon
              </p>
              {hint && (
                <p className="m-0 text-[2.4vh] text-gm-text-muted">
                  Add photos to the Drive folder.
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        recent.map(({ key, photos: shot }, i, all) => {
          const lie = LIE[key % LIE.length] ?? { tilt: 0, dx: 0, dy: 0 };
          const newest = key === top;
          const pair = shot.length > 1;
          return (
            <div
              key={`slide-${String(key)}`}
              data-prints={shot.length}
              className="absolute inset-0 grid place-items-center"
              style={{ zIndex: i }}
            >
              <div
                className={cx("flex items-center", pair && "-space-x-[2.5vw]")}
                // A pair already spans the table, so it strays from the middle half as far.
                style={{
                  transform: `translate(${String(pair ? lie.dx / 2 : lie.dx)}vw, ${String(lie.dy)}vh)`,
                }}
              >
                {shot.map((p, k) => (
                  <Print
                    key={p.id}
                    photo={p}
                    tilt={k === 0 ? lie.tilt : (PAIR_TILT[key % PAIR_TILT.length] ?? 3)}
                    pair={pair}
                    newest={newest}
                    dropping={newest && entering}
                    delayed={k === 1}
                    dim={all.length - 1 - i}
                  />
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

/** The slideshow, with its photos loaded and kept fresh. */
export function SlideshowMain({ slug, hint }: { slug: string; hint: boolean }) {
  const photos = useSlideshowPhotos(slug);
  return <Slideshow photos={photos} hint={hint} />;
}
