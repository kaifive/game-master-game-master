"use client";

import { useEffect, useState } from "react";
import { encodeGif } from "@/lib/drawings";
import { cx } from "@/lib/ui";
import { AdminButton, adminButtonLook, Segmented, SwitchRow } from "./ui";

/**
 * A GIF montage of the kept drawings (S18-AC13, Khai 2026-12-22: "native
 * functionality from the admin page"): pick drawings in the order they should
 * play, choose the speed and size, and the GIF is made right here in the
 * browser, with nothing sent to the server.
 */

export type MontageDrawing = { id: string; nickname: string; points: number; url: string };

const SPEEDS = [
  { value: "slow", label: "Slow", ms: 600 },
  { value: "medium", label: "Medium", ms: 350 },
  { value: "fast", label: "Fast", ms: 200 },
] as const;
type Speed = (typeof SPEEDS)[number]["value"];
const SIZES = [
  { value: "360", label: "360 px" },
  { value: "480", label: "480 px" },
  { value: "640", label: "640 px" },
] as const;
type Size = (typeof SIZES)[number]["value"];
/** The last frame holds this long, so the loop pauses before it starts again. */
const HOLD_LAST_CS = 150;

/** One drawing, fetched as SVG text so the canvas stays readable (Blob allows any origin). */
async function loadDrawing(url: string): Promise<HTMLImageElement> {
  const svg = await (await fetch(url)).text();
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  return img;
}

/** Draws every picked drawing onto a canvas, frame by frame, and packs the GIF. */
async function makeGif(
  picked: MontageDrawing[],
  { size, delayMs, names }: { size: number; delayMs: number; names: boolean },
  progress: (done: number) => void,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser can't draw the frames.");
  const caption = names ? Math.round(size * 0.1) : 0;
  const box = size - caption;
  const frames: Uint8ClampedArray[] = [];
  for (const [i, d] of picked.entries()) {
    const img = await loadDrawing(d.url);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, (size - box) / 2, 0, box, box);
    if (names) {
      ctx.fillStyle = "#1a1a2e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `bold ${String(Math.round(caption * 0.55))}px system-ui, sans-serif`;
      ctx.fillText(d.nickname, size / 2, size - caption / 2, size * 0.9);
    }
    frames.push(ctx.getImageData(0, 0, size, size).data);
    progress(i + 1);
  }
  const delayCs = Math.round(delayMs / 10);
  const bytes = encodeGif(frames, size, { delayCs, lastDelayCs: Math.max(delayCs, HOLD_LAST_CS) });
  return new Blob([bytes as BlobPart], { type: "image/gif" });
}

export function DrawingGif({ drawings }: { drawings: readonly MontageDrawing[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [speed, setSpeed] = useState<Speed>("medium");
  const [size, setSize] = useState<Size>("480");
  const [names, setNames] = useState(true);
  const [made, setMade] = useState<{ url: string; frames: number; kb: number } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  // A made GIF's object URL is let go when it's replaced or the card closes.
  useEffect(
    () => () => {
      if (made) URL.revokeObjectURL(made.url);
    },
    [made],
  );
  const toggle = (id: string) => {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  };
  const make = async () => {
    const list = picked.flatMap((id) => drawings.filter((d) => d.id === id));
    setWorking(true);
    setStatus(`Drawing the frames… 0 of ${String(list.length)}`);
    try {
      const ms = SPEEDS.find((s) => s.value === speed)?.ms ?? 350;
      const blob = await makeGif(list, { size: Number(size), delayMs: ms, names }, (done) => {
        setStatus(`Drawing the frames… ${String(done)} of ${String(list.length)}`);
      });
      setMade({
        url: URL.createObjectURL(blob),
        frames: list.length,
        kb: Math.round(blob.size / 1024),
      });
      setStatus(null);
    } catch {
      setStatus(
        "Couldn't make the GIF: a drawing didn't load. Check the connection and try again.",
      );
    } finally {
      setWorking(false);
    }
  };
  return (
    <div className="grid gap-4">
      <p className="m-0 text-sm text-gm-text-muted">
        Tap drawings in the order they should play. Tap one again to take it out.
      </p>
      <div className="flex flex-wrap gap-2">
        <AdminButton
          tone="secondary"
          onClick={() => {
            setPicked(drawings.map((d) => d.id));
          }}
        >
          Pick all
        </AdminButton>
        <AdminButton
          tone="secondary"
          disabled={picked.length === 0}
          onClick={() => {
            setPicked([]);
          }}
        >
          Clear
        </AdminButton>
      </div>
      <ul
        aria-label="Drawings to pick"
        className="m-0 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-4"
      >
        {drawings.map((d) => {
          const at = picked.indexOf(d.id);
          return (
            <li key={d.id}>
              <button
                type="button"
                aria-pressed={at >= 0}
                aria-label={`${d.nickname}, ${String(d.points)} points${at >= 0 ? `, frame ${String(at + 1)}` : ""}`}
                onClick={() => {
                  toggle(d.id);
                }}
                className={cx(
                  "relative grid w-full gap-1 rounded-gm border-2 bg-gm-surface p-1 text-left",
                  at >= 0 ? "border-gm-accent" : "border-transparent hover:border-gm-border",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG from Blob, no resizing needed */}
                <img
                  src={d.url}
                  alt=""
                  loading="lazy"
                  className="aspect-square w-full rounded-gm border border-gm-border bg-white"
                />
                <span className="truncate text-xs font-bold">{d.nickname}</span>
                {at >= 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 left-2 grid min-w-7 place-items-center rounded-full bg-gm-accent px-1.5 text-sm leading-7 font-bold text-gm-text-on-accent tabular-nums"
                  >
                    {at + 1}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <Segmented label="Speed" options={SPEEDS} value={speed} onChange={setSpeed} />
        <Segmented label="Size" options={SIZES} value={size} onChange={setSize} />
      </div>
      <SwitchRow
        label="Show each artist's name"
        hint="Under each drawing, in its frame."
        checked={names}
        onChange={setNames}
      />
      <div className="flex flex-wrap items-center gap-3">
        <AdminButton disabled={working || picked.length < 2} onClick={() => void make()}>
          {picked.length < 2 ? "Pick at least 2 drawings" : `Make GIF of ${String(picked.length)}`}
        </AdminButton>
        {status && (
          <p className="m-0 text-sm" role="status">
            {status}
          </p>
        )}
      </div>
      {made && (
        <figure className="m-0 grid max-w-sm gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- the GIF just made, as an object URL */}
          <img
            src={made.url}
            alt={`The montage: ${String(made.frames)} drawings`}
            className="w-full rounded-gm border border-gm-border bg-white"
          />
          <figcaption className="flex flex-wrap items-center gap-3 text-sm text-gm-text-muted">
            <a href={made.url} download="drawings.gif" className={adminButtonLook("primary")}>
              Download GIF
            </a>
            {made.frames} frames · {made.kb} KB
          </figcaption>
        </figure>
      )}
    </div>
  );
}
