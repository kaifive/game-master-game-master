import { PreviewLibrary } from "@/components/games/preview";
import { PREVIEW_GAMES, PREVIEW_PITCHES } from "@/content/previews";
import { CATALOG } from "@/lib/games";

/** Every game anyone can try, with no event (spec 37, S37-AC1). */
export default function GamesPage() {
  const games = PREVIEW_GAMES.map((g) => ({
    id: g.id,
    title: g.title,
    pitch: PREVIEW_PITCHES[g.type] ?? CATALOG.find((c) => c.type === g.type)?.pitch ?? "",
  }));
  return <PreviewLibrary games={games} />;
}
