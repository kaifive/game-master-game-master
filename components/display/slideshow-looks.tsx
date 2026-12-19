"use client";

import { useState, type CSSProperties } from "react";
import type { Photo, Random } from "@/lib/slideshow";
import { STICKER_PALETTE } from "@/lib/themes";
import { cx } from "@/lib/ui";
import { Mint, useShow } from "./slideshow";

/**
 * Two other looks for the TV's slideshow (spec 35, Khai 2026-12-19: the
 * framed look feels "off"), for Khai to pick from: a screensaver that fills
 * the screen, and prints dropping onto a table. Both share the show's timing
 * and order (`useShow`), one photo a slide.
 */

/** A photo this much wider than tall or more fills the screen; anything narrower shows whole. */
const FILL_FROM = 1.3;

/** Where each slide's slow zoom heads, in turn, so no two slides in a row move the same way. */
const DRIFT = ["30% 35%", "70% 40%", "40% 65%", "62% 30%", "50% 55%"];

/** The photo's alt text, as in the framed look. */
const ALT = "A photo from the night";

function Empty({ hint, known }: { hint: boolean; known: boolean }) {
  return (
    <div className="grid h-full place-items-center text-center" aria-live="polite">
      {known && (
        <div className="grid gap-[1.5vh]">
          <p className="m-0 font-gm-display text-[6vh] leading-none font-bold">
            Photos coming soon
          </p>
          {hint && (
            <p className="m-0 text-[2.4vh] text-gm-text-muted">Add photos to the Drive folder.</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Remembers each photo's shape once it has drawn, for the first slide (not preloaded). */
function useShapes(ratioOf: (id: string) => number | undefined) {
  const [shapes, setShapes] = useState<Record<string, number>>({});
  return {
    ratio: (id: string) => shapes[id] ?? ratioOf(id),
    onLoad: (id: string) => (e: React.SyntheticEvent<HTMLImageElement>) => {
      const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
      if (w > 0 && h > 0 && shapes[id] === undefined) setShapes((s) => ({ ...s, [id]: w / h }));
    },
  };
}

/**
 * A: the TV as a screensaver (like Google Photos or Apple TV's ambient mode).
 * The photo fills the screen edge to edge and drifts in slowly (still under
 * reduced motion); a portrait shows whole over a blurred, dimmed copy of
 * itself that fills the screen.
 */
export function AmbientShow({
  photos,
  hint = false,
  random,
}: {
  photos: Photo[] | null;
  hint?: boolean;
  random?: Random;
}) {
  const show = useShow(photos, { pairs: false, ...(random ? { random } : {}) });
  const { ratio, onLoad } = useShapes(show.ratioOf);
  if (show.current.length === 0) return <Empty hint={hint} known={photos !== null} />;
  const layer = (p: Photo, key: number, entering: boolean) => {
    const r = ratio(p.id);
    const fill = r !== undefined && r >= FILL_FROM;
    return (
      <div
        key={`layer-${String(key)}`}
        data-look="ambient"
        className={cx(
          "absolute inset-0 overflow-hidden bg-black",
          entering && "motion-safe:animate-[gm-fade-in_1200ms_ease-out_both]",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Drive serves the photo (ADR-051). */}
        <img
          src={p.src}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-[5vh] saturate-125"
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- as above. */}
        <img
          src={p.src}
          alt={ALT}
          referrerPolicy="no-referrer"
          onLoad={onLoad(p.id)}
          data-allow-clip
          style={{ transformOrigin: DRIFT[key % DRIFT.length] }}
          className={cx(
            "absolute inset-0 h-full w-full motion-safe:animate-[gm-ken-burns_9600ms_linear_both]",
            fill
              ? "object-cover object-[50%_35%]"
              : "object-contain drop-shadow-[0_0_4vh_rgb(0_0_0/0.6)]",
          )}
        />
      </div>
    );
  };
  return (
    <div className="relative h-full overflow-hidden">
      {show.under[0] && layer(show.under[0], show.underKey, false)}
      {show.current[0] && layer(show.current[0], show.key, show.entering)}
    </div>
  );
}

/** Each print's tilt and offset, in turn: a stack that looks dropped by hand, never in a line. */
const LIE = [
  { tilt: -4, dx: -3, dy: -1 },
  { tilt: 3, dx: 2.5, dy: 0.8 },
  { tilt: -2, dx: -1, dy: 1.6 },
  { tilt: 5, dx: 3.2, dy: -1.2 },
  { tilt: -3.5, dx: -2.2, dy: 1 },
  { tilt: 2, dx: 1, dy: -1.8 },
];

/**
 * B: prints dropped onto a table. Each photo lands as a white-bordered print,
 * a little tilted, on top of the last few (newest on top), in the space left
 * of the corner card; under reduced motion it's simply there.
 */
export function PolaroidShow({
  photos,
  hint = false,
  random,
}: {
  photos: Photo[] | null;
  hint?: boolean;
  random?: Random;
}) {
  const show = useShow(photos, { pairs: false, ...(random ? { random } : {}) });
  const { ratio, onLoad } = useShapes(show.ratioOf);
  if (show.current.length === 0) return <Empty hint={hint} known={photos !== null} />;
  const top = show.recent.at(-1)?.key;
  return (
    <div
      data-look="polaroid"
      className="relative h-full overflow-hidden bg-[radial-gradient(ellipse_at_50%_45%,var(--color-gm-surface-raised),var(--color-gm-bg)_75%)]"
      style={STICKER_PALETTE as CSSProperties}
    >
      {show.recent.map(({ key, photos: [p] }, i, all) => {
        if (!p) return null;
        const lie = LIE[key % LIE.length] ?? { tilt: 0, dx: 0, dy: 0 };
        const portrait = (ratio(p.id) ?? 1.5) < 1;
        const newest = key === top;
        const depth = all.length - 1 - i;
        return (
          <div
            key={`print-${String(key)}`}
            className="absolute inset-y-0 right-[52vh] left-0 grid place-items-center"
            style={{ zIndex: i }}
          >
            <figure
              className={cx(
                "m-0 bg-[var(--sticker-white)] p-[1.6vh] pb-[6.5vh] shadow-[0_2.5vh_5vh_rgb(0_0_0/0.55)]",
                newest &&
                  show.entering &&
                  "motion-safe:animate-[gm-print-drop_900ms_cubic-bezier(0.2,0.9,0.3,1.15)_both]",
              )}
              style={
                {
                  "--tilt": `${String(lie.tilt)}deg`,
                  "--dx": `${String(lie.dx)}vw`,
                  "--dy": `${String(lie.dy)}vh`,
                  transform: "translate(var(--dx), var(--dy)) rotate(var(--tilt))",
                  filter: depth > 0 ? `brightness(${String(1 - depth * 0.12)})` : undefined,
                } as CSSProperties
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- Drive serves the photo (ADR-051). */}
              <img
                src={p.src}
                alt={newest ? ALT : ""}
                aria-hidden={newest ? undefined : "true"}
                referrerPolicy="no-referrer"
                onLoad={onLoad(p.id)}
                className={cx(
                  "block object-cover",
                  portrait ? "h-[64vh] w-[48vh]" : "h-[58vh] w-[77vh] max-w-[52vw]",
                )}
              />
            </figure>
          </div>
        );
      })}
    </div>
  );
}

/** The thin candy-cane edge round the whole TV, and one peppermint in a corner (look A). */
export function CandyEdge() {
  const stripes = {
    ...STICKER_PALETTE,
    background:
      "repeating-linear-gradient(-45deg, var(--sticker-red) 0 1.1vh, var(--sticker-white) 1.1vh 2.2vh)",
  } as CSSProperties;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-20">
      <div className="absolute inset-x-0 top-0 h-[0.9vh]" style={stripes} />
      <div className="absolute inset-x-0 bottom-0 h-[0.9vh]" style={stripes} />
      <div className="absolute inset-y-0 left-0 w-[0.9vh]" style={stripes} />
      <div className="absolute inset-y-0 right-0 w-[0.9vh]" style={stripes} />
      <div style={STICKER_PALETTE as CSSProperties}>
        <Mint className="bottom-[2.5vh] left-[2.5vh] w-[12vh] -rotate-45" />
      </div>
    </div>
  );
}
