import { beforeEach, describe, expect, it, vi } from "vitest";
import { holiday2026 } from "@/content/events/holiday-2026";
import { type Guest } from "./model";
import { MemoryGuestRepo } from "./repo.memory";
import { guestKey } from "./rules";
import { sheetCsvUrl, sheetEnvName, sheetId, syncSheet } from "./sheet";
import { syncGuestSheet, type GuestDeps } from "./service";

const event = holiday2026;
let n = 0;
let deps: GuestDeps;
beforeEach(() => {
  n = 0;
  deps = { guests: new MemoryGuestRepo(), now: () => 1000, id: () => `g${String(++n)}` };
});

const guest = (name: string, family: string | null, over: Partial<Guest> = {}): Guest => ({
  id: `${family ?? ""}-${name}`,
  name,
  family,
  key: guestKey(family, name),
  checkedIn: false,
  checkedInAt: null,
  source: "list",
  extra: 0,
  won: 0,
  allergies: null,
  ...over,
});

describe("the guest list from a Google Sheet (spec 36)", () => {
  it("S36-AC1: a Sheet link or id gives its CSV export address; the link comes from a server environment variable", () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
    expect(sheetId(id)).toBe(id);
    expect(sheetId(`https://docs.google.com/spreadsheets/d/${id}/edit?gid=0#gid=0`)).toBe(id);
    expect(sheetId("https://example.com/nope")).toBeNull();
    expect(sheetCsvUrl(id)).toBe(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv`);
    expect(sheetEnvName("holiday-2026")).toBe("GUEST_SHEET_HOLIDAY_2026");
  });

  it("S36-AC2: adds new rows, keeps matches with their check-in and tickets, takes allergies, and removes list guests gone from the Sheet unless they're checked in", () => {
    const list = {
      guests: [
        guest("Mai", "Tran", { checkedIn: true, checkedInAt: 5, extra: 2 }),
        guest("Bao", "Tran", { allergies: "peanuts" }),
        guest("Lan", "Le"),
        guest("Vy", "Le", { checkedIn: true, checkedInAt: 6 }),
        guest("Walk In", null, { source: "door", checkedIn: true, checkedInAt: 7 }),
        guest("Door No Show", null, { source: "door" }),
      ],
      updatedAt: 1,
    };
    const csv =
      "Family,Name,Allergies\nTran,Mai,\nTran,Bao,none\nTran,Bao,\nNguyen,Khai,tree nuts\n";
    const out = syncSheet(list, csv, 2000, () => "new1");
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const byName = new Map(out.list.guests.map((g) => [g.name, g]));
    expect([...byName.keys()].sort()).toEqual(
      ["Bao", "Door No Show", "Khai", "Mai", "Vy", "Walk In"].sort(),
    );
    // Lan was removed; Vy is checked in, so she stays even though she's gone from the Sheet.
    expect(byName.get("Mai")).toMatchObject({ checkedIn: true, extra: 2, id: "Tran-Mai" });
    expect(byName.get("Bao")?.allergies).toBeNull();
    expect(byName.get("Khai")).toMatchObject({
      id: "new1",
      family: "Nguyen",
      source: "list",
      checkedIn: false,
      allergies: "tree nuts",
    });
    expect(out.list.sheetHash).toBe(out.hash);
    expect(out.list.updatedAt).toBe(2000);
  });

  it("S36-AC4: a Sheet with no Name column, no names, or that isn't CSV changes nothing", () => {
    const list = { guests: [guest("Mai", "Tran")], updatedAt: 1 };
    for (const bad of [
      "",
      "Family,Allergies\nTran,\n",
      "Family,Name,Allergies\n",
      "<!DOCTYPE html><html><body>Sign in</body></html>",
      "Mai\nBao\n",
    ])
      expect(syncSheet(list, bad, 2000, () => "x").ok).toBe(false);
  });

  it("S36-AC3: an unchanged Sheet writes nothing", async () => {
    const csv = "Family,Name\nTran,Mai\n";
    const update = vi.spyOn(deps.guests, "update");
    const read = vi.fn(() => Promise.resolve(csv));
    await syncGuestSheet(deps, event, read);
    expect((await deps.guests.read(event.slug)).guests.map((g) => g.name)).toEqual(["Mai"]);
    const writes = update.mock.calls.length;
    await syncGuestSheet(deps, event, read);
    await syncGuestSheet(deps, event, read);
    expect(update.mock.calls.length).toBe(writes);
  });

  it("S36-AC4: a Sheet that can't be read leaves the list as it is", async () => {
    await syncGuestSheet(deps, event, () => Promise.resolve("Family,Name\nTran,Mai\n"));
    const warn = vi.fn();
    await syncGuestSheet(deps, event, () => Promise.reject(new Error("403")), warn);
    await syncGuestSheet(deps, event, () => Promise.resolve("Family,Name\n"), warn);
    expect((await deps.guests.read(event.slug)).guests.map((g) => g.name)).toEqual(["Mai"]);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
