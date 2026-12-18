import type { Metadata } from "next";

/**
 * A club's tab icon, home-screen icon and manifest: the canchas green mascot,
 * whatever domain the club is served from. Spread into a page or layout's
 * metadata wherever the business on screen is a club.
 */
export const VENUE_ICONS: Pick<Metadata, "icons" | "manifest"> = {
  icons: {
    icon: [{ url: "/canchas/favicon.svg", type: "image/svg+xml" }],
    apple: "/canchas/apple-icon.png",
  },
  manifest: "/canchas.webmanifest",
};
