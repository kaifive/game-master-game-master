import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/shell";
import { isAdmin } from "@/lib/admin/server";
import { getEvent } from "@/lib/events/server";

/** Every Controls page sits in the sections' sidebar, or its drawer on a phone (spec 33). */
export default async function Layout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}) {
  if (!(await isAdmin())) redirect("/admin");
  const event = getEvent((await params).slug);
  if (!event) notFound();
  return (
    <AdminShell slug={event.slug} name={event.name}>
      {children}
    </AdminShell>
  );
}
