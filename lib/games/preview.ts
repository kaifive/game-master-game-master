import { gameLogic } from "./registry";

/**
 * Game previews (spec 37): a run played in the browser with the game's own
 * rules, as the server would play it, but kept nowhere. Points are out of 100.
 */

/** What a preview shows: the run's state, what the phone may see, and how it's going. */
export type PreviewRun = { state: unknown; view: unknown; over: boolean; points: number };

const PREVIEW_POINTS = 100;

const logicFor = (type: string) => {
  const logic = gameLogic(type);
  if (!logic) throw new Error(`No game logic for ${type}`);
  return logic;
};

const describe = (type: string, content: unknown, state: unknown, now: number): PreviewRun => {
  const logic = logicFor(type);
  return {
    state,
    view: logic.view(state, content, { now }),
    over: logic.isOver(state),
    points: logic.score(state, PREVIEW_POINTS),
  };
};

/**
 * Starts a run; `content` is the game's content as the event file has it. With
 * `startIn` (a 3-2-1), the run's clock starts that much later, as the server
 * does, while the view is as of now.
 */
export function previewStart(
  type: string,
  content: unknown,
  seed: number,
  now: number,
  startIn = 0,
) {
  const logic = logicFor(type);
  const c = logic.content.parse(content);
  return describe(type, c, logic.create(c, seed, { now: now + startIn }), now);
}

/** Lets time pass (a deadline, a round ending), as the server does before each move. */
export function previewTick(type: string, content: unknown, state: unknown, now: number) {
  const logic = logicFor(type);
  const c = logic.content.parse(content);
  return describe(type, c, logic.tick(state, c, { now }), now);
}

/** Applies one move. With no dictionary in the browser, Secret Word takes any word. */
export function previewMove(
  type: string,
  content: unknown,
  state: unknown,
  move: unknown,
  now: number,
): { ok: true; run: PreviewRun } | { ok: false; message: string } {
  const logic = logicFor(type);
  const c = logic.content.parse(content);
  const ticked = logic.tick(state, c, { now });
  const result = logic.move(ticked, c, move, { now });
  if (!result.ok) return { ok: false, message: result.message };
  return { ok: true, run: describe(type, c, result.state, now) };
}
