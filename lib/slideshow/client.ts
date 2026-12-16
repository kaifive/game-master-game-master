import { apiCall } from "@/lib/players";
import type { SlideshowView } from "./model";

/** Browser calls for the TV's slideshow (spec 35). */
export const slideshowApi = {
  photos: (slug: string) => apiCall<SlideshowView>(`/api/events/${slug}/slideshow`, ""),
};
