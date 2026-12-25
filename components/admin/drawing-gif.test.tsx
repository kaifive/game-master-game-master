import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { DrawingGif } from "./drawing-gif";

const drawings = ["Mai", "Bao", "Lan"].map((nickname, i) => ({
  id: `d${String(i)}`,
  nickname,
  points: 50 + i,
  url: `https://blob.example/${nickname}.svg`,
}));

describe("the drawings GIF in Controls (S18-AC13)", () => {
  test("S18-AC13: drawings are picked in the order tapped, a second tap takes one out, and Make GIF needs at least 2", async () => {
    const user = userEvent.setup();
    render(<DrawingGif drawings={drawings} />);
    const make = () => screen.getByRole("button", { name: /Make GIF|Pick at least 2/ });
    expect(make()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Lan, 52 points" }));
    await user.click(screen.getByRole("button", { name: "Mai, 50 points" }));
    expect(screen.getByRole("button", { name: "Lan, 52 points, frame 1" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Mai, 50 points, frame 2" })).toBeInTheDocument();
    expect(make()).toHaveTextContent("Make GIF of 2");
    expect(make()).toBeEnabled();
    // Taking Lan out moves Mai up to frame 1.
    await user.click(screen.getByRole("button", { name: "Lan, 52 points, frame 1" }));
    expect(screen.getByRole("button", { name: "Mai, 50 points, frame 1" })).toBeInTheDocument();
    expect(make()).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Pick all" }));
    expect(make()).toHaveTextContent("Make GIF of 3");
  });
});
