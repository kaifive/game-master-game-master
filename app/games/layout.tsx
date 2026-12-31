import type { Metadata } from "next";
import type { ReactNode } from "react";
import { EventSurface } from "@/components/events/surface";
import { loadPackRoot } from "@/components/packs/loaders";
import type { StyleRef } from "@/lib/themes";

export const metadata: Metadata = { title: "Try the games · Game Master" };

/** Game previews (spec 37) wear the arcade look: bright, playful, no season (Khai, 2026-12-31). */
const ARCADE: StyleRef = { pack: "judges-table", variant: "arcade", colorMode: "dark" };

export default async function PreviewLayout({ children }: { children: ReactNode }) {
  const PackRoot = await loadPackRoot(ARCADE.pack);
  return (
    <PackRoot styleRef={ARCADE}>
      <EventSurface>{children}</EventSurface>
    </PackRoot>
  );
}
