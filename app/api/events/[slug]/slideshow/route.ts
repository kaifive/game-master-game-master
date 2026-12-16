import { defineRoute } from "@/lib/http";
import { SLIDESHOW_CACHE, slideshowFor } from "@/lib/slideshow/server";

/** GET: the TV slideshow's photos from the event's Drive folder (spec 35). Public. */
export const GET = defineRoute({
  handler: async ({ params }) =>
    Response.json(await slideshowFor(params.slug), {
      headers: { "cache-control": SLIDESHOW_CACHE },
    }),
});
