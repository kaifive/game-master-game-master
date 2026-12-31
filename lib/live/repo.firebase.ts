import "server-only";
import { firebaseAdmin, type FirebaseAdmin } from "@/lib/firebase/admin";
import { rtdb } from "@/lib/firebase/paths";
import { bumpSignal } from "@/lib/firebase/signals";
import { EMPTY_LIVE, normalizeLive, type LiveRepo, type LiveState } from "./repo";

const parse = (raw: unknown): LiveState => {
  if (typeof raw !== "string") return EMPTY_LIVE;
  try {
    return normalizeLive(JSON.parse(raw));
  } catch {
    return EMPTY_LIVE;
  }
};

/** Live state in the Realtime Database at live/{slug}, one JSON value, changed in transactions. */
export class FirebaseLiveRepo implements LiveRepo {
  constructor(private readonly admin: FirebaseAdmin) {}

  async read(slug: string) {
    return parse((await this.admin.rtdb.ref(rtdb.live(slug)).get()).val());
  }

  async update(slug: string, change: (current: LiveState) => LiveState | null) {
    // Whether the last run of the change (the one that committed) changed anything.
    const last = { changed: false };
    const result = await this.admin.rtdb.ref(rtdb.live(slug)).transaction((raw: unknown) => {
      const next = change(parse(raw));
      const written = next ? JSON.stringify(next) : null;
      last.changed = written !== null && written !== raw;
      // No change: hand back what we were given rather than aborting. The first
      // run often sees an empty local cache; aborting there would never see the
      // server's value, while an unchanged write makes the database retry with it.
      return written ?? raw;
    });
    if (last.changed) await bumpSignal(this.admin, slug, "live");
    return parse(result.snapshot.val());
  }

  async clear(slug: string) {
    await this.admin.rtdb.ref(rtdb.live(slug)).remove();
    await bumpSignal(this.admin, slug, "live");
  }
}

export const firebaseLive = () => new FirebaseLiveRepo(firebaseAdmin());
