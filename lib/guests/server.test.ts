import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as adminPost } from "@/app/api/admin/events/[slug]/guests/route";
import { GET, POST } from "@/app/api/events/[slug]/guests/route";
import { holiday2026 } from "@/content/events/holiday-2026";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));

// A fresh in-memory guest store per test; Google is never really asked.
beforeEach(() => {
  delete (globalThis as { __gmMemoryGuests?: unknown }).__gmMemoryGuests;
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.reject(new Error("offline"))),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const ctx = { params: Promise.resolve({ slug: holiday2026.slug }) };
const url = `http://x/api/events/${holiday2026.slug}/guests`;
const req = (code: string | null, body?: unknown) =>
  new Request(url, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      ...(code === null ? {} : { "x-checkin-code": code }),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

describe("check-in routes (spec 32)", () => {
  it("S32-AC5: the event's join code opens check-in; a wrong code doesn't; upload and tickets need the admin", async () => {
    const code = holiday2026.joinCode.toLowerCase();
    expect((await GET(req(code), ctx)).status).toBe(200);
    expect((await GET(req("NOPE"), ctx)).status).toBe(401);
    expect((await GET(req(null), ctx)).status).toBe(401);
    const added = await POST(req(code, { action: "add", name: "Walk In" }), ctx);
    expect(added.status).toBe(200);
    expect(((await added.json()) as { here: number }).here).toBeGreaterThan(0);
    const upload = new Request(`http://x/api/admin/events/${holiday2026.slug}/guests`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-checkin-code": code },
      body: JSON.stringify({ action: "upload", csv: "Khai" }),
    });
    expect((await adminPost(upload, ctx)).status).toBe(401);
  });
});

type Listed = { total: number; guests: { id: string; name: string; checkedIn: boolean }[] };
const csv = (text: string) =>
  Promise.resolve(new Response(text, { headers: { "content-type": "text/csv; charset=utf-8" } }));

describe("guest list from a Sheet (spec 36)", () => {
  const code = holiday2026.joinCode;
  // The Sheet comes from the server's environment, never the event file (ADR-052).
  beforeEach(() => {
    vi.stubEnv(
      "GUEST_SHEET_HOLIDAY_2026",
      "https://docs.google.com/spreadsheets/d/1TestSheetIdForTheGuestList000000/edit",
    );
  });

  it("S36-AC5: loading the guest list merges the event's Sheet first, read through Next's one-minute cache", async () => {
    const fetch = vi.fn(() => csv("Family,Name,Allergies\nNguyen,Khai,Peanuts\n,Mai,\n"));
    vi.stubGlobal("fetch", fetch);
    const res = await GET(req(code), ctx);
    const view = (await res.json()) as Listed;
    expect(view.guests.map((g) => g.name).sort()).toEqual(["Khai", "Mai"]);
    expect(fetch).toHaveBeenCalledWith(
      "https://docs.google.com/spreadsheets/d/1TestSheetIdForTheGuestList000000/export?format=csv",
      expect.objectContaining({ next: { revalidate: 60 } }),
    );
    // Mai leaves the Sheet after Khai checks in: Mai goes, Khai stays.
    await POST(
      req(code, {
        action: "checkIn",
        ids: [view.guests.find((g) => g.name === "Khai")!.id],
        checkedIn: true,
      }),
      ctx,
    );
    fetch.mockImplementation(() => csv("Family,Name\nNguyen,Khai\n"));
    const after = (await (await GET(req(code), ctx)).json()) as Listed;
    expect(after.guests.map((g) => g.name)).toEqual(["Khai"]);
  });

  it("S36-AC5: a Sheet that can't be read leaves the list as it was", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => csv("Family,Name\nNguyen,Khai\n")),
    );
    await GET(req(code), ctx);
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response("<html>Sign in</html>", { headers: { "content-type": "text/html" } }),
        ),
      ),
    );
    const res = await GET(req(code), ctx);
    expect(res.status).toBe(200);
    expect(((await res.json()) as Listed).guests.map((g) => g.name)).toEqual(["Khai"]);
  });

  it("S36-AC1: without the environment variable the event file's Sheet is read; GM_GUEST_SHEET=off reads none", async () => {
    vi.unstubAllEnvs();
    const fetch = vi.fn(() => csv("Family,Name\nNguyen,Khai\n"));
    vi.stubGlobal("fetch", fetch);
    await GET(req(code), ctx);
    expect(fetch).toHaveBeenCalledWith(
      `https://docs.google.com/spreadsheets/d/${String(holiday2026.guestSheet?.split("/d/")[1]?.split("/")[0])}/export?format=csv`,
      expect.anything(),
    );
    fetch.mockClear();
    vi.stubEnv("GM_GUEST_SHEET", "off");
    await GET(req(code), ctx);
    expect(fetch).not.toHaveBeenCalled();
  });
});
