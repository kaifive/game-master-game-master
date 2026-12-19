import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { holiday2026 } from "@/content/events/holiday-2026";
import {
  adminGuestAction,
  checkinAction,
  guestsView,
  MemoryGuestRepo,
  type CheckinAct,
  type GuestAdminAct,
  type GuestDeps,
} from "@/lib/guests";
import { AdminRoot } from "@/components/theme";
import { GuestsCard } from "./guests-card";

let deps: GuestDeps;
let n = 0;

beforeEach(() => {
  n = 0;
  deps = { guests: new MemoryGuestRepo(), now: () => 1, id: () => `g${String(++n)}` };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const body = init.body ? (JSON.parse(init.body as string) as unknown) : null;
      const data = url.includes("/api/admin/")
        ? await adminGuestAction(deps, holiday2026, body as GuestAdminAct)
        : body
          ? await checkinAction(deps, holiday2026, body as CheckinAct)
          : await guestsView(deps, holiday2026);
      return Response.json(data);
    }),
  );
});

describe("Controls' Guests card (spec 32)", () => {
  test("S32-AC2 S32-AC7: uploading shows what was added; a + gives a checked-in guest another ticket", async () => {
    const user = userEvent.setup();
    render(
      <AdminRoot>
        <GuestsCard slug={holiday2026.slug} />
      </AdminRoot>,
    );
    const file = new File(["Family,Name\nNguyen,Khai\nNguyen,Mai"], "rsvp.csv", {
      type: "text/csv",
    });
    await user.upload(await screen.findByLabelText(/Upload the RSVP list/), file);
    expect(
      await screen.findByText(/Added 2, already there 0, not in this file 0\./),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /Khai/ }));
    const tickets = within(await screen.findByLabelText("Khai's tickets"));
    expect(await tickets.findByText("1 ticket")).toBeInTheDocument();
    await user.click(tickets.getByRole("button", { name: "One more ticket" }));
    expect(await tickets.findByText("2 tickets")).toBeInTheDocument();
    expect(screen.getByText("In the raffle: 1 person, 2 tickets")).toBeInTheDocument();
  });
});

describe("Controls' Check-in section (spec 33)", () => {
  test("S33-AC12 S33-AC9: the host adds a guest there, and can hide who's checked in", async () => {
    const user = userEvent.setup();
    render(
      <AdminRoot>
        <GuestsCard slug={holiday2026.slug} />
      </AdminRoot>,
    );
    const form = within(await screen.findByRole("form", { name: "Add someone" }));
    await user.type(form.getByLabelText("Name"), "Walk In");
    await user.click(form.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("checkbox", { name: /Walk In/ })).toBeChecked();
    await user.type(form.getByLabelText("Name"), "Not Yet");
    await user.click(form.getByRole("button", { name: "Add" }));
    await screen.findByRole("checkbox", { name: /Not Yet/ });
    await user.click(screen.getByRole("checkbox", { name: /Not Yet/ }));
    await user.click(screen.getByRole("switch", { name: "Hide checked in" }));
    expect(screen.queryByRole("checkbox", { name: /Walk In/ })).toBeNull();
    expect(await screen.findByRole("checkbox", { name: /Not Yet/ })).not.toBeChecked();
  });
});

describe("Controls' Guests card with a guest Sheet (spec 36)", () => {
  const sheet = "https://docs.google.com/spreadsheets/d/abc123/edit";

  test("S36-AC6: with a Sheet the card links to it and has no upload", async () => {
    render(
      <AdminRoot>
        <GuestsCard slug={holiday2026.slug} sheetUrl={sheet} />
      </AdminRoot>,
    );
    const open = await screen.findByRole("link", { name: /Open the Sheet/ });
    expect(open).toHaveAttribute("href", sheet);
    expect(open).toHaveAttribute("target", "_blank");
    expect(screen.getByText("Changes show here within a minute.")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Upload the RSVP list/)).not.toBeInTheDocument();
  });

  test("S36-AC6: without a Sheet the card keeps the upload", async () => {
    render(
      <AdminRoot>
        <GuestsCard slug={holiday2026.slug} />
      </AdminRoot>,
    );
    expect(await screen.findByLabelText(/Upload the RSVP list/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open the Sheet/ })).not.toBeInTheDocument();
  });

  test("S33-AC22: a guest's allergies show as just the ⚠️, with the words on hover or a tap", async () => {
    const user = userEvent.setup();
    render(
      <AdminRoot>
        <GuestsCard slug={holiday2026.slug} />
      </AdminRoot>,
    );
    const file = new File(["Family,Name,Allergies\nHoa,Nam,Walnuts"], "rsvp.csv", {
      type: "text/csv",
    });
    await user.upload(await screen.findByLabelText(/Upload the RSVP list/), file);
    const badge = await screen.findByRole("button", { name: "Allergies: Walnuts" });
    expect(badge).toHaveAttribute("title", "Allergies: Walnuts");
    expect(badge).toHaveTextContent(/^\u26A0\uFE0F$/);
    expect(screen.queryByText("Walnuts")).toBeNull();
    await user.click(badge);
    expect(badge).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Walnuts")).toBeVisible();
    expect(screen.getByRole("checkbox", { name: /Nam/ })).not.toBeChecked();
    await user.click(badge);
    expect(screen.queryByText("Walnuts")).toBeNull();
  });
});
