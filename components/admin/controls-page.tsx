import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { controlsFor, isAdmin } from "@/lib/admin/server";
import type { SectionId } from "@/lib/admin";
import { getEvent } from "@/lib/events/server";
import { Controls } from "./controls";
import { shareLinks } from "@/lib/admin";
import { guestSheetUrlOf } from "@/lib/guests/server";
import { photosUrlOf } from "@/lib/slideshow/server";

/** The address this page was served on, for links and QR codes that work from any phone. */
async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** One section of an event's Controls (spec 33). Signed-out visitors go to sign in (S06-AC4). */
export async function ControlsPage({ slug, section }: { slug: string; section: SectionId }) {
  if (!(await isAdmin())) redirect("/admin");
  const event = getEvent(slug);
  if (!event) notFound();
  return (
    <Controls
      slug={event.slug}
      name={event.name}
      section={section}
      links={shareLinks(await origin(), event.slug, event.joinCode, event.photoForm)}
      photosUrl={photosUrlOf(event.slug)}
      guestSheetUrl={guestSheetUrlOf(event.slug)}
      games={event.games
        .filter((g) => g.mode === "solo")
        .map((g) => ({
          id: g.id,
          title: g.title,
          type: g.type,
          ...(g.keepDrawings ? { keepDrawings: true } : {}),
        }))}
      live={
        event.scoring !== "individual" ||
        event.games.some((g) => g.mode === "live" && g.visibility !== "off")
      }
      initial={await controlsFor(slug)}
    />
  );
}
