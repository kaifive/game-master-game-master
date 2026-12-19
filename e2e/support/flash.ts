import type { Page } from "@playwright/test";

/**
 * Catches a screen that flashes when a poll lands (Khai, 2026-12-19: "a network
 * request to refresh some piece of data causes a display to jump or flash").
 * Watches the page for:
 *
 * - remounts: an element thrown away and a new one with the same text put
 *   back soon after (a moved element is the same node, so a re-sort is fine);
 * - blinks: visible text that goes away and comes back within a moment;
 * - layout shifts the browser itself measures, outside of a user's input.
 *
 * Elements marked `data-allow-remount` (a countdown's digits, toasts) and
 * anything inside them are left out.
 */

export type Flash = { kind: "remount" | "blink" | "shift"; text: string; at: number; ms: number };

/** How soon a thrown-away element must come back to count as a remount. */
const BACK_WITHIN_MS = 2500;

function install(backWithin: number) {
  type W = Window & { __flashes?: Flash[]; __flashT0?: number };
  type Flash = { kind: "remount" | "blink" | "shift"; text: string; at: number; ms: number };
  const w = window as W;
  if (w.__flashes) return;
  const out: Flash[] = [];
  w.__flashes = out;
  const now = () => performance.now();
  const textOf = (el: Element) => el.textContent.replace(/\s+/g, " ").trim();
  const allowed = (el: Element | null) =>
    Boolean(el?.closest("[data-allow-remount],[aria-live],[role=status],[role=alert],.sr-only"));
  const removed = new Map<string, { at: number; node: Node }>();
  const gone = new WeakSet<Node>();
  const start = () => {
    const mo = new MutationObserver((records) => {
      const t = now();
      for (const r of records) {
        r.removedNodes.forEach((n) => {
          if (!(n instanceof Element)) return;
          const text = textOf(n);
          if (text.length < 4 || allowed(r.target instanceof Element ? r.target : null)) return;
          removed.set(text, { at: t, node: n });
          gone.add(n);
        });
        r.addedNodes.forEach((n) => {
          if (!(n instanceof Element) || !n.isConnected) return;
          const text = textOf(n);
          if (text.length < 4 || allowed(n)) return;
          const was = removed.get(text);
          // The same node put back is a move (a re-sort); a new node is a remount.
          if (was && was.node !== n && t - was.at < backWithin)
            out.push({
              kind: "remount",
              text: text.slice(0, 80),
              at: t,
              ms: Math.round(t - was.at),
            });
          removed.delete(text);
        });
      }
      for (const [k, v] of removed) if (t - v.at > backWithin) removed.delete(k);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
          sources?: { node?: Node | null }[];
        })[]) {
          if (e.hadRecentInput || e.value < 0.01) continue;
          const node = e.sources?.find((s) => s.node instanceof Element)?.node as
            Element | undefined;
          if (node && allowed(node)) continue;
          out.push({
            kind: "shift",
            text: node ? `${node.tagName.toLowerCase()} "${textOf(node).slice(0, 60)}"` : "?",
            at: e.startTime,
            ms: Math.round(e.value * 1000) / 1000,
          });
        }
      }).observe({ type: "layout-shift", buffered: false });
    } catch {
      // No layout-shift entries in this browser.
    }
    // Blinks: sample the visible text a few times a second; a line that leaves and
    // comes back within a second is a blink.
    let last = new Set<string>();
    const left = new Map<string, number>();
    setInterval(() => {
      const t = now();
      const seen = new Set<string>();
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const p = n.parentElement;
        const s = (n.textContent ?? "").trim();
        if (!p || s.length < 4 || allowed(p)) continue;
        const r = p.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const st = getComputedStyle(p);
        if (st.visibility === "hidden" || Number(st.opacity) === 0) continue;
        seen.add(s);
      }
      for (const s of last) if (!seen.has(s)) left.set(s, t);
      for (const s of seen) {
        const at = left.get(s);
        if (at !== undefined && t - at < 1000)
          out.push({ kind: "blink", text: s.slice(0, 80), at: t, ms: Math.round(t - at) });
        left.delete(s);
      }
      for (const [s, at] of left) if (t - at > 1000) left.delete(s);
      last = seen;
    }, 120);
  };
  // An init script can run before there's a body.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
}

/** Starts watching every page the context opens from now on. */
export async function watchFlashes(page: Page): Promise<void> {
  await page.addInitScript(install, BACK_WITHIN_MS);
  await page.evaluate(install, BACK_WITHIN_MS).catch(() => undefined);
}

/** What the page has flashed since the last call, cleared. */
export async function takeFlashes(page: Page): Promise<Flash[]> {
  return page
    .evaluate(() => {
      const w = window as Window & { __flashes?: Flash[] };
      return (w.__flashes ?? []).splice(0);
    })
    .catch(() => []);
}
