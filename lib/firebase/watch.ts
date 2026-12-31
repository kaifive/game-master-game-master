import { onValue, ref } from "firebase/database";
import { firebaseClient } from "./client";
import { readPublicConfig } from "./config";
import type { SignalHandlers, SignalTopic } from "@/lib/live";
import { rtdb } from "./paths";

/** How long a screen waits for a connection before it gives up and polls (ADR-055). */
export const CONNECT_WAIT_MS = 5000;

/**
 * Listens to an event's signal for a topic (ADR-055). `onValue` gets the
 * counter each time it changes (0 before the first bump); `onDown` says the
 * screen can't rely on it, so it should poll: no Firebase config (local runs,
 * end-to-end tests), the rule not published (permission denied), or no
 * connection within CONNECT_WAIT_MS (the free plan's connections are taken)
 * or after one drops. Returns the way to stop listening.
 */
export function watchFirebaseSignal(
  slug: string,
  topic: SignalTopic,
  { onValue: onCount, onDown }: SignalHandlers,
): () => void {
  try {
    readPublicConfig();
  } catch {
    onDown();
    return () => undefined;
  }
  const { rtdb: db } = firebaseClient();
  let connected = false;
  let denied = false;
  let count: number | null = null;
  const report = () => {
    if (connected && !denied && count !== null) onCount(count);
    else onDown();
  };
  const wait = setTimeout(() => {
    if (!connected) onDown();
  }, CONNECT_WAIT_MS);
  const stopConnected = onValue(ref(db, ".info/connected"), (snap) => {
    connected = snap.val() === true;
    if (connected || count !== null) report();
  });
  const stopSignal = onValue(
    ref(db, rtdb.signal(slug, topic)),
    (snap) => {
      const raw: unknown = snap.val();
      count = typeof raw === "number" ? raw : 0;
      report();
    },
    () => {
      denied = true;
      onDown();
    },
  );
  return () => {
    clearTimeout(wait);
    stopConnected();
    stopSignal();
  };
}
