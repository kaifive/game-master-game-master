import { notFound } from "next/navigation";
import { PreviewPlayer } from "@/components/games/preview";
import { PREVIEW_GAMES } from "@/content/previews";
import { gameLogic } from "@/lib/games";

/** One game, played in the browser and kept nowhere (spec 37, S37-AC2). */
export default async function PreviewGamePage({ params }: { params: Promise<{ game: string }> }) {
  const { game: id } = await params;
  const game = PREVIEW_GAMES.find((g) => g.id === id);
  const logic = game ? gameLogic(game.type) : undefined;
  if (!game || !logic) notFound();
  // The game's own instructions, or the event file's words for it (spec 08).
  const instructions = game.instructions ?? logic.instructions(logic.content.parse(game.content));
  return (
    <PreviewPlayer
      type={game.type}
      title={game.title}
      content={game.content}
      instructions={instructions}
    />
  );
}

export function generateStaticParams() {
  return PREVIEW_GAMES.map((g) => ({ game: g.id }));
}
