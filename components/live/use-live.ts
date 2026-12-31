"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clockOffset,
  keepBest,
  keepSame,
  wakeAt,
  type ClockSample,
  type LiveView,
} from "@/lib/live";

/** How often the live view is fetched while a game runs, and otherwise (S11-AC4). */
export const LIVE_POLL_MS = 700;
export const IDLE_POLL_MS = 4000;
/** How often the TV fetches while it needs to keep right up, as Memory Path does (S27-AC7). */
export const FAST_POLL_MS = 300;
/** With a pushed signal (ADR-055), the slow poll that catches anything it missed. */
export const SIGNAL_FALLBACK_MS = 30_000;
/** Signals that land this close together make one fetch. */
const SIGNAL_COALESCE_MS = 60;

/**
 * Fetches when a pushed signal moves (S11-AC10): `signal` is the topic's
 * counter, or null while the screen can't listen. The first value is the one
 * the screen already loaded with, so only a change fetches.
 */
export function useOnSignal(signal: number | null | undefined, fetch: () => void) {
  const last = useRef<number | null>(null);
  const fetchRef = useRef(fetch);
  useEffect(() => {
    fetchRef.current = fetch;
  }, [fetch]);
  useEffect(() => {
    if (typeof signal !== "number") {
      last.current = null;
      return;
    }
    const before = last.current;
    last.current = signal;
    if (before === null || before === signal) return;
    const t = setTimeout(() => {
      if (!document.hidden) fetchRef.current();
    }, SIGNAL_COALESCE_MS);
    return () => {
      clearTimeout(t);
    };
  }, [signal]);
}

/**
 * Memory Path being played: the TV fetches every FAST_POLL_MS so a team's
 * step shows at once (Khai, 2026-12-19: "memory path laggy"). Only the TV
 * asks for it; phones get their own step in the reply.
 */
export const crossingPath = (v: { active: boolean; session?: unknown }): boolean => {
  const s = (v as { session?: { type?: string; step?: string } }).session;
  return v.active && s?.type === "path" && s.step === "play";
};
/** How long after a round's boundary the extra fetch goes, so the server is past it too. */
const WAKE_SLACK_MS = 40;

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

/** The wall clock, read in effects and handlers only. */
const wallNow = () => Date.now();

/**
 * Follows the live session (S11-AC4, AC5): fetches the view about every
 * 700 ms while a game runs and every 4 s otherwise, not while the tab is
 * hidden, and estimates the server clock from the replies. `serverNow()`
 * is the server's time on this device.
 *
 * Replies land in order (S11-AC9): polls overlap on slow wifi, so one sent
 * earlier, or built at an earlier server time than what's shown (say, before
 * this device's own action), is dropped rather than flipping the screen back.
 * Parts of the view that didn't change keep their identity, so nothing keyed
 * on them restarts when a poll lands.
 */
export function useLive<V extends { serverNow: number; active: boolean } = LiveView>(
  load: () => Promise<Result<V>>,
  {
    activeMs = LIVE_POLL_MS,
    idleMs = IDLE_POLL_MS,
    busy,
    fast,
    signal,
  }: {
    activeMs?: number;
    idleMs?: number;
    /** The `live` signal's counter (ADR-055), or null while this screen can't listen. */
    signal?: number | null;
    /** Also poll fast while this says so, as the TV does for a raffle being drawn (spec 32). */
    busy?: (view: V) => boolean;
    /** Poll every FAST_POLL_MS while this says so (S27-AC7). */
    fast?: (view: V) => boolean;
  } = {},
) {
  const [view, setView] = useState<V | null>(null);
  const [error, setError] = useState<string | null>(null);
  const samples = useRef<ClockSample[]>([]);
  const [offset, setOffset] = useState(0);
  const active = view !== null && (view.active || (busy?.(view) ?? false));
  /** Requests sent so far, and the newest one (by send order and server time) shown. */
  const sent = useRef(0);
  const shown = useRef({ seq: 0, serverNow: -Infinity });
  const quick = view !== null && (fast?.(view) ?? false);
  const listening = typeof signal === "number";
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  /** Shows a view unless something newer is already shown. */
  const apply = useCallback((seq: number, next: V) => {
    const last = shown.current;
    if (seq < last.seq || next.serverNow < last.serverNow) return;
    shown.current = { seq, serverNow: next.serverNow };
    setView((prev) => keepSame(prev, next));
  }, []);

  const refresh = useCallback(async () => {
    const seq = ++sent.current;
    const at = wallNow();
    const res = await loadRef.current();
    const received = wallNow();
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setError(null);
    samples.current = keepBest(samples.current, { sent: at, received, server: res.data.serverNow });
    setOffset(clockOffset(samples.current));
    apply(seq, res.data);
  }, [apply]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(
      () => {
        if (!document.hidden) void refresh();
      },
      listening ? SIGNAL_FALLBACK_MS : quick ? FAST_POLL_MS : active ? activeMs : idleMs,
    );
    const onShow = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [refresh, active, quick, activeMs, idleMs, listening]);
  useOnSignal(signal, () => void refresh());

  // Fetches again just after the round's next start, end of show or close, so a
  // screen never draws a moment from a view fetched before it.
  const due = view && "session" in view ? wakeAt(view as unknown as LiveView) : null;
  useEffect(() => {
    if (due === null) return;
    const timer = setTimeout(
      () => {
        void refresh();
      },
      Math.max(0, due - (wallNow() + offset)) + WAKE_SLACK_MS,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [due, offset, refresh]);

  // Replaces the view at once with a reply to this device's own action; polls
  // already on their way were built before it, so they're dropped.
  const show = useCallback(
    (next: V) => {
      apply(sent.current, next);
    },
    [apply],
  );
  const serverNow = useCallback(() => wallNow() + offset, [offset]);
  return { view, error, refresh, show, serverNow };
}

/** Re-renders on every animation frame while `on`, for clocks counting down (S11-AC5). */
export function useFrame(on: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const loop = () => {
      setTick((t) => t + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [on]);
}

/**
 * True for `ms` from when it's given, then false: the host's Next waits out
 * the round's 3-2-1 so a double tap can't close it (QA, 2026-11-25).
 */
export function useHeld(ms: number | null): boolean {
  const [doneFor, setDoneFor] = useState<number | null>(null);
  useEffect(() => {
    if (ms === null || ms <= 0) return;
    const t = setTimeout(() => {
      setDoneFor(ms);
    }, ms);
    return () => {
      clearTimeout(t);
    };
  }, [ms]);
  return ms !== null && ms > 0 && doneFor !== ms;
}
