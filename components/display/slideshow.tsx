"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "@/components/motion";
import {
  FADE_MS,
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
 * The TV's photo slideshow (spec 35): the event's Drive folder, shuffled, one
 * framed slide at a time, 8 seconds each, cross-fading, the next one loaded
 * first. Two portrait photos in a row share the frame (S35-AC17).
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
        if (alive && res.ok) setPhotos(res.data.photos);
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

/** The frame: a gold border, a white mat, and a thin gold line around what's inside. */
/**
 * A wrapped peppermint, tucked over a corner of the frame (Khai, 2026-12-17:
 * "candy cane border and mints"). A prop, so it keeps its real colors.
 * `wrapped={false}` drops the twisted wrapper ends: a bare candy for a pile.
 */
export function Mint({ className, wrapped = true }: { className: string; wrapped?: boolean }) {
  return (
    <svg
      viewBox={wrapped ? "-80 -48 160 96" : "-48 -48 96 96"}
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute drop-shadow-[0_0.6vh_0.8vh_rgb(0_0_0/0.35)]",
        className,
      )}
    >
      {/* The wrapper's twisted ends. */}
      {wrapped && (
        <>
          <g
            fill="var(--sticker-white)"
            stroke="var(--sticker-fur-line)"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <path d="M-38 0L-76 -26Q-70 0 -76 26Z" />
            <path d="M38 0L76 -26Q70 0 76 26Z" />
          </g>
          <g stroke="var(--sticker-fur-line)" strokeWidth="1.5" fill="none">
            <path d="M-50 -10L-68 -16M-50 10L-68 16" />
            <path d="M50 -10L68 -16M50 10L68 16" />
          </g>
        </>
      )}
      <circle r="41" fill="var(--sticker-white)" stroke="var(--sticker-fur-line)" strokeWidth="2" />
      <path
        d="M0 0Q21.1 13.0 40.0 0.0A40 40 0 0 1 28.3 28.3Q5.8 24.1 0 0Z M0 0Q-13.0 21.1 0.0 40.0A40 40 0 0 1 -28.3 28.3Q-24.1 5.8 0 0Z M0 0Q-21.1 -13.0 -40.0 0.0A40 40 0 0 1 -28.3 -28.3Q-5.8 -24.1 0 0Z M0 0Q13.0 -21.1 -0.0 -40.0A40 40 0 0 1 28.3 -28.3Q24.1 -5.8 0 0Z"
        fill="var(--sticker-red)"
      />
      <circle r="9" fill="var(--sticker-white)" />
      {/* The wrapper's shine. */}
      <path
        d="M-26 -26A36 36 0 0 1 4 -36"
        stroke="var(--sticker-white)"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
        opacity="0.8"
      />
    </svg>
  );
}

/**
 * The print's frame (S35-AC6): a candy-cane border of red and white stripes,
 * a white mat, a thin red line round the photo, and two peppermints on the
 * corners, turned so their twists point out past the frame. It hangs
 * straight (Khai, 2026-12-17). Its colors are the stickers' fixed prop palette.
 */
function Frame({ entering, children }: { entering: boolean; children: ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div
        className={cx(
          entering && "motion-safe:animate-[gm-photo-in_1200ms_cubic-bezier(0.16,1,0.3,1)_both]",
        )}
      >
        <div
          data-frame="candy-cane"
          className="relative rounded-[1vh] p-[2.6vh] shadow-2xl"
          style={{
            ...STICKER_PALETTE,
            background:
              "repeating-linear-gradient(-45deg, var(--sticker-red) 0 2.2vh, var(--sticker-white) 2.2vh 4.4vh)",
          }}
        >
          <div className="rounded-[0.3vh] bg-[var(--sticker-white)] p-[2vh] shadow-[inset_0_0_0_1px_var(--sticker-fur-line)]">
            <div className="ring-2 ring-[var(--sticker-red)]">{children}</div>
          </div>
          <Mint className="top-0 left-0 w-[13vh] -translate-x-1/2 -translate-y-1/2 -rotate-45" />
          <Mint className="right-0 bottom-0 w-[12vh] translate-x-1/2 translate-y-1/2 -rotate-45" />
        </div>
      </div>
    </div>
  );
}

/**
 * One photo in the frame: the whole photo, never cropped, over a soft blurred
 * copy of itself that fills the rest, so a portrait leaves no empty space
 * (Khai, 2026-12-19).
 */
function Print({ photo }: { photo: Photo }) {
  return (
    <div className="relative min-w-0 overflow-hidden bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element -- Drive serves the photo; no Next image proxy (ADR-051). */}
      <img
        src={photo.src}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full scale-110 object-cover opacity-70 blur-[3vh] saturate-150"
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- as above. */}
      <img
        src={photo.src}
        alt="A photo from the night"
        referrerPolicy="no-referrer"
        className="absolute inset-0 block h-full w-full object-contain"
      />
    </div>
  );
}

/**
 * The frame's contents, always the same landscape size (S35-AC17): one photo,
 * or two portraits side by side with a strip of the white mat between them.
 */
function Prints({ photos }: { photos: Photo[] }) {
  return (
    <div
      data-prints={photos.length}
      className={cx(
        "grid h-[62vh] w-[58vw] gap-[2vh] bg-[var(--sticker-white)]",
        photos.length > 1 && "grid-cols-2",
      )}
    >
      {photos.map((p) => (
        <Print key={p.id} photo={p} />
      ))}
    </div>
  );
}

/** What a look needs from the show: the slide up now, the one fading out, and the recent ones. */
export type ShowState = {
  /** The photos up now; empty until the folder's list has a photo. */
  current: Photo[];
  /** The slide's count, for keys and for varying each slide's motion. */
  key: number;
  /** The slide fading out underneath, for a cross-fade; empty when none. */
  under: Photo[];
  underKey: number;
  /** Whether the slide up now is fading in over another. */
  entering: boolean;
  /** The last few slides, oldest first, ending with the one up now (for a stack of prints). */
  recent: { key: number; photos: Photo[] }[];
  /** Width over height of photos loaded so far. */
  ratioOf: (id: string) => number | undefined;
};

/** How many slides `recent` keeps. */
export const RECENT = 4;

/**
 * The show's timing and order (spec 35), for any look: shuffled, 8 seconds a
 * slide, the next 3 photos loaded ahead, a slow one passed over (S35-AC6,
 * AC16, AC18). With `pairs`, two portraits in a row share a slide (S35-AC17).
 */
export function useShow(
  photos: Photo[] | null,
  { random = Math.random, pairs = true }: { random?: Random; pairs?: boolean } = {},
): ShowState {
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
    const ratioOf = (id: string) => (pairs ? ratios.current.get(id) : undefined);
    const all = ahead.map(load);
    let alive = true;
    const go = () => {
      if (!alive) return;
      const next = ahead.find((id) => ready.current.has(id));
      setPrev(slide);
      setHistory((h) => [...h, slide].slice(-(RECENT - 1)));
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
  }, [show, byId, random, pairs]);

  // The slide underneath goes once the new one has faded in.
  useEffect(() => {
    if (!prev) return;
    const t = setTimeout(
      () => {
        setPrev(null);
      },
      reduced ? 0 : FADE_MS,
    );
    return () => {
      clearTimeout(t);
    };
  }, [prev, reduced]);

  const photosOf = (s: Slide) =>
    s.ids.map((id) => byId.get(id)).filter((p): p is Photo => p !== undefined);
  const current = show.slide ? photosOf(show.slide) : [];
  const key = show.slide?.key ?? 0;
  const under = prev && !reduced && prev.key !== key ? photosOf(prev) : [];
  const recent = [...history, ...(show.slide ? [show.slide] : [])]
    .map((s) => ({ key: s.key, photos: photosOf(s) }))
    .filter((s) => s.photos.length > 0);
  return {
    current,
    key,
    under,
    underKey: prev?.key ?? -1,
    entering: prev !== null && !reduced,
    recent,
    ratioOf: (id) => ratios.current.get(id),
  };
}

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
  const { current, key, under, underKey, entering } = useShow(photos, { random });

  if (current.length === 0)
    return (
      <div className="relative h-full" aria-live="polite">
        <Frame entering={false}>
          <div className="grid aspect-[4/3] h-[54vh] content-center justify-items-center gap-[1.5vh] p-[4vh] text-center text-gm-tile-present-ink">
            {photos && (
              <>
                <p className="m-0 font-gm-display text-[6vh] leading-none font-bold">
                  Photos coming soon
                </p>
                {hint && <p className="m-0 text-[2.4vh]">Add photos to the Drive folder.</p>}
              </>
            )}
          </div>
        </Frame>
      </div>
    );

  return (
    <div className="relative h-full">
      {under.length > 0 && (
        <Frame key={`slide-${String(underKey)}`} entering={false}>
          <Prints photos={under} />
        </Frame>
      )}
      <Frame key={`slide-${String(key)}`} entering={entering}>
        <Prints photos={current} />
      </Frame>
    </div>
  );
}

/** The slideshow, with its photos loaded and kept fresh. */
export function SlideshowMain({ slug, hint }: { slug: string; hint: boolean }) {
  const photos = useSlideshowPhotos(slug);
  return <Slideshow photos={photos} hint={hint} />;
}
