import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { PackRoot } from "@/components/packs/judges-table/root";
import { holiday2026 } from "@/content/events/holiday-2026";
import {
  adminGuestAction,
  checkinAction,
  guestsView,
  MemoryGuestRepo,
  type CheckinAct,
  type GuestDeps,
} from "@/lib/guests";
import { codeMatches } from "@/lib/players";
import { CheckinPage } from "./checkin";

let deps: GuestDeps;
let n = 0;

/** A stand-in for the guest routes: the join code opens them, as on the server. */
function fakeServer() {
  const reply = (status: number, body: unknown) => Promise.resolve(Response.json(body, { status }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit = {}) => {
      const code = new Headers(init.headers).get("x-checkin-code") ?? undefined;
      if (!codeMatches(code, holiday2026.joinCode))
        return reply(401, { error: "That check-in code isn't right." });
      if (init.method === "POST")
        return reply(
          200,
          await checkinAction(deps, holiday2026, JSON.parse(init.body as string) as CheckinAct),
        );
      return reply(200, await guestsView(deps, holiday2026));
    }),
  );
}

beforeEach(async () => {
  n = 0;
  localStorage.clear();
  deps = { guests: new MemoryGuestRepo(), now: () => 1, id: () => `g${String(++n)}` };
  await adminGuestAction(deps, holiday2026, {
    action: "upload",
    csv: "Nguyen,Khai\nNguyen,Mai\nTran,Bao\n,Lan",
  });
  fakeServer();
});

const show = () =>
  render(
    <PackRoot styleRef={holiday2026.style}>
      <CheckinPage slug={holiday2026.slug} />
    </PackRoot>,
  );

async function openWithCode() {
  return openWithCodeTotal("0 of 4 here");
}

async function openWithCodeTotal(total: string) {
  const user = userEvent.setup();
  show();
  await user.type(await screen.findByLabelText(/Check-in code/), "nope");
  await user.click(screen.getByRole("button", { name: "Open check-in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("That check-in code isn't right.");
  await user.clear(screen.getByLabelText(/Check-in code/));
  await user.type(screen.getByLabelText(/Check-in code/), holiday2026.joinCode.toLowerCase());
  await user.click(screen.getByRole("button", { name: "Open check-in" }));
  await screen.findByText(total);
  return user;
}

describe("the check-in page (spec 32)", () => {
  test("S32-AC5: the party code opens check-in; a wrong one doesn't, and the phone remembers the right one", async () => {
    await openWithCode();
    expect(localStorage.getItem(`gm-checkin-code:${holiday2026.slug}`)).toBe(
      holiday2026.joinCode.toLowerCase(),
    );
  });

  test("S32-AC3: Check in all checks in a family; a tick checks one person out; search finds a family", async () => {
    const user = await openWithCode();
    const nguyen = screen.getByRole("list", { name: "Nguyen" }).parentElement as HTMLElement;
    await user.click(within(nguyen).getByRole("button", { name: "Check in all" }));
    await screen.findByText("2 of 4 here");
    expect(within(nguyen).getByRole("button", { name: "All here" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: /Mai/ }));
    await screen.findByText("1 of 4 here");
    expect(screen.getByRole("checkbox", { name: /Mai/ })).toHaveAttribute("aria-checked", "false");
    await user.type(screen.getByRole("searchbox"), "tra");
    const groups = within(screen.getByRole("list", { name: "Guests" }));
    expect(groups.getByText("Bao")).toBeInTheDocument();
    expect(groups.queryByText("Khai")).toBeNull();
  });

  test("S32-AC4: Add someone adds a checked-in walk-in; a name already there is checked in instead", async () => {
    const user = await openWithCode();
    const form = within(screen.getByRole("form", { name: "Add someone" }));
    await user.type(form.getByLabelText("Name"), "Hoa");
    await user.click(form.getByRole("button", { name: "Add" }));
    await screen.findByText("1 of 5 here");
    expect(screen.getByText("Added at the door")).toBeInTheDocument();
    await user.type(form.getByLabelText("Name"), "bao");
    await user.type(form.getByLabelText("Family (optional)"), "TRAN");
    await user.click(form.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Already on the list: checked in.")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText("2 of 5 here")).toBeInTheDocument();
    });
  });
});

describe("check-in improvements (spec 33)", () => {
  test("S33-AC9: Hide checked in leaves only who's still to come, drops families all here, and is remembered", async () => {
    const user = await openWithCode();
    const nguyen = screen.getByRole("list", { name: "Nguyen" }).parentElement as HTMLElement;
    await user.click(within(nguyen).getByRole("button", { name: "Check in all" }));
    await screen.findByText("2 of 4 here");
    await user.click(screen.getByRole("checkbox", { name: "Hide checked in" }));
    expect(screen.queryByRole("list", { name: "Nguyen" })).toBeNull();
    expect(screen.getByRole("checkbox", { name: /Bao/ })).toBeInTheDocument();
    expect(localStorage.getItem("gm-checkin-hide")).toBe("1");
  });

  test("S33-AC10: search highlights the part of names and families that matched, ignoring case", async () => {
    const user = await openWithCode();
    await user.type(screen.getByRole("searchbox"), "GUY");
    const marks = screen.getAllByText("guy", { selector: "mark" });
    expect(marks.length).toBeGreaterThan(0);
  });

  test("S33-AC11: after a tap the page shows the server's whole list, other helpers' changes too", async () => {
    const user = await openWithCode();
    // Another helper checks Bao in on their phone.
    const bao = (await deps.guests.read(holiday2026.slug)).guests.find((g) => g.name === "Bao");
    await checkinAction(deps, holiday2026, {
      action: "checkIn",
      ids: [bao?.id ?? ""],
      checkedIn: true,
    });
    await user.click(screen.getByRole("checkbox", { name: /Khai/ }));
    await screen.findByText("2 of 4 here");
    expect(screen.getByRole("checkbox", { name: /Bao/ })).toHaveAttribute("aria-checked", "true");
  });
});

describe("allergies at check-in (spec 33)", () => {
  test("S33-AC14: a shared allergy shows once on the family; one person's shows on their row", async () => {
    await adminGuestAction(deps, holiday2026, {
      action: "upload",
      csv: "Family,Name,Allergies\nHoa,Nam,Walnuts\nHoa,Ryan,Walnuts\nTran,Bao,\nTran,Chloe,Tree nuts",
    });
    await openWithCodeTotal("0 of 7 here");
    const hoa = screen.getByRole("list", { name: "Hoa" }).parentElement as HTMLElement;
    expect(within(hoa).getAllByText("Walnuts")).toHaveLength(1);
    expect(
      within(screen.getByRole("list", { name: "Tran" })).getByText("Tree nuts"),
    ).toBeInTheDocument();
  });
});
