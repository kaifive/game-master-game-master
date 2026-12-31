import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { PackRoot } from "@/components/packs/judges-table/root";
import { holiday2026 } from "@/content/events/holiday-2026";
import { HomeCodeEntry } from "@/components/events/home";
import { PreviewLibrary, PreviewPlayer } from "./preview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("game previews on the site (spec 37)", () => {
  test("S37-AC1: the home page links to the games, and the library lists each with its pitch and Play", () => {
    render(
      <PackRoot styleRef={holiday2026.style}>
        <HomeCodeEntry />
        <PreviewLibrary games={[{ id: "t-timer", title: "T-Timer", pitch: "Stop the clock." }]} />
      </PackRoot>,
    );
    expect(screen.getByRole("link", { name: "No code? Try the games" })).toHaveAttribute(
      "href",
      "/games",
    );
    const game = screen.getByRole("link", { name: /T-Timer/ });
    expect(game).toHaveAttribute("href", "/games/t-timer");
    expect(game).toHaveTextContent("Stop the clock.");
    expect(game).toHaveTextContent("Play");
  });

  test("S37-AC3: a preview ends on its score card with Play again (a fresh run) and Back to games", async () => {
    const user = userEvent.setup();
    render(
      <PackRoot styleRef={holiday2026.style}>
        <PreviewPlayer
          id="secret-word"
          type="word"
          title="Secret Word"
          content={{ answers: ["CHEER"], maxGuesses: 3 }}
          instructions={{ title: "How to play", lines: ["Guess the word."] }}
        />
      </PackRoot>,
    );
    await user.click(screen.getByRole("button", { name: "Start" }));
    // Past the 3-2-1, where the game has one.
    await screen.findByRole("button", { name: "Enter" }, { timeout: 5000 });
    for (let i = 0; i < 3; i++) {
      for (const l of ["S", "P", "E", "A", "R"])
        await user.click(screen.getByRole("button", { name: new RegExp(`^${l}(\\b|$)(?!n)`) }));
      await user.click(screen.getByRole("button", { name: "Enter" }));
    }
    const score = await screen.findByRole("region", { name: "Your score" }, { timeout: 5000 });
    expect(score).toHaveTextContent("Your best stays on this device");
    expect(within(score).getByRole("link", { name: "Back to games" })).toHaveAttribute(
      "href",
      "/games",
    );
    await user.click(screen.getByRole("button", { name: "Play again" }));
    expect(screen.queryByRole("region", { name: "Your score" })).toBeNull();
    expect(
      await screen.findByRole("button", { name: "Enter" }, { timeout: 5000 }),
    ).toBeInTheDocument();
  });

  test("S37-AC7 S37-AC8: each game's best stays in this browser, and the library adds them up in the corner too", () => {
    localStorage.setItem("gm-preview-best", JSON.stringify({ "t-timer": 40, trivia: 75 }));
    render(
      <PackRoot styleRef={holiday2026.style}>
        <PreviewLibrary
          games={[
            { id: "t-timer", title: "T-Timer", pitch: "Stop the clock." },
            { id: "trivia", title: "Trivia", pitch: "Questions." },
            { id: "tap-masher", title: "Tap Masher", pitch: "Tap." },
          ]}
        />
      </PackRoot>,
    );
    expect(screen.getByLabelText("Your total")).toHaveTextContent("115");
    expect(screen.getByLabelText("Your total")).toHaveTextContent("of 300");
    expect(screen.getByRole("img", { name: "Your total: 115 points" })).toHaveAttribute(
      "data-total-score",
    );
    expect(screen.getByRole("link", { name: /T-Timer/ })).toHaveTextContent("Best 40");
    expect(screen.getByRole("link", { name: /Tap Masher/ })).not.toHaveTextContent("Best");
    localStorage.removeItem("gm-preview-best");
  });
});
