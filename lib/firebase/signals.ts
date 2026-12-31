import "server-only";
import { ServerValue } from "firebase-admin/database";
import type { FirebaseAdmin } from "./admin";
import type { SignalTopic } from "@/lib/live";
import { rtdb } from "./paths";

/**
 * Tells every listening screen that a topic changed (ADR-055): one counter
 * per event and topic, bumped atomically. A failed bump only costs speed (the
 * screens' fallback poll catches up), so it never fails the write it follows.
 */
export async function bumpSignal(admin: FirebaseAdmin, slug: string, topic: SignalTopic) {
  try {
    await admin.rtdb.ref(rtdb.signal(slug, topic)).set(ServerValue.increment(1));
  } catch (err) {
    console.warn(`Couldn't bump the ${topic} signal for ${slug}`, err);
  }
}
