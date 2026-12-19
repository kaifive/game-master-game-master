"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AdminRoot } from "@/components/theme";
import { SECTIONS, sectionHref } from "@/lib/admin";
import { cx } from "@/lib/ui";

/**
 * Controls' frame (spec 33): the sections in a dark sidebar on a desktop, and
 * behind a menu button as a drawer on a phone.
 */
function Nav({
  slug,
  name,
  onPick = () => undefined,
}: {
  slug: string;
  name: string;
  onPick?: () => void;
}) {
  const path = usePathname();
  return (
    <nav aria-label="Sections" className="flex min-h-full flex-col gap-1 p-3">
      {/* The event's name heads the menu, ruled off from its sections (QA round G). */}
      <h2 className="m-0 mb-2 border-b border-gm-border px-3 pt-2 pb-3 text-base font-bold break-words text-gm-text">
        {name}
      </h2>
      {SECTIONS.map((s) => {
        const href = sectionHref(slug, s.id);
        const current = path === href;
        return (
          <Link
            key={s.id}
            href={href}
            onClick={onPick}
            aria-current={current ? "page" : undefined}
            className={cx(
              "flex min-h-11 items-center rounded-gm px-3 text-sm font-bold",
              current
                ? "bg-gm-accent text-gm-text-on-accent"
                : "text-gm-text hover:bg-gm-surface-raised",
            )}
          >
            {s.label}
          </Link>
        );
      })}
      {/* Leaving the event sits at the bottom, away from its sections. */}
      <Link
        href="/admin"
        onClick={onPick}
        className="mt-auto flex min-h-11 items-center gap-2 border-t border-gm-border px-3 pt-3 text-sm font-bold text-gm-text-muted hover:text-gm-text"
      >
        <span aria-hidden="true">←</span> All events
      </Link>
    </nav>
  );
}

export function AdminShell({
  slug,
  name,
  children,
}: {
  slug: string;
  name: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const current = SECTIONS.find((s) => sectionHref(slug, s.id) === path)?.label ?? "Controls";
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Desktop: always there. */}
      <aside className="sticky top-0 hidden h-dvh lg:block">
        <AdminRoot colorMode="dark">
          <div className="h-dvh overflow-y-auto bg-gm-surface">
            <Nav slug={slug} name={name} />
          </div>
        </AdminRoot>
      </aside>
      {/* Phone: a slim bar with the section and the menu button. */}
      <div className="sticky top-0 z-30 lg:hidden">
        <AdminRoot colorMode="dark">
          <header className="flex min-h-14 items-center gap-2 bg-gm-surface px-2 text-gm-text">
            <button
              type="button"
              aria-label="Menu"
              aria-expanded={open}
              onClick={() => {
                setOpen(true);
              }}
              className="grid size-11 place-items-center rounded-gm hover:bg-gm-surface-raised"
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path
                  d="M4 7h16M4 12h16M4 17h16"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            <span className="min-w-0 truncate font-bold">{current}</span>
          </header>
        </AdminRoot>
      </div>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sections"
            className="h-full w-72 max-w-[85vw] shadow-2xl"
          >
            <AdminRoot colorMode="dark">
              <div className="h-dvh overflow-y-auto bg-gm-surface">
                <Nav
                  slug={slug}
                  name={name}
                  onPick={() => {
                    setOpen(false);
                  }}
                />
              </div>
            </AdminRoot>
          </div>
        </div>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
