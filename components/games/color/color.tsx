"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useSlots } from "@/components/slots/registry";
import { useAutoSubmit } from "../auto-submit";
import { COLOR_WHEEL, hsvToRgb, toHex, type ColorView } from "@/lib/games";
import type { GameRendererProps } from "../types";

type Hsv = { h: number; s: number; v: number };

/** Hue to RGB lives with the game logic, so dealing colors can use it (spec 30). */
export { hsvToRgb };

/** Where a touch on the wheel lands: the angle picks the hue, the distance from the middle how strong. */
export function wheelPick(x: number, y: number): { h: number; s: number } {
  const dx = x - 0.5;
  const dy = y - 0.5;
  const h = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  return { h, s: Math.min(1, Math.hypot(dx, dy) / 0.5) };
}

/**
 * The color wheel and swatch, with Lock in: solo Color Matcher (spec 18).
 * The wheel is drawn at a set brightness (the target's), so only the shade
 * and its strength are picked (QA F13: the brightness slider is gone).
 */
export function ColorWheel({
  busy,
  onLock,
  closesIn,
  brightness,
}: {
  busy: boolean;
  /** The brightness (0 to 1) the wheel is drawn at. */
  brightness: number;
  onLock: (hex: string) => void;
  /** Time left to answer, in ms: a color that's been picked is sent as it runs out. */
  closesIn?: number;
}) {
  const { Button } = useSlots();
  const id = useId();
  const [picked, setPickedNow] = useState<Omit<Hsv, "v">>({ h: 0, s: 0 });
  const hsv: Hsv = { ...picked, v: brightness };
  const [touched, setTouched] = useState(false);
  const setHsv = (next: (c: Omit<Hsv, "v">) => Omit<Hsv, "v">) => {
    setPickedNow(next);
    setTouched(true);
  };
  const [dragging, setDragging] = useState(false);
  const hex = toHex(hsvToRgb(hsv));
  useAutoSubmit(closesIn, touched && !busy, () => {
    onLock(hex);
  });
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = wheelPick((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
    setHsv((c) => ({ ...c, ...at }));
  };
  // The dot on the wheel, from the hue and strength.
  const angle = (hsv.h * Math.PI) / 180;
  const dot = {
    left: `${String(50 + Math.sin(angle) * hsv.s * 50)}%`,
    top: `${String(50 - Math.cos(angle) * hsv.s * 50)}%`,
  };
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-4">
        <div
          aria-hidden="true"
          className="relative aspect-square w-3/5 shrink-0 touch-none rounded-full shadow-lg ring-2 ring-gm-border"
          style={{ background: COLOR_WHEEL }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            pick(e);
          }}
          onPointerMove={(e) => {
            if (dragging) pick(e);
          }}
          onPointerUp={() => {
            setDragging(false);
          }}
          // A drag the browser takes back (a scroll, a call coming in) ends too, so the dot doesn't stick to the finger.
          onPointerCancel={() => {
            setDragging(false);
          }}
          onLostPointerCapture={() => {
            setDragging(false);
          }}
        >
          {/* The wheel is drawn at the target's brightness, so it shows what you'll get. */}
          <span
            className="pointer-events-none absolute inset-0 rounded-full bg-black"
            style={{ opacity: 1 - hsv.v }}
          />
          <span
            className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white shadow-[0_0_0_2px_black]"
            style={{ ...dot, background: hex }}
          />
        </div>
        <div
          role="img"
          aria-label={`Your color: ${hex}`}
          className="aspect-square min-w-0 flex-1 rounded-gm shadow-lg ring-2 ring-gm-border"
          style={{ background: hex }}
        />
      </div>
      {/* The wheel by keyboard or screen reader: the same two choices as sliders. */}
      <div className="sr-only">
        <label htmlFor={`${id}-h`}>Shade around the wheel</label>
        <input
          id={`${id}-h`}
          type="range"
          min={0}
          max={359}
          value={Math.round(hsv.h)}
          onChange={(e) => {
            setHsv((c) => ({ ...c, h: Number(e.target.value) }));
          }}
        />
        <label htmlFor={`${id}-s`}>Strength of the color</label>
        <input
          id={`${id}-s`}
          type="range"
          min={0}
          max={100}
          value={Math.round(hsv.s * 100)}
          onChange={(e) => {
            setHsv((c) => ({ ...c, s: Number(e.target.value) / 100 }));
          }}
        />
      </div>
      {/* Nothing to lock in until a color's been picked: a first tap here sent grey (QA, 2026-11-25). */}
      <Button
        size="lg"
        disabled={busy || !touched}
        onClick={() => {
          onLock(hex);
        }}
      >
        {touched ? "Lock in this color" : "Pick a color first"}
      </Button>
    </div>
  );
}

/** The color to remember, shown for its glimpse, then the wheel (S37-AC6). */
function Glimpse({
  color,
  msLeft,
  onTimeUp,
}: {
  color: string;
  msLeft: number;
  onTimeUp: () => void;
}) {
  const done = useRef(onTimeUp);
  useEffect(() => {
    done.current = onTimeUp;
  }, [onTimeUp]);
  useEffect(() => {
    const t = setTimeout(() => {
      done.current();
    }, msLeft + 50);
    return () => {
      clearTimeout(t);
    };
  }, [msLeft]);
  return (
    <section
      aria-label="Remember this color"
      className="grid justify-items-center gap-4 py-6 text-center"
    >
      <p className="m-0 font-gm-display text-3xl font-bold">Remember this color!</p>
      <span
        role="img"
        aria-label="The color to remember"
        className="block aspect-square w-full max-w-72 rounded-gm shadow-lg ring-4 ring-gm-surface-raised"
        style={{ background: color }}
      />
    </section>
  );
}

/** Color Matcher (spec 18): a color wheel at the target's brightness; lock in the swatch. */
export function ColorGame({ view: raw, onMove, onTimeUp, busy }: GameRendererProps) {
  const view = raw as ColorView;
  if (view.kind === "done") return null;
  if (view.kind === "look")
    return <Glimpse color={view.color} msLeft={view.msLeft} onTimeUp={onTimeUp} />;
  return (
    <section aria-label="Color Matcher" className="grid gap-4 py-2">
      <p className="m-0 font-gm-display text-2xl font-bold">{view.prompt}</p>
      <ColorWheel
        busy={busy}
        brightness={view.v}
        onLock={(hex) => {
          onMove({ type: "pick", color: hex });
        }}
      />
    </section>
  );
}

export function colorSummary(raw: unknown): string | null {
  const view = raw as ColorView;
  if (view.kind !== "done") return null;
  return view.target === null
    ? `${String(view.match)}% match`
    : `${String(view.match)}% match · yours ${view.picked}, the answer ${view.target}`;
}
