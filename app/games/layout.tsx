import type { Metadata } from "next";
import type { ReactNode } from "react";
import { EventSurface } from "@/components/events/surface";
import { loadPackRoot } from "@/components/packs/loaders";
import { holiday2026 } from "@/content/events/holiday-2026";

export const metadata: Metadata = { title: "Try the games · Game Master" };

/** Game previews (spec 37) wear the holiday party's style, as the games did there. */
export default async function PreviewLayout({ children }: { children: ReactNode }) {
  const PackRoot = await loadPackRoot(holiday2026.style.pack);
  return (
    <PackRoot styleRef={holiday2026.style}>
      <EventSurface>{children}</EventSurface>
    </PackRoot>
  );
}
