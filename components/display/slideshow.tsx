"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "@/components/motion";
import { FADE_MS, RELIST_MS, SLIDE_MS, slideshowApi, type Photo } from "@/lib/slideshow";
import { STICKER_PALETTE } from "@/lib/themes";
import { cx } from "@/lib/ui";

/**
 * The TV's photo slideshow (spec 35): the event's Drive folder, one framed
 * photo at a time, 8 seconds each, cross-fading, the next one loaded first.
 */

/** How long, from when it starts loading, to wait for a slow photo before showing it anyway. */
const PRELOAD_GIVE_UP_MS = 15_000;

/** Loads a photo before it's shown, so it never appears half drawn (S35-AC6). */
function preload(src: string): Promise<void> {
  const img = new Image();
  img.src = src;
  const ready = typeof img.decode === "function" ? img.decode().catch(() => undefined) : null;
  return Promise.race([
    ready ?? Promise.resolve(),
    new Promise<void>((r) => setTimeout(r, PRELOAD_GIVE_UP_MS)),
  ]);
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
 */
function Mint({ className }: { className: string }) {
  return (
    <svg
      viewBox="-80 -48 160 96"
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute drop-shadow-[0_0.6vh_0.8vh_rgb(0_0_0/0.35)]",
        className,
      )}
    >
      {/* The wrapper's twisted ends. */}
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
          <Mint className="top-0 left-0 w-[19vh] -translate-x-1/2 -translate-y-1/2 -rotate-45" />
          <Mint className="right-0 bottom-0 w-[16vh] translate-x-1/2 translate-y-1/2 -rotate-45" />
        </div>
      </div>
    </div>
  );
}

export function Slideshow({ photos, hint = false }: { photos: Photo[] | null; hint?: boolean }) {
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  const [prev, setPrev] = useState<{ photo: Photo; at: number } | null>(null);
  const count = photos?.length ?? 0;
  const current = photos && count > 0 ? photos[at % count] : undefined;
  const loading = useRef(new Map<string, Promise<void>>());
  const load = (src: string) => {
    const known = loading.current.get(src);
    if (known) return known;
    const p = preload(src);
    loading.current.set(src, p);
    return p;
  };

  // Every 8 seconds, once the next photo has loaded, it fades in over this one.
  useEffect(() => {
    if (!photos || photos.length < 2) return;
    const here = at % photos.length;
    const next = photos[(here + 1) % photos.length];
    const shown = photos[here];
    if (!next || !shown) return;
    let alive = true;
    const ready = load(next.src);
    const t = setTimeout(() => {
      void ready.then(() => {
        if (!alive) return;
        setPrev({ photo: shown, at });
        setAt(at + 1);
      });
    }, SLIDE_MS);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [photos, at]);

  // The photo underneath goes once the new one has faded in.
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

  if (!current)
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

  const img = (p: Photo) => (
    // eslint-disable-next-line @next/next/no-img-element -- Drive serves the photo; no Next image proxy (ADR-051).
    <img
      src={p.src}
      alt="A photo from the night"
      referrerPolicy="no-referrer"
      className="block max-h-[58vh] max-w-[64vw] object-contain"
    />
  );
  return (
    <div className="relative h-full">
      {prev && !reduced && (
        <Frame key={`prev-${String(prev.at)}`} entering={false}>
          {img(prev.photo)}
        </Frame>
      )}
      <Frame key={`at-${String(at)}`} entering={prev !== null && !reduced}>
        {img(current)}
      </Frame>
    </div>
  );
}

/** The slideshow, with its photos loaded and kept fresh. */
export function SlideshowMain({ slug, hint }: { slug: string; hint: boolean }) {
  const photos = useSlideshowPhotos(slug);
  return <Slideshow photos={photos} hint={hint} />;
}
