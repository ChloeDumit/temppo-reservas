import type { Metadata } from "next";
import { VENUE_ICONS } from "./icons";

/*
  A club's page saved to a player's phone: the club's logo, its name, and its
  own page behind the icon. The staff's app keeps the canchas mascot and opens
  the dashboard (see icons.ts); this one is for the players.
*/

type Club = { slug: string; name: string; logoUrl: string | null };

/** The logo's version travels along, so a new logo gets a new address. */
function version(club: Club) {
  const v = club.logoUrl?.split("?v=")[1];
  return v ? `&v=${encodeURIComponent(v)}` : "";
}

export function clubIconUrl(club: Club, size: 180 | 192 | 512) {
  return club.logoUrl ? `/api/club/${club.slug}/icon?size=${size}${version(club)}` : `/canchas/icon-${size === 512 ? 512 : 192}.png`;
}

/** What fits under an icon: whole words, up to about a dozen letters. */
export function shortClubName(name: string) {
  const words = name.trim().split(/\s+/);
  let short = words[0] ?? name;
  for (const word of words.slice(1)) {
    if (`${short} ${word}`.length > 13) break;
    short = `${short} ${word}`;
  }
  return short.slice(0, 20);
}

export function clubAppMetadata(club: Club, locale: string): Pick<Metadata, "icons" | "manifest" | "appleWebApp"> {
  return {
    icons: club.logoUrl
      ? { icon: [{ url: clubIconUrl(club, 192), type: "image/png" }], apple: clubIconUrl(club, 180) }
      : VENUE_ICONS.icons,
    manifest: `/api/club/${club.slug}/manifest?locale=${locale}${version(club)}`,
    appleWebApp: { capable: true, title: shortClubName(club.name), statusBarStyle: "default" },
  };
}
