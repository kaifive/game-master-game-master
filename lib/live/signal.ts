/**
 * The pushed "something changed" signals (ADR-055): what a screen can listen
 * for, and the way to listen. Firebase loads only when a screen first listens,
 * as the device token does (lib/players/client.ts).
 */
export const SIGNAL_TOPICS = ["live", "board", "teams"] as const;
export type SignalTopic = (typeof SIGNAL_TOPICS)[number];

export type SignalHandlers = {
  /** The topic's counter, each time it changes (0 before the first bump). */
  onValue: (count: number) => void;
  /** The screen can't rely on the signal right now, so it should poll. */
  onDown: () => void;
};

/** Listens to an event's signal for a topic; returns the way to stop. */
export function watchSignal(slug: string, topic: SignalTopic, handlers: SignalHandlers) {
  let stop: (() => void) | null = null;
  let stopped = false;
  void import("@/lib/firebase/watch")
    .then(({ watchFirebaseSignal }) => {
      if (!stopped) stop = watchFirebaseSignal(slug, topic, handlers);
    })
    .catch(() => {
      handlers.onDown();
    });
  return () => {
    stopped = true;
    stop?.();
  };
}
