"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "@/components/motion";
import { FADE_MS, RELIST_MS, SLIDE_MS, slideshowApi, type Photo } from "@/lib/slideshow";
import { cx } from "@/lib/ui";

/**
 * The TV's photo slideshow (spec 35): the event's Drive folder, one framed
 * photo at a time, 8 seconds each, cross-fading, the next one loaded first.
 */

/** A slight tilt per photo, like prints pinned to a wall; repeats every few photos. */
const TILTS = [-1.4, 0.9, -0.5, 1.6, -1.1, 0.4];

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
function Frame({
  tilt,
  entering,
  children,
}: {
  tilt: number;
  entering: boolean;
  children: ReactNode;
}) {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div
        className={cx(
          entering && "motion-safe:animate-[gm-photo-in_1200ms_cubic-bezier(0.16,1,0.3,1)_both]",
        )}
      >
        <div
          className="rounded-[3px] bg-gm-tile-correct p-[0.8vh] shadow-2xl"
          style={{ transform: `rotate(${String(tilt)}deg)` }}
        >
          <div className="bg-gm-tile-present p-[2.2vh]">
            <div className="ring-1 ring-gm-tile-correct">{children}</div>
          </div>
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
        <Frame tilt={-0.6} entering={false}>
          <div className="grid aspect-[4/3] h-[52vh] content-center justify-items-center gap-[1.5vh] p-[4vh] text-center text-gm-tile-present-ink">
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
      className="block max-h-[70vh] max-w-[62vw] object-contain"
    />
  );
  return (
    <div className="relative h-full">
      {prev && !reduced && (
        <Frame
          key={`prev-${String(prev.at)}`}
          tilt={TILTS[prev.at % TILTS.length] ?? 0}
          entering={false}
        >
          {img(prev.photo)}
        </Frame>
      )}
      <Frame
        key={`at-${String(at)}`}
        tilt={TILTS[at % TILTS.length] ?? 0}
        entering={prev !== null && !reduced}
      >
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
