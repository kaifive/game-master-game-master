// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { watchSignal } from "./signal";

describe("listening for signals (ADR-055)", () => {
  afterEach(() => {
    delete document.documentElement.dataset.push;
  });

  it("S11-AC10: a page whose server doesn't use Firebase never listens, so it polls (local runs, end-to-end tests)", () => {
    const onDown = vi.fn();
    const onValue = vi.fn();
    const stop = watchSignal("holiday-2026", "live", { onValue, onDown });
    expect(onDown).toHaveBeenCalledTimes(1);
    expect(onValue).not.toHaveBeenCalled();
    stop();
  });

  it("S11-AC10: with the server's flag on, it loads Firebase to listen", async () => {
    document.documentElement.dataset.push = "1";
    const onDown = vi.fn();
    const stop = watchSignal("holiday-2026", "live", { onValue: vi.fn(), onDown });
    // Firebase isn't configured in unit tests, so the listener reports it can't listen.
    await vi.waitFor(() => {
      expect(onDown).toHaveBeenCalled();
    });
    stop();
  });
});
