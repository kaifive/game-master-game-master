/** A link Khai shares or opens (spec 33): the address, Open in a new tab, Copy, and a big QR code. */
export type ShareLink = {
  id: "join" | "tv" | "checkin" | "leaderboard" | "photos";
  label: string;
  url: string;
  /** Said under the address, such as the party code for check-in. */
  note?: string;
};

/** The event's links, built from the address the admin page was served on. */
export function shareLinks(
  origin: string,
  slug: string,
  joinCode: string,
  photoForm?: string,
): ShareLink[] {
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
    ...(photoForm
      ? [
          {
            id: "photos" as const,
            label: "Send a photo (for guests)",
            url: photoForm,
            note: "Photos land in the slideshow's folder. Guests sign in to Google to upload.",
          },
        ]
      : []),
  ];
}
