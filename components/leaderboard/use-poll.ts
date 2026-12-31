"use client";

import { useEffect, useRef, useState } from "react";
import { SIGNAL_FALLBACK_MS, useOnSignal } from "@/components/live/use-live";

/**
 * Loads now and every `ms` after. `onData` sees each result with the
 * previous one, so callers can spot what changed (spec 05). A hidden tab
 * (a phone in a pocket) doesn't poll, and loads at once when it's back,
 * which saves free-tier reads. A new `load`
 * (say, once the phone knows its player) loads again at once, so a panel
 * never waits a whole interval showing what a stranger would see.
 */
export function usePoll<T>(
  load: () => Promise<T | null>,
  ms: number,
  onData?: (next: T, previous: T | null) => void,
  /** A pushed signal's counter (ADR-055): loads when it moves, and polls only every 30 s. */
  signal?: number | null,
) {
  const listening = typeof signal === "number";
  const every = listening ? Math.max(ms, SIGNAL_FALLBACK_MS) : ms;
  const runRef = useRef<() => void>(() => undefined);
  useOnSignal(signal, () => {
    runRef.current();
  });
  const [data, setData] = useState<T | null>(null);
  const last = useRef<T | null>(null);
  const handler = useRef(onData);
  useEffect(() => {
    handler.current = onData;
  }, [onData]);
  useEffect(() => {
    const alive = { current: true };
    // Loads land in order (S11-AC9): one sent before the last shown is dropped.
    let sent = 0;
    let shown = 0;
    const run = async () => {
      const seq = ++sent;
      const next = await load();
      if (!alive.current || next === null || seq < shown) return;
      shown = seq;
      handler.current?.(next, last.current);
      last.current = next;
      setData(next);
    };
    runRef.current = () => void run();
    void run();
    const timer = setInterval(() => {
      if (!document.hidden) void run();
    }, every);
    const onShow = () => {
      if (!document.hidden) void run();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      alive.current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [load, every]);
  return data;
}
