import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { get, ref, set } from "firebase/database";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { firebaseAdmin } from "@/lib/firebase/admin";
import { rtdb } from "@/lib/firebase/paths";
import { FirebaseLiveRepo } from "@/lib/live/repo.firebase";
import { FirebaseBoardRepo } from "@/lib/points/repo.firebase";
import { FirebaseTeamSummaryRepo } from "@/lib/teams/repo.firebase";

// The "something changed" signals (ADR-055): anyone can listen, only the server writes.
const SLUG = "holiday-2026";
let env: RulesTestEnvironment;
const admin = () => firebaseAdmin();
const signal = async (topic: "live" | "board" | "teams") =>
  ((await admin().rtdb.ref(rtdb.signal(SLUG, topic)).get()).val() as number | null) ?? 0;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-game-master",
    database: { rules: readFileSync("firebase/database.rules.json", "utf8") },
  });
});

beforeEach(async () => {
  await env.clearDatabase();
});

afterAll(async () => {
  admin().rtdb.goOffline();
  await env.cleanup();
});

describe("signals (ADR-055)", () => {
  test("S11-AC11: anyone can read an event's signals, signed in or not; nobody can write them", async () => {
    await admin().rtdb.ref(rtdb.signal(SLUG, "live")).set(3);
    const out = env.unauthenticatedContext().database();
    await assertSucceeds(get(ref(out, `signals/${SLUG}/live`)));
    const phone = env.authenticatedContext("device-1").database();
    await assertSucceeds(get(ref(phone, `signals/${SLUG}`)));
    await assertFails(set(ref(phone, `signals/${SLUG}/live`), 99));
    await assertFails(set(ref(out, `signals/${SLUG}/board`), 1));
    // Only signals open up: the live state itself stays closed.
    await assertFails(get(ref(phone, `live/${SLUG}`)));
  });

  test("S11-AC11: the server bumps live when the live state changes, board on a leaderboard write, teams on the summary", async () => {
    const live = new FirebaseLiveRepo(admin());
    const before = await signal("live");
    await live.update(SLUG, (s) => ({ ...s, screen: "leaderboard" }));
    expect(await signal("live")).toBe(before + 1);
    // No change, no bump.
    await live.update(SLUG, () => null);
    expect(await signal("live")).toBe(before + 1);

    const board = new FirebaseBoardRepo(admin());
    const b = await signal("board");
    await board.upsert(SLUG, { id: "p1", nickname: "Mai", teamId: null, points: 10 });
    expect(await signal("board")).toBeGreaterThan(b);

    const teams = new FirebaseTeamSummaryRepo(admin());
    const t = await signal("teams");
    await teams.write(SLUG, {
      phase: "individual",
      maxTeamSize: 4,
      teams: [],
      board: { phones: true, tv: true },
    });
    expect(await signal("teams")).toBe(t + 1);
  });
});
