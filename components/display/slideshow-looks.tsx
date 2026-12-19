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
 * A few candies in a heap by the QR code's card (Khai, 2026-12-19: "maybe the
 * candy can go over by the qr code"): two wrapped, one bare.
 */
export function CandyPile({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      style={STICKER_PALETTE as CSSProperties}
      className={cx("pointer-events-none absolute h-[11vh] w-[14vh]", className)}
    >
      <Mint wrapped={false} className="top-0 left-[4.5vh] w-[5vh] rotate-[50deg]" />
      <Mint className="bottom-0 left-0 w-[9vh] rotate-[18deg]" />
      <Mint className="right-0 bottom-[1vh] w-[7.5vh] -rotate-[32deg]" />
    </div>
  );
}

/**
 * One print: the photo in its own shape, never cropped, as big as the table
 * allows, in a white border with a deeper bottom edge.
 */
function Polaroid({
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
        dropping && "motion-safe:animate-[gm-print-drop_900ms_cubic-bezier(0.2,0.9,0.3,1.15)_both]",
      )}
      style={
        {
          "--tilt": `${String(tilt)}deg`,
          "--dx": "0vw",
          "--dy": "0vh",
          transform: "rotate(var(--tilt))",
          filter: dim > 0 ? `brightness(${String(1 - dim * 0.12)})` : undefined,
          animationDelay: delayed ? "500ms" : undefined,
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
 * B: prints dropped onto a table. Each slide lands as a white-bordered print
 * in the photo's own shape, a little tilted, on top of the last few (newest on
 * top); two portraits in a row land as a pair, side by side and overlapping a
 * little, each at its own tilt. Under reduced motion each is simply there.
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
  const show = useShow(photos, random ? { random } : {});
  if (show.current.length === 0) return <Empty hint={hint} known={photos !== null} />;
  const top = show.recent.at(-1)?.key;
  return (
    <div
      data-look="polaroid"
      className="relative h-full overflow-hidden bg-[radial-gradient(ellipse_at_50%_45%,var(--color-gm-surface-raised),var(--color-gm-bg)_75%)]"
      style={STICKER_PALETTE as CSSProperties}
    >
      {show.recent.map(({ key, photos: shot }, i, all) => {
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
                <Polaroid
                  key={p.id}
                  photo={p}
                  tilt={k === 0 ? lie.tilt : (PAIR_TILT[key % PAIR_TILT.length] ?? 3)}
                  pair={pair}
                  newest={newest}
                  dropping={newest && show.entering}
                  delayed={k === 1}
                  dim={all.length - 1 - i}
                />
              ))}
            </div>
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
