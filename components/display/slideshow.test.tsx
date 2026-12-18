import { act, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { PackRoot } from "@/components/packs/judges-table/root";
import { holiday2026 } from "@/content/events/holiday-2026";
import { RELIST_MS, SLIDE_MS, type Photo } from "@/lib/slideshow";
import { resetReducedMotion, setReducedMotion } from "@/tests/motion";
import { DisplayView, SCREEN_POLL_MS } from "./display-view";
import { Slideshow, SlideshowMain } from "./slideshow";

vi.mock("@/components/motion/confetti", () => ({ fireConfetti: vi.fn() }));

const photo = (id: string): Photo => ({ id, src: `https://drive.example/${id}` });
const shown = () =>
  screen.getAllByRole("img", { name: "A photo from the night" }).map((i) => i.getAttribute("src"));
const wrap = (node: React.ReactNode) =>
  render(<PackRoot styleRef={holiday2026.style}>{node}</PackRoot>);
const tick = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetReducedMotion();
});

describe("the TV slideshow (spec 35)", () => {
  test("S35-AC6: one framed photo at a time, 8 seconds each, fading in over the last, and looping", async () => {
    vi.useFakeTimers();
    wrap(<Slideshow photos={[photo("a"), photo("b"), photo("c")]} />);
    expect(shown()).toEqual(["https://drive.example/a"]);
    await tick(SLIDE_MS - 100);
    expect(shown()).toEqual(["https://drive.example/a"]);
    await tick(100);
    // b fades in over a, then a goes.
    expect(shown()).toEqual(["https://drive.example/a", "https://drive.example/b"]);
    expect(screen.getAllByRole("img")[1]?.closest("[class*='gm-photo-in']")).not.toBeNull();
    await tick(1500);
    expect(shown()).toEqual(["https://drive.example/b"]);
    await tick(SLIDE_MS);
    expect(shown().at(-1)).toBe("https://drive.example/c");
    await tick(SLIDE_MS);
    expect(shown().at(-1)).toBe("https://drive.example/a");
  });

  test("S35-AC6: the next photo is loaded before it's shown", async () => {
    vi.useFakeTimers();
    const srcs: string[] = [];
    const decodes: (() => void)[] = [];
    class SlowImage {
      set src(v: string) {
        srcs.push(v);
      }
      decode() {
        return new Promise<void>((r) => decodes.push(r));
      }
    }
    vi.stubGlobal("Image", SlowImage);
    wrap(<Slideshow photos={[photo("a"), photo("b")]} />);
    expect(srcs).toEqual(["https://drive.example/b"]);
    await tick(SLIDE_MS + 1000);
    // Still loading: a stays up.
    expect(shown()).toEqual(["https://drive.example/a"]);
    await act(async () => {
      decodes.forEach((d) => {
        d();
      });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(shown()).toContain("https://drive.example/b");
  });

  test("S35-AC6: under reduced motion it switches without fading", async () => {
    setReducedMotion(true);
    vi.useFakeTimers();
    wrap(<Slideshow photos={[photo("a"), photo("b")]} />);
    await tick(SLIDE_MS);
    expect(shown()).toEqual(["https://drive.example/b"]);
    expect(document.querySelector("[class*='gm-photo-in']")).toBeNull();
  });

  test("S35-AC8: with no photos the frame says Photos coming soon; a signed-in TV says where to add them", () => {
    const { rerender } = wrap(<Slideshow photos={[]} />);
    expect(screen.getByText("Photos coming soon")).toBeInTheDocument();
    // The holiday frame: a candy-cane border (Khai, 2026-12-17).
    expect(document.querySelector('[data-frame="candy-cane"]')).not.toBeNull();
    expect(screen.queryByText(/Drive folder/)).toBeNull();
    rerender(
      <PackRoot styleRef={holiday2026.style}>
        <Slideshow photos={[]} hint />
      </PackRoot>,
    );
    expect(screen.getByText("Add photos to the Drive folder.")).toBeInTheDocument();
  });

  test("S35-AC8: new photos in the folder join the loop within 2 minutes, without a reload", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let photos: Photo[] = [];
    const fetch = vi.fn(() => Promise.resolve(Response.json({ photos, folder: true })));
    vi.stubGlobal("fetch", fetch);
    wrap(<SlideshowMain slug="holiday-2026" hint={false} />);
    await screen.findByText("Photos coming soon");
    expect(fetch).toHaveBeenCalledWith("/api/events/holiday-2026/slideshow", expect.anything());
    photos = [photo("new")];
    await tick(RELIST_MS);
    expect(await screen.findByRole("img", { name: "A photo from the night" })).toHaveAttribute(
      "src",
      "https://drive.example/new",
    );
  });

  test("S35-AC7: beside the photo, the top 5 players and the join code; no board when scores are hidden", async () => {
    let hidden = false;
    const players = Array.from({ length: 8 }, (_, i) => ({
      id: `p${String(i)}`,
      rank: i + 1,
      nickname: `Player ${String(i + 1)}`,
      points: 800 - i * 50,
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("/api/admin/")) return Promise.resolve(Response.json({}, { status: 401 }));
        if (url.endsWith("/slideshow"))
          return Promise.resolve(Response.json({ photos: [photo("a")], folder: true }));
        if (url.includes("/live"))
          return Promise.resolve(
            Response.json({ active: false, serverNow: 0, screen: "slideshow" }),
          );
        return Promise.resolve(
          Response.json(
            hidden
              ? { hidden: true, phase: "individual", teams: [], players: [], recent: [] }
              : { hidden: false, phase: "individual", teams: [], players, recent: [] },
          ),
        );
      }),
    );
    const show = () =>
      wrap(
        <DisplayView
          slug="holiday-2026"
          name="Party"
          joinUrl="https://x/join?code=WUSH7"
          shortUrl="x/join/WUSH7"
          joinCode="WUSH7"
        />,
      );
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const first = show();
    await tick(SCREEN_POLL_MS);
    const board = await screen.findByRole("list", { name: "Top players" });
    expect(within(board).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByRole("region", { name: "Join the party" })).toHaveTextContent("WUSH7");
    expect(await screen.findByRole("img", { name: "A photo from the night" })).toBeInTheDocument();
    first.unmount();
    hidden = true;
    show();
    await tick(SCREEN_POLL_MS);
    await screen.findByRole("main", { name: "Slideshow" });
    expect(screen.queryByRole("list", { name: "Top players" })).toBeNull();
  });
});
