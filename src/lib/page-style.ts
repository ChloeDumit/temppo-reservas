import type { Vertical } from "@/generated/prisma/client";

/*
  How a business's public page looks. A style sets the header and the overall
  mood; the sections are the blocks under the booking flow, which the owner
  turns on and orders. CLASSIC with no sections is the page as it always was.
*/

export const PAGE_STYLES = ["CLASSIC", "COVER", "BOLD", "SHOWCASE"] as const;
export type PageStyle = (typeof PAGE_STYLES)[number];

export const PAGE_FONTS = ["MODERN", "ELEGANT", "SOFT"] as const;
export type PageFont = (typeof PAGE_FONTS)[number];

export const SECTION_KEYS = ["highlights", "today", "team", "gallery", "quote", "loyalty", "about"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

/** Which sections make sense for each kind of business. */
const FOR_VERTICAL: Record<Vertical, SectionKey[]> = {
  APPOINTMENTS: ["highlights", "today", "team", "gallery", "quote", "loyalty", "about"],
  // The flow's first step already lists each kind with its price.
  VENUES: ["gallery", "quote", "loyalty", "about"],
  CLASSES: ["highlights", "gallery", "quote", "loyalty", "about"],
};

/** What each style shows until the owner picks her own. */
const DEFAULTS: Record<PageStyle, SectionKey[]> = {
  CLASSIC: [],
  COVER: ["highlights", "team", "gallery", "loyalty", "about"],
  BOLD: ["today", "highlights", "loyalty", "about"],
  SHOWCASE: ["gallery", "team", "quote", "about"],
};

export const GALLERY_MAX = 9;
export const CHIPS_MAX = 4;

export function asStyle(value: string | null | undefined): PageStyle {
  return (PAGE_STYLES as readonly string[]).includes(value ?? "") ? (value as PageStyle) : "CLASSIC";
}

export function asFont(value: string | null | undefined): PageFont {
  return (PAGE_FONTS as readonly string[]).includes(value ?? "") ? (value as PageFont) : "MODERN";
}

export function sectionsAvailable(vertical: Vertical) {
  return FOR_VERTICAL[vertical];
}

/** The sections to draw, in order: hers if she chose, else the style's. */
export function sectionsFor(vertical: Vertical, style: PageStyle, chosen: string[]): SectionKey[] {
  const allowed = FOR_VERTICAL[vertical];
  const list = chosen.length ? chosen : DEFAULTS[style];
  return [...new Set(list)].filter((k): k is SectionKey => (allowed as string[]).includes(k));
}
