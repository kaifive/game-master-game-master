"use client";

import { useEffect, useState } from "react";
import { watchSignal, type SignalTopic } from "@/lib/live";

/**
 * The event's signal for a topic (ADR-055): its counter while this screen is
 * listening, or null when it can't, so the screen polls as before. Pass the
 * result as `signal` to useLive or usePoll.
 */
export function useSignal(slug: string | null | undefined, topic: SignalTopic): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!slug) return;
    return watchSignal(slug, topic, {
      onValue: setCount,
      onDown: () => {
        setCount(null);
      },
    });
  }, [slug, topic]);
  return slug ? count : null;
}
