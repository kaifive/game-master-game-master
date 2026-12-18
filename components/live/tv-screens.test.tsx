import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import { AdminRoot } from "@/components/theme";
import type { AdminLiveView } from "@/lib/live";
import { TvNow, TvScreens } from "./live-controls";

const base = {
  active: false,
  serverNow: 0,
  screen: "leaderboard",
  raffle: {
    status: "idle",
    drawId: null,
    landsAt: null,
    winner: null,
    names: [],
    people: 0,
    tickets: 0,
  },
  earned: [],
  games: [],
  played: [],
  finished: [],
  next: null,
  nextInMs: null,
  host: null,
} as unknown as AdminLiveView;
const playing = {
  ...base,
  screen: "showdown",
  active: true,
  session: { step: "play", round: 1, rounds: 3, title: "Tap Off", type: "tap" },
} as unknown as AdminLiveView;

const FOLDER = "https://drive.google.com/drive/folders/F1";
const photos = (n: number) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        Response.json({
          photos: Array.from({ length: n }, (_, i) => ({ id: `p${String(i)}`, src: "x" })),
          folder: true,
        }),
      ),
    ),
  );
const show = (view: AdminLiveView, act = vi.fn(), photosUrl: string | null = FOLDER) =>
  render(
    <AdminRoot>
      <TvScreens slug="holiday-2026" view={view} act={act} busy={false} photosUrl={photosUrl} />
    </AdminRoot>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Controls' TV section (spec 35)", () => {
  test("S35-AC1 S35-AC14: a card per screen, the current one marked, and tapping a card switches the TV to it", async () => {
    photos(3);
    const act = vi.fn();
    show({ ...base, screen: "raffle" }, act);
    const tiles = within(screen.getByRole("list", { name: "TV screens" })).getAllByRole("listitem");
    expect(tiles.map((t) => t.getAttribute("aria-label"))).toEqual([
      "Slideshow",
      "Leaderboard",
      "Showdown",
      "Raffle",
    ]);
    const raffle = screen.getByRole("listitem", { name: "Raffle" });
    expect(raffle).toHaveAttribute("aria-current", "true");
    expect(raffle).toHaveTextContent("On the TV");
    expect(within(raffle).queryByRole("button")).toBeNull();
    const slides = within(screen.getByRole("listitem", { name: "Slideshow" }));
    // The card's own face is the button: its name and what it shows.
    const card = slides.getByRole("button", { name: "Show the slideshow on the TV" });
    expect(card).toHaveTextContent("Slideshow");
    expect(card).toHaveTextContent("Tap to show");
    await userEvent.setup().click(card);
    expect(act).toHaveBeenCalledWith({ action: "screen", screen: "slideshow" });
  });

  test("S35-AC2: mid-round the TV can't leave the showdown", () => {
    photos(0);
    show(playing);
    for (const name of ["leaderboard", "slideshow", "raffle"])
      expect(screen.getByRole("button", { name: `Show the ${name} on the TV` })).toBeDisabled();
    expect(screen.getAllByText("After this round")).toHaveLength(3);
  });

  test("S35-AC3: the slideshow tile counts the photos and opens the folder in a new tab; showdown and raffle link to their sections", async () => {
    photos(12);
    show(base);
    const slides = screen.getByRole("listitem", { name: "Slideshow" });
    expect(await within(slides).findByText("12 photos")).toBeInTheDocument();
    const folder = within(slides).getByRole("link", { name: /Open the folder/ });
    expect(folder).toHaveAttribute("href", FOLDER);
    expect(folder).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "Run a showdown" })).toHaveAttribute(
      "href",
      "/admin/holiday-2026/showdowns",
    );
    expect(screen.getByRole("link", { name: "Draw the raffle" })).toHaveAttribute(
      "href",
      "/admin/holiday-2026/raffle",
    );
  });

  test("S35-AC3: with no folder in the event file the slideshow can't be shown", () => {
    photos(0);
    show(base, vi.fn(), null);
    expect(screen.getByText("No photo folder in the event file.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show the slideshow on the TV" })).toBeDisabled();
  });

  test("S35-AC3: the dashboard's On the TV line links to the TV section", () => {
    render(
      <AdminRoot>
        <TvNow view={{ ...base, screen: "slideshow" }} href="/admin/holiday-2026/tv" />
      </AdminRoot>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("On the TV: Slideshow");
    expect(screen.getByRole("link", { name: "Change" })).toHaveAttribute(
      "href",
      "/admin/holiday-2026/tv",
    );
  });
});
