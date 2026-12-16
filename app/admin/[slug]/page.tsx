import { ControlsPage } from "@/components/admin/controls-page";

export const dynamic = "force-dynamic";

/** An event's Controls dashboard (spec 33). */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <ControlsPage slug={(await params).slug} section="dashboard" />;
}
