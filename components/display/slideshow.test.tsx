import { act, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { PackRoot } from "@/components/packs/judges-table/root";
import { holiday2026 } from "@/content/events/holiday-2026";
import { DROP_MS, PAIR_DELAY_MS, RELIST_MS, SLIDE_MS, type Photo } from "@/lib/slideshow";
import { resetReducedMotion, setReducedMotion } from "@/tests/motion";
import { DisplayView, SCREEN_POLL_MS } from "./display-view";
import { Slideshow, SlideshowMain, tapeFor } from "./slideshow";

vi.mock("@/components/motion/confetti", () => ({ fireConfetti: vi.fn() }));

const photo = (id: string): Photo => ({ id, src: `https://drive.example/${id}` });
const shown = () =>
  screen.getAllByRole("img", { name: "A photo from the night" }).map((i) => i.getAttribute("src"));
/** The prints on the table, bottom to top. */
const prints = () => [...document.querySelectorAll<HTMLElement>("[data-prints] figure")];
/** The stack's slides, bottom to top, each as its photos' ids. */
const stack = () =>
  [...document.querySelectorAll("[data-prints]")].map((s) =>
    [...s.querySelectorAll("img")].map((i) => i.getAttribute("src")?.split("/").pop()),
  );
/** A "random" that leaves every shuffle in the folder's order, for tests about timing. */
const inOrder = () => 0.999;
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
  test("S35-AC6: one slide every 8 seconds, each print dropping onto the last, and looping", async () => {
    vi.useFakeTimers();
    wrap(<Slideshow photos={[photo("a"), photo("b"), photo("c")]} random={inOrder} />);
    expect(shown()).toEqual(["https://drive.example/a"]);
    await tick(SLIDE_MS - 100);
    expect(shown()).toEqual(["https://drive.example/a"]);
    await tick(100);
    // b drops onto a, which stays underneath.
    expect(shown()).toEqual(["https://drive.example/b"]);
    expect(stack()).toEqual([["a"], ["b"]]);
    expect(prints().at(-1)?.className).toContain("gm-print-drop");
    await tick(DROP_MS + PAIR_DELAY_MS);
    expect(prints().at(-1)?.className).not.toContain("gm-print-drop");
    await tick(SLIDE_MS);
    expect(shown()).toEqual(["https://drive.example/c"]);
    await tick(SLIDE_MS);
    expect(shown()).toEqual(["https://drive.example/a"]);
  });

  test("S35-AC19: the stack keeps the last 4 slides, newest on top, each a white print at its own tilt", async () => {
    vi.useFakeTimers();
    setReducedMotion(true);
    const ids = ["a", "b", "c", "d", "e", "f"];
    wrap(<Slideshow photos={ids.map(photo)} random={inOrder} />);
    for (let i = 0; i < 5; i++) await tick(SLIDE_MS);
    expect(stack()).toEqual([["c"], ["d"], ["e"], ["f"]]);
    // Only the newest is announced; the prints under it are decoration.
    expect(shown()).toEqual(["https://drive.example/f"]);
    const tilts = new Set(prints().map((f) => f.style.getPropertyValue("--tilt")));
    expect(tilts.size).toBe(4);
    // Each photo keeps its own shape, never cropped.
    for (const img of document.querySelectorAll("[data-prints] img"))
      expect(img.className).not.toMatch(/object-cover/);
  });

  test("S35-AC20: each print is taped across two to four of its corners with candy-cane tape", async () => {
    vi.useFakeTimers();
    setReducedMotion(true);
    const ids = ["a", "b", "c", "d"];
    wrap(<Slideshow photos={ids.map(photo)} random={inOrder} />);
    for (let i = 0; i < 3; i++) await tick(SLIDE_MS);
    for (const print of prints()) {
      const id = print.querySelector("img")?.getAttribute("src")?.split("/").pop() ?? "";
      const corners = [...print.querySelectorAll<HTMLElement>("[data-tape]")].map(
        (t) => t.dataset.tape,
      );
      expect(corners).toEqual(tapeFor(id).map((t) => t.corner));
      expect(corners.length).toBeGreaterThanOrEqual(2);
    }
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
    wrap(<Slideshow photos={[photo("a"), photo("b")]} random={inOrder} />);
    expect(srcs[0]).toBe("https://drive.example/b");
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

  test("S35-AC6: under reduced motion each print is simply there, without dropping", async () => {
    setReducedMotion(true);
    vi.useFakeTimers();
    wrap(<Slideshow photos={[photo("a"), photo("b")]} random={inOrder} />);
    await tick(SLIDE_MS);
    expect(shown()).toEqual(["https://drive.example/b"]);
    expect(document.querySelector("[class*='gm-print-drop']")).toBeNull();
  });

  test("S35-AC18: the next 3 photos load ahead, and a slow one is passed over so the loop keeps its 8-second pace", async () => {
    vi.useFakeTimers();
    setReducedMotion(true);
    const srcs: string[] = [];
    class Image {
      naturalWidth = 0;
      naturalHeight = 0;
      private url = "";
      set src(v: string) {
        this.url = v;
        srcs.push(v);
      }
      decode() {
        // c never finishes loading; the rest load at once.
        return this.url.endsWith("/c") ? new Promise<void>(() => undefined) : Promise.resolve();
      }
    }
    vi.stubGlobal("Image", Image);
    const ids = ["a", "b", "c", "d"];
    wrap(<Slideshow photos={ids.map(photo)} random={inOrder} />);
    // a is up; b, c and d are loading.
    expect(srcs).toEqual(["b", "c", "d"].map((id) => `https://drive.example/${id}`));
    await tick(SLIDE_MS);
    expect(shown()).toEqual(["https://drive.example/b"]);
    await tick(SLIDE_MS);
    // c is still loading at 8 seconds: d goes ahead of it, on time.
    expect(shown()).toEqual(["https://drive.example/d"]);
    await tick(SLIDE_MS);
    expect(shown()).toEqual(["https://drive.example/a"]);
  });

  test("S35-AC16: the photos play shuffled, not in the folder's order, and every one comes up", async () => {
    vi.useFakeTimers();
    const ids = ["a", "b", "c", "d", "e", "f"];
    let seed = 11;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    wrap(<Slideshow photos={ids.map(photo)} random={random} />);
    const order: string[] = [];
    for (let i = 0; i < ids.length; i++) {
      order.push(shown().at(-1) ?? "");
      await tick(SLIDE_MS);
      await tick(1500);
    }
    const names = order.map((s) => s.replace("https://drive.example/", ""));
    expect([...names].sort()).toEqual(ids);
    expect(names).not.toEqual(ids);
  });

  test("S35-AC17: two portraits in a row land as a pair, the second half a second after the first; a landscape lands alone", async () => {
    vi.useFakeTimers();
    const shape: Record<string, [number, number]> = {
      "https://drive.example/l1": [1600, 1200],
      "https://drive.example/p1": [900, 1600],
      "https://drive.example/p2": [1200, 1600],
    };
    class SizedImage {
      naturalWidth = 0;
      naturalHeight = 0;
      set src(v: string) {
        [this.naturalWidth, this.naturalHeight] = shape[v] ?? [0, 0];
      }
      decode() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("Image", SizedImage);
    wrap(<Slideshow photos={[photo("l1"), photo("p1"), photo("p2")]} random={inOrder} />);
    expect(shown()).toEqual(["https://drive.example/l1"]);
    expect(stack()).toEqual([["l1"]]);
    await tick(SLIDE_MS);
    expect(shown()).toEqual(["https://drive.example/p1", "https://drive.example/p2"]);
    expect(stack()).toEqual([["l1"], ["p1", "p2"]]);
    const [first, second] = prints().slice(-2);
    expect(first?.className).toContain("gm-print-drop");
    expect(first?.style.animationDelay).toBe("");
    expect(second?.className).toContain("gm-print-drop");
    expect(second?.style.animationDelay).toBe(`${String(PAIR_DELAY_MS)}ms`);
    // Each leans its own way.
    expect(first?.style.getPropertyValue("--tilt")).not.toBe(
      second?.style.getPropertyValue("--tilt"),
    );
    await tick(SLIDE_MS);
    expect(shown()).toEqual(["https://drive.example/l1"]);
  });

  test("S35-AC8: with no photos the table says Photos coming soon; a signed-in TV says where to add them", () => {
    const { rerender } = wrap(<Slideshow photos={[]} />);
    expect(screen.getByText("Photos coming soon")).toBeInTheDocument();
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

  test("S11-AC9: the 2-minute relist bringing the same photos doesn't hold up the slide that's due", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const list = () =>
      Response.json({ photos: [photo("a"), photo("b"), photo("c")], folder: true });
    // The first listing is slow, so the slides run 3 s out of step with the relist.
    const fetch = vi.fn(() =>
      calls++ === 0
        ? new Promise<Response>((resolve) => {
            setTimeout(() => {
              resolve(list());
            }, 3000);
          })
        : Promise.resolve(list()),
    );
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(Math, "random").mockReturnValue(0.999);
    wrap(<SlideshowMain slug="holiday-2026" hint={false} />);
    await tick(3000);
    expect(shown().length).toBe(1);

    // Slides change at 3 s + 8 s each; the relist lands at 120 s, mid-slide.
    for (let t = 3000; t < 122_900; t += 100) await tick(100);
    expect(fetch).toHaveBeenCalledTimes(2);
    const before = JSON.stringify(stack());
    await tick(200);
    expect(JSON.stringify(stack())).not.toEqual(before);
    vi.restoreAllMocks();
  });

  test("S35-AC7 S35-AC21: beside the prints, the event name, the join QR code and the top 5 players; no board when scores are hidden", async () => {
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
        />,
      );
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const first = show();
    await tick(SCREEN_POLL_MS);
    const board = await screen.findByRole("list", { name: "Top players" });
    expect(within(board).getAllByRole("listitem")).toHaveLength(5);
    const join = screen.getByRole("region", { name: "Join the party" });
    expect(join).toHaveTextContent("WUSH7");
    // S35-AC21: the right column, top to bottom: the event's name, the QR code, the top players.
    const column = screen.getByRole("complementary");
    expect(within(column).getByText("Party")).toBeInTheDocument();
    expect(column).toContainElement(join);
    expect(column).toContainElement(board);
    expect(join.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(join).getByRole("button", { name: "Show the QR code big" })).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: "A photo from the night" })).toBeInTheDocument();
    first.unmount();
    hidden = true;
    show();
    await tick(SCREEN_POLL_MS);
    await screen.findByRole("main", { name: "Slideshow" });
    expect(screen.queryByRole("list", { name: "Top players" })).toBeNull();
  });
});
