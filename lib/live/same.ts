/**
 * A fresh reply with every part that hasn't changed swapped for the part the
 * screen already has (S11-AC9). Polls build a new object every time; keeping
 * the old one where nothing changed means a component keyed on it, or an
 * effect or animation that runs when it changes, doesn't restart just because
 * a poll landed. Plain JSON data only: objects, arrays and primitives.
 */
export function keepSame<T>(old: unknown, fresh: T): T {
  if (Object.is(old, fresh)) return fresh;
  if (typeof old !== "object" || typeof fresh !== "object" || old === null || fresh === null)
    return fresh;
  if (Array.isArray(old) !== Array.isArray(fresh)) return fresh;
  if (Array.isArray(fresh)) {
    const was = old as unknown[];
    const out = (fresh as unknown[]).map((v, i): unknown => keepSame(was[i], v));
    return (out.length === was.length && out.every((v, i) => v === was[i]) ? was : out) as T;
  }
  const was = old as Record<string, unknown>;
  const now = fresh as Record<string, unknown>;
  const keys = Object.keys(now);
  let same = keys.length === Object.keys(was).length;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    out[k] = keepSame(was[k], now[k]);
    if (out[k] !== was[k] || !(k in was)) same = false;
  }
  return (same ? was : out) as T;
}
