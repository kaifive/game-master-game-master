import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { AdminRoot } from "@/components/theme";
import { shareLinks } from "@/lib/admin";
import { LinkCard } from "./link-card";

const links = shareLinks("https://party.app", "holiday-2026", "WUSH7");
const by = (id: string) => links.find((l) => l.id === id)!;

describe("link cards (spec 33)", () => {
  test("S33-AC3 S33-AC6: Open goes to a new tab, Copy copies, and QR shows a big code with the address and party code", async () => {
    const write = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText: write } });
    render(
      <AdminRoot>
        <LinkCard link={by("checkin")} />
        <LinkCard link={by("tv")} />
      </AdminRoot>,
    );
    const opens = screen.getAllByRole("link", { name: "Open ↗" });
    expect(opens[1]).toHaveAttribute("href", "https://party.app/holiday-2026/display");
    for (const o of opens) expect(o).toHaveAttribute("target", "_blank");
    fireEvent.click(screen.getAllByRole("button", { name: "Copy" })[0] as HTMLElement);
    expect(write).toHaveBeenCalledWith("https://party.app/holiday-2026/checkin");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getAllByRole("button", { name: "QR" })[0] as HTMLElement);
    const dialog = within(screen.getByRole("dialog", { name: /Check-in .* QR code/ }));
    expect(
      dialog.getByRole("img", { name: "QR code for party.app/holiday-2026/checkin" }),
    ).toBeInTheDocument();
    expect(dialog.getByText("Party code: WUSH7")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("S33-AC3: the four links are Join, TV, Check-in and Leaderboard", () => {
    expect(links.map((l) => [l.id, l.url])).toEqual([
      ["join", "https://party.app/join/WUSH7"],
      ["tv", "https://party.app/holiday-2026/display"],
      ["checkin", "https://party.app/holiday-2026/checkin"],
      ["leaderboard", "https://party.app/holiday-2026/leaderboard"],
    ]);
  });

  test("S35-AC15: with a photo form, a fifth link sends guests to it, with its QR code", () => {
    const form = "https://docs.google.com/forms/d/abc/viewform";
    const withForm = shareLinks("https://party.app", "holiday-2026", "WUSH7", form);
    const photos = withForm.find((l) => l.id === "photos")!;
    expect(withForm).toHaveLength(5);
    expect(photos.url).toBe(form);
    render(
      <AdminRoot>
        <LinkCard link={photos} />
      </AdminRoot>,
    );
    fireEvent.click(screen.getByRole("button", { name: "QR" }));
    expect(
      within(screen.getByRole("dialog", { name: /Send a photo .* QR code/ })).getByRole("img", {
        name: "QR code for docs.google.com/forms/d/abc/viewform",
      }),
    ).toBeInTheDocument();
  });
});
