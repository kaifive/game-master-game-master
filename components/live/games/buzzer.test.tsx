import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { PackRoot } from "@/components/packs/judges-table/root";
import { holiday2026 } from "@/content/events/holiday-2026";
import { showdownFor } from "@/lib/live";
import { LIVE_RENDERERS } from "../renderers";
import { NEXT_QUESTION_MS } from "./buzzer";
import { cap, HOST, round, show, T0, tv } from "./showdown-kit.test.helpers";

const content = {
  questions: [{ id: "q1", prompt: "What is the straight sword called?", answer: "Jian" }],
};
const quiz = (moves: [string, unknown, number][] = []) => round("buzzer", moves, null, content);
const OPEN = T0 + 1000;

function host(state: unknown, now: number) {
  const game = showdownFor("buzzer");
  const Host = LIVE_RENDERERS.buzzer?.Host;
  if (!game?.hostView || !Host) throw new Error("buzzer");
  const r = quiz();
  const act = vi.fn();
  render(
    <PackRoot styleRef={holiday2026.style}>
      <Host
        view={r.view(tv, now)}
        host={game.hostView(state, game.content.parse(content), {
          now,
          teams: ["t1", "t2", "t3"],
        })}
        act={act}
        busy={false}
      />
    </PackRoot>,
  );
  return act;
}

describe("the buzzer round on the phone, the TV and Controls (spec 12)", () => {
  test("S12-AC1: the buzzer is red and locked until the host opens it, then green; the TV says the same", () => {
    const r = quiz();
    show("buzzer", r.view(cap("t1"), T0 + 500), T0 + 500);
    expect(screen.getByRole("button", { name: "Wait for green" })).toHaveTextContent("Wait…");
    cleanup();
    show("buzzer", r.view(tv, T0 + 500), T0 + 500, "tv");
    expect(screen.getByText("What is the straight sword called?")).toBeInTheDocument();
    expect(screen.getByText("Wait…")).toBeInTheDocument();
    cleanup();
    const open = quiz([[HOST, "open", OPEN]]);
    const send = show("buzzer", open.view(cap("t2"), OPEN + 100), OPEN + 100);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Buzz" }));
    expect(send).toHaveBeenCalledWith({ at: OPEN + 100 });
    cleanup();
    show("buzzer", open.view(tv, OPEN + 100), OPEN + 100, "tv");
    expect(screen.getByText("Buzz now!")).toBeInTheDocument();
  });

  test("S12-AC1: the next question cross-fades in over the last one on the TV, never an empty screen", () => {
    vi.useFakeTimers();
    const Tv = LIVE_RENDERERS.buzzer?.Tv;
    if (!Tv) throw new Error("buzzer");
    const first = quiz().view(tv, T0 + 500);
    const second = {
      ...first,
      game: { ...(first.game as object), index: 2, prompt: "What is the broadsword called?" },
    };
    const at = (v: typeof first) => (
      <PackRoot styleRef={holiday2026.style}>
        <Tv view={v} game={v.game} serverNow={() => T0 + 500} revealed={false} />
      </PackRoot>
    );
    const { rerender, container } = render(at(first));
    rerender(at(second));
    // Both on screen for the fade: the new one live, the old one hidden from screen readers.
    expect(screen.getByText("What is the broadsword called?")).toBeInTheDocument();
    expect(
      screen.getByText("What is the straight sword called?").closest("[aria-hidden]"),
    ).not.toBeNull();
    expect(container.querySelector("[data-question='2']")).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(NEXT_QUESTION_MS);
    });
    expect(screen.queryByText("What is the straight sword called?")).toBeNull();
    vi.useRealTimers();
  });

  test("S12-AC7: pressing while red sends the press and says Too early!", () => {
    const send = show("buzzer", quiz().view(cap("t1"), T0 + 500), T0 + 500);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Wait for green" }));
    expect(send).toHaveBeenCalledWith({ at: T0 + 500 });
    expect(screen.getByText("Too early!")).toBeInTheDocument();
    // Opened within the lockout: still locked on this phone.
    const r = quiz([
      ["t1", { at: OPEN - 100 }, OPEN - 50],
      [HOST, "open", OPEN],
    ]);
    show("buzzer", r.view(cap("t1"), OPEN + 50), OPEN + 50);
    expect(screen.getByRole("button", { name: "Too early, wait a moment" })).toBeInTheDocument();
  });

  test("S12-AC2: the TV shows who's up big and the order; each captain sees their place", () => {
    const r = quiz([
      [HOST, "open", OPEN],
      ["t2", { at: OPEN + 300 }, OPEN + 350],
      ["t1", { at: OPEN + 420 }, OPEN + 450],
    ]);
    show("buzzer", r.view(tv, OPEN + 500), OPEN + 500, "tv");
    expect(screen.getByText("Blues!")).toBeInTheDocument();
    const order = screen.getByRole("list", { name: "Buzz order" });
    expect(
      within(order)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([expect.stringContaining("Blues+0.30 s"), expect.stringContaining("Reds+0.42 s")]);
    show("buzzer", r.view(cap("t1"), OPEN + 500), OPEN + 500);
    expect(screen.getByText("You're 2nd!")).toBeInTheDocument();
  });

  test("S12-AC3 S12-AC4: Controls shows the answer and Right and Wrong for the team that's up; the TV shows the answer once it's right", async () => {
    const user = userEvent.setup();
    const r = quiz([
      [HOST, "open", OPEN],
      ["t2", { at: OPEN + 300 }, OPEN + 350],
      ["t1", { at: OPEN + 420 }, OPEN + 450],
    ]);
    show("buzzer", r.view(tv, OPEN + 500), OPEN + 500, "tv");
    expect(screen.queryByText("Jian")).toBeNull();
    cleanup();
    const act = host(r.state, OPEN + 500);
    expect(screen.getByText("Jian")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Wrong" }));
    expect(act).toHaveBeenCalledWith({ action: "host", act: { act: "wrong", team: "t2" } });
    await user.click(screen.getByRole("button", { name: "Right" }));
    expect(act).toHaveBeenCalledWith({ action: "host", act: { act: "right", team: "t2" } });
    cleanup();
    const right = quiz([
      [HOST, "open", OPEN],
      ["t2", { at: OPEN + 300 }, OPEN + 350],
      [HOST, "right", OPEN + 2000],
    ]);
    show("buzzer", right.view(tv, OPEN + 2100), OPEN + 2100, "tv");
    expect(screen.getByText("Jian")).toBeInTheDocument();
    expect(screen.getByText("Blues")).toBeInTheDocument();
    cleanup();
    // Controls says the points land on Next, so the host isn't left wondering.
    host(right.state, OPEN + 2100);
    expect(screen.getByText(/^\+\d+ to Blues on Next$/)).toBeInTheDocument();
  });

  test("S12-AC5: Controls offers Open buzzers, then Reopen and Undo when they apply", async () => {
    const user = userEvent.setup();
    const act = host(quiz().state, T0 + 500);
    await user.click(screen.getByRole("button", { name: "Open buzzers" }));
    expect(act).toHaveBeenCalledWith({ action: "host", act: "open" });
    // Every step is always there, greyed out until it applies.
    expect(screen.getByRole("button", { name: "Reopen buzzers" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    cleanup();
    const missed = quiz([
      [HOST, "open", OPEN],
      ["t2", { at: OPEN + 300 }, OPEN + 350],
      [HOST, "wrong", OPEN + 2000],
    ]);
    const again = host(missed.state, OPEN + 2100);
    await user.click(screen.getByRole("button", { name: "Reopen buzzers" }));
    expect(again).toHaveBeenCalledWith({ action: "host", act: "reopen" });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(again).toHaveBeenCalledWith({ action: "host", act: "undo" });
  });

  test("S12-AC11: Controls' panel keeps its shape as buzzes come in: a row per team from the start, Right and Wrong in one place", () => {
    const open = quiz([[HOST, "open", OPEN]]);
    host(open.state, OPEN + 100);
    const rows = () =>
      within(screen.getByRole("list", { name: "Buzz order" })).getAllByRole("listitem");
    expect(rows()).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Right" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Wrong" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reopen buzzers" })).toBeDisabled();
    cleanup();
    const two = quiz([
      [HOST, "open", OPEN],
      ["t2", { at: OPEN + 300 }, OPEN + 350],
      ["t1", { at: OPEN + 420 }, OPEN + 450],
    ]);
    host(two.state, OPEN + 500);
    expect(rows()).toHaveLength(3);
    expect(rows()[0]).toHaveAttribute("aria-current", "true");
    // The judging buttons sit outside the order, so they never move with it.
    const order = screen.getByRole("list", { name: "Buzz order" });
    expect(within(order).queryByRole("button")).toBeNull();
    expect(screen.getByRole("button", { name: "Right" })).toBeEnabled();
  });

  test("S12-AC8: a Who Dis? question shows the photo with an arrow on the person, loads the next photo, and Controls sees it too", () => {
    const whoDis = {
      questions: [
        {
          id: "jeff",
          prompt: "Who dis?",
          answer: "Jeff",
          picture: "/jeff.jpg",
          pointAt: { x: 70, y: 40 },
        },
        { id: "danny", prompt: "Who dis?", answer: "Danny", picture: "/danny.jpg" },
      ],
    };
    const r = round("buzzer", [], null, whoDis);
    show("buzzer", r.view(tv, T0 + 500), T0 + 500, "tv");
    expect(screen.getByText("Who dis?")).toBeInTheDocument();
    const photo = screen.getByRole("img", { name: "Who dis? A photo with an arrow on someone" });
    expect(photo).toHaveAttribute("src", "/jeff.jpg");
    const arrow = document.querySelector<HTMLElement>("[data-point-at]");
    expect(arrow?.style.left).toBe("70%");
    expect(arrow?.style.top).toBe("40%");
    // Room to the left of the person: the arrow comes in from the upper left.
    expect(arrow).toHaveAttribute("data-point-at", "upper-left");
    expect(document.querySelector('img[src="/danny.jpg"]')).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByText("Jeff")).toBeNull();
    cleanup();
    const game = showdownFor("buzzer");
    const Host = LIVE_RENDERERS.buzzer?.Host;
    if (!game?.hostView || !Host) throw new Error("buzzer");
    const c = game.content.parse(whoDis);
    const state = game.deal(c, {
      seed: 1,
      round: 1,
      teams: ["t1", "t2"],
      startsAt: T0,
      prev: null,
    });
    render(
      <PackRoot styleRef={holiday2026.style}>
        <Host
          view={r.view(tv, T0)}
          host={game.hostView(state, c, { now: T0, teams: ["t1", "t2"] })}
          act={vi.fn()}
          busy={false}
        />
      </PackRoot>,
    );
    expect(screen.getByRole("img", { name: "The photo on the TV" })).toHaveAttribute(
      "src",
      "/jeff.jpg",
    );
    expect(screen.getByText("Jeff")).toBeInTheDocument();
  });
});
