import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./globals.css";
import { backend } from "@/lib/backend";

export const metadata: Metadata = {
  title: "Game Master",
  description: "Party games for live events.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

/** Whether this server keeps its data in Firebase, so it bumps the signals (ADR-055). */
const pushes = () => {
  try {
    return backend() === "firebase";
  } catch {
    return false;
  }
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Screens listen for pushed signals only when this server writes them (ADR-055).
    <html lang="en" data-push={pushes() ? "1" : undefined}>
      <body>{children}</body>
    </html>
  );
}
