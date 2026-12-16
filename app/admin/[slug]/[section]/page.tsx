import { notFound } from "next/navigation";
import { ControlsPage } from "@/components/admin/controls-page";
import { sectionFor } from "@/lib/admin";

export const dynamic = "force-dynamic";

/** One section of Controls: check-in, players, solo games, teams, showdowns, raffle, end of night (spec 33). */
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string; section: string }>;
}) {
  const { slug, section } = await params;
  const id = sectionFor(section);
  if (!id) notFound();
  return <ControlsPage slug={slug} section={id} />;
}
