import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/events/[slug]/slideshow/route";
import { holiday2026 } from "@/content/events/holiday-2026";

vi.mock("server-only", () => ({}));
// A second event with no photo folder.
vi.mock("@/content/events", async () => {
  const { holiday2026: party } = await import("@/content/events/holiday-2026");
  const noPhotos = { ...party, slug: "no-photos" };
  delete noPhotos.photosFolder;
  return { EVENTS: { [party.slug]: party, "no-photos": noPhotos } };
});

const get = (slug: string) =>
  GET(new Request(`http://x/api/events/${slug}/slideshow`), {
    params: Promise.resolve({ slug }),
  });
const listing = `<div class="flip-entries"><div class="flip-entry" id="entry-aaaaaaaaaaaaaaaaaaaa1"><a href="https://drive.google.com/file/d/aaaaaaaaaaaaaaaaaaaa1/view"><img src="https://drive-thirdparty.googleusercontent.com/16/type/image/jpeg"><div class="flip-entry-title">a.jpg</div></a></div></div>`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("slideshow route (spec 35)", () => {
  it("S35-AC5: answers the folder's photos with a 60-second shared cache, reading Drive with Next's cache", async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(listing)));
    vi.stubGlobal("fetch", fetch);
    const res = await get(holiday2026.slug);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    expect(await res.json()).toEqual({
      folder: true,
      photos: [
        {
          id: "aaaaaaaaaaaaaaaaaaaa1",
          src: "https://drive.google.com/thumbnail?id=aaaaaaaaaaaaaaaaaaaa1&sz=w1920",
        },
      ],
    });
    expect(fetch).toHaveBeenCalledWith(
      "https://drive.google.com/embeddedfolderview?id=1Ux3XNSEtZWCzxilh48e4On-m6mppwrXT",
      expect.objectContaining({ next: { revalidate: 60 } }),
    );
  });

  it("S35-AC5: says when the event names no folder, without asking Drive", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const res = await get("no-photos");
    expect(await res.json()).toEqual({ photos: [], folder: false });
    expect(fetch).not.toHaveBeenCalled();
  });
});
