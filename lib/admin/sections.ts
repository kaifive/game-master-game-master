/**
 * Controls' sections, in the order of the night (spec 33, Khai 2026-12-16),
 * with the TV second: what the room sees is switched all night (spec 35).
 * Each has its own page under /admin/[slug]; the dashboard is the event's root.
 */
export const SECTIONS = [
  { id: "dashboard", label: "Dashboard", path: "" },
  { id: "tv", label: "TV", path: "tv" },
  { id: "checkin", label: "Check-in", path: "checkin" },
  { id: "players", label: "Players", path: "players" },
  { id: "games", label: "Solo games", path: "games" },
  { id: "teams", label: "Teams", path: "teams" },
  { id: "showdowns", label: "Showdowns", path: "showdowns" },
  { id: "raffle", label: "Raffle", path: "raffle" },
  { id: "end", label: "End of night", path: "end" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

export const sectionHref = (slug: string, id: SectionId) => {
  const s = SECTIONS.find((x) => x.id === id);
  return s?.path ? `/admin/${slug}/${s.path}` : `/admin/${slug}`;
};

/** The section a path segment names, or null for none (a 404). */
export const sectionFor = (segment: string): SectionId | null =>
  SECTIONS.find((s) => s.path === segment && s.path !== "")?.id ?? null;
