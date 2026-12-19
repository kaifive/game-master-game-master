import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { AdminRoot } from "@/components/theme";
import { SECTIONS } from "@/lib/admin";
import { AdminShell } from "./shell";

const nav = vi.hoisted(() => ({ path: "/admin/holiday-2026/raffle" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path }));

const show = () =>
  render(
    <AdminRoot>
      <AdminShell slug="holiday-2026" name="Nova Wushu Holiday Party">
        <p>Section body</p>
      </AdminShell>
    </AdminRoot>,
  );

describe("Controls' sections (spec 33)", () => {
  test("S33-AC1 S35-AC1: the sections, TV second, link to their own pages, in order, with the current one marked", () => {
    show();
    const sidebar = within(
      screen.getAllByRole("navigation", { name: "Sections" })[0] as HTMLElement,
    );
    const links = sidebar.getAllByRole("link").slice(0, -1);
    expect(links.map((l) => l.textContent)).toEqual(SECTIONS.map((s) => s.label));
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/admin/holiday-2026",
      "/admin/holiday-2026/tv",
      "/admin/holiday-2026/checkin",
      "/admin/holiday-2026/players",
      "/admin/holiday-2026/games",
      "/admin/holiday-2026/teams",
      "/admin/holiday-2026/showdowns",
      "/admin/holiday-2026/raffle",
      "/admin/holiday-2026/end",
    ]);
    expect(sidebar.getByRole("link", { name: "Raffle" })).toHaveAttribute("aria-current", "page");
    expect(sidebar.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });

  test("S33-AC19: the event's name heads the menu, ruled off from the sections, and All events is last", () => {
    show();
    const sidebar = screen.getAllByRole("navigation", { name: "Sections" })[0] as HTMLElement;
    const links = within(sidebar).getAllByRole("link");
    expect(links.at(-1)).toHaveTextContent("All events");
    expect(links.at(-1)).toHaveAttribute("href", "/admin");
    const heading = within(sidebar).getByRole("heading", { name: "Nova Wushu Holiday Party" });
    expect(heading.className).toMatch(/border-b/);
    expect(
      heading.compareDocumentPosition(within(sidebar).getByRole("link", { name: "Dashboard" })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test("S33-AC2: on a phone the menu button opens the sections as a drawer, which closes on a pick, a tap outside or Escape", () => {
    show();
    expect(screen.queryByRole("dialog", { name: "Sections" })).toBeNull();
    const menu = screen.getByRole("button", { name: "Menu" });
    fireEvent.click(menu);
    const drawer = screen.getByRole("dialog", { name: "Sections" });
    fireEvent.click(within(drawer).getByRole("link", { name: "Check-in" }));
    expect(screen.queryByRole("dialog", { name: "Sections" })).toBeNull();
    fireEvent.click(menu);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Sections" })).toBeNull();
    fireEvent.click(menu);
    const backdrop = screen.getByRole("dialog", { name: "Sections" }).parentElement as HTMLElement;
    fireEvent.click(backdrop);
    expect(screen.queryByRole("dialog", { name: "Sections" })).toBeNull();
    // The phone bar names the section you're on.
    expect(screen.getByText("Raffle", { selector: "header span" })).toBeInTheDocument();
  });
});
