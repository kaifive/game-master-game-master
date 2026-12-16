/** `text` with the part that matched `query` marked, ignoring case (spec 33). */
export function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[2px] bg-gm-tile-present px-0.5 text-gm-tile-present-ink">
        {text.slice(at, at + q.length)}
      </mark>
      {text.slice(at + q.length)}
    </>
  );
}

/** Whether "Hide checked in" leaves a guest showing. */
export const stillToCome = (g: { checkedIn: boolean }, hide: boolean) => !hide || !g.checkedIn;
