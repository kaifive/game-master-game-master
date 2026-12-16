"use client";

import { useEffect, useState } from "react";
import { QrCode } from "@/components/display/qr";
import { adminButtonLook } from "./ui";

/** A link Khai shares or opens (spec 33): the address, Open in a new tab, Copy, and a big QR code. */
export type ShareLink = {
  id: "join" | "tv" | "checkin" | "leaderboard";
  label: string;
  url: string;
  /** Said under the address, such as the party code for check-in. */
  note?: string;
};

/** The event's links, built from the address the admin page was served on. */
export function shareLinks(origin: string, slug: string, joinCode: string): ShareLink[] {
  return [
    { id: "join", label: "Join (for guests)", url: `${origin}/join/${joinCode}` },
    { id: "tv", label: "TV display", url: `${origin}/${slug}/display` },
    {
      id: "checkin",
      label: "Check-in (for door helpers)",
      url: `${origin}/${slug}/checkin`,
      note: `Party code: ${joinCode}`,
    },
    { id: "leaderboard", label: "Leaderboard (phones)", url: `${origin}/${slug}/leaderboard` },
  ];
}

const short = (url: string) => url.replace(/^https?:\/\//, "");

function QrDialog({ link, onClose }: { link: ShareLink; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${link.label} QR code`}
        className="grid w-full max-w-md justify-items-center gap-3 rounded-gm bg-gm-surface p-5 text-center shadow-2xl"
      >
        <p className="m-0 text-lg font-bold">{link.label}</p>
        <div className="w-full max-w-[min(80vw,22rem)]">
          <QrCode value={link.url} label={`QR code for ${short(link.url)}`} />
        </div>
        <p className="m-0 text-sm break-all">{short(link.url)}</p>
        {link.note && <p className="m-0 text-base font-bold">{link.note}</p>}
        <button type="button" onClick={onClose} className={adminButtonLook("secondary")}>
          Close
        </button>
      </div>
    </div>
  );
}

export function LinkCard({ link }: { link: ShareLink }) {
  const [qr, setQr] = useState(false);
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  return (
    <div className="grid gap-2 rounded-gm border border-gm-border bg-gm-surface p-3">
      <p className="m-0 text-sm font-bold">{link.label}</p>
      <p className="m-0 text-sm break-all text-gm-text-muted select-all">{short(link.url)}</p>
      {link.note && <p className="m-0 text-sm font-bold">{link.note}</p>}
      <div className="flex flex-wrap gap-2">
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className={adminButtonLook("primary")}
        >
          Open ↗
        </a>
        <button
          type="button"
          className={adminButtonLook("secondary")}
          onClick={() => {
            void navigator.clipboard
              .writeText(link.url)
              .then(() => {
                setCopy("done");
              })
              .catch(() => {
                setCopy("failed");
              });
          }}
        >
          {copy === "done" ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          className={adminButtonLook("secondary")}
          onClick={() => {
            setQr(true);
          }}
        >
          QR
        </button>
      </div>
      {copy === "failed" && (
        <p role="alert" className="m-0 text-sm text-gm-danger">
          Copy didn&apos;t work: press and hold the address.
        </p>
      )}
      {qr && (
        <QrDialog
          link={link}
          onClose={() => {
            setQr(false);
          }}
        />
      )}
    </div>
  );
}

/** A row of link cards. */
export function Links({ links }: { links: readonly ShareLink[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {links.map((l) => (
        <LinkCard key={l.id} link={l} />
      ))}
    </div>
  );
}
