import "server-only";
import type { Metadata } from "next";
import type { Studio } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { isOn } from "@/lib/flags";
import { appUrlFor } from "@/lib/brand/url";
import { localePath } from "@/i18n/routing";

/*
  "Tu página en Google" (the "seo" extra). A business's public page already
  takes bookings; with the extra it also carries what a search engine needs to
  show it for "uñas en Pocitos" or "pádel en Punta Carretas":

  - a title and description built from its name, its rubro and its area;
  - a canonical address and an Open Graph card for links shared on WhatsApp;
  - schema.org LocalBusiness data (address, phone, hours, services with
    prices, Instagram) as JSON-LD;
  - the same facts in plain sight at the bottom of the page — Google only
    trusts structured data that matches what a visitor can read;
  - a place in /sitemap.xml.

  Without the extra the page stays exactly as it was.
*/

/**
 * "Tu página en Google" was withdrawn (December 2026): every public page
 * renders as it did without the extra. Kept as a function so the pages that
 * ask need no change; the profile fields stay in the database untouched.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function hasSeo(_studio: Pick<Studio, "extras">) {
  return false;
}

/** The public page that represents the business: booking for turnos and canchas, the trial class for clases. */
export function publicPath(studio: Pick<Studio, "vertical" | "slug">) {
  return `/${studio.vertical === "VENUES" ? "r" : studio.vertical === "CLASSES" ? "t" : "b"}/${studio.slug}`;
}

export function publicUrl(studio: Pick<Studio, "vertical" | "slug" | "locale" | "brand">) {
  return `${appUrlFor(studio)}${localePath(studio.locale, publicPath(studio))}`;
}

const RUBRO = {
  APPOINTMENTS: { es: "Reservá tu turno online", en: "Book your appointment online", type: "BeautySalon" },
  CLASSES: { es: "Clases y clase de prueba", en: "Classes and a free trial", type: "ExerciseGym" },
  VENUES: { es: "Reservá tu cancha online", en: "Book your court online", type: "SportsActivityLocation" },
} as const;

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAYS_ES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export type SeoProfile = {
  studio: Studio;
  url: string;
  address: string | null;
  /** Per weekday, the business's open span: earliest start to latest end. */
  hours: { weekday: number; open: string; close: string }[];
  /** What it sells, with prices, for the structured data. */
  offers: { name: string; priceCents: number }[];
  instagramUrl: string | null;
};

export async function seoProfile(studio: Studio): Promise<SeoProfile> {
  const [locations, spans, offers] = await Promise.all([
    db.location.findMany({ where: { studioId: studio.id, isActive: true }, orderBy: { createdAt: "asc" }, select: { address: true } }),
    studio.vertical === "VENUES"
      ? db.spaceHours.findMany({ where: { space: { studioId: studio.id, isActive: true } }, select: { weekday: true, startMin: true, endMin: true } })
      : studio.vertical === "APPOINTMENTS"
        ? db.workingHours.findMany({ where: { studioId: studio.id }, select: { weekday: true, startMin: true, endMin: true } })
        : Promise.resolve([]),
    studio.vertical === "APPOINTMENTS"
      ? db.service.findMany({ where: { studioId: studio.id, isActive: true }, orderBy: { position: "asc" }, take: 20, select: { name: true, priceCents: true } })
      : studio.vertical === "CLASSES"
        ? db.classPack.findMany({ where: { studioId: studio.id, isActive: true }, orderBy: { priceCents: "asc" }, take: 10, select: { name: true, priceCents: true } })
        : Promise.resolve([]),
  ]);

  const byDay = new Map<number, { start: number; end: number }>();
  for (const s of spans) {
    const cur = byDay.get(s.weekday);
    byDay.set(s.weekday, cur ? { start: Math.min(cur.start, s.startMin), end: Math.max(cur.end, s.endMin) } : { start: s.startMin, end: s.endMin });
  }
  const hours = [1, 2, 3, 4, 5, 6, 0]
    .filter((d) => byDay.has(d))
    .map((d) => ({ weekday: d, open: hhmm(byDay.get(d)!.start), close: hhmm(Math.min(byDay.get(d)!.end, 24 * 60 - 1)) }));

  const handle = studio.instagram?.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, "");

  return {
    studio,
    url: publicUrl(studio),
    address: locations.find((l) => l.address)?.address ?? null,
    hours,
    offers,
    instagramUrl: handle ? `https://www.instagram.com/${handle}` : null,
  };
}

/** Title and description: what a search result shows. */
export function seoMetadata(profile: SeoProfile): Metadata {
  const { studio } = profile;
  const en = studio.locale === "en";
  const rubro = RUBRO[studio.vertical];
  const area = studio.seoArea?.trim();
  const title = `${studio.name}${area ? ` · ${area}` : ""} | ${en ? rubro.en : rubro.es}`;
  const description =
    studio.about?.trim().slice(0, 160) ||
    (en
      ? `${studio.name}${area ? ` in ${area}` : ""}. See prices and free times and book online in a minute.`
      : `${studio.name}${area ? ` en ${area}` : ""}. Mirá precios y horarios libres y reservá online en un minuto.`);
  const image = studio.logoUrl ? new URL(studio.logoUrl, profile.url).toString() : undefined;
  return {
    title,
    description,
    alternates: { canonical: profile.url },
    robots: { index: true, follow: true },
    openGraph: {
      title,
      description,
      url: profile.url,
      siteName: studio.name,
      type: "website",
      locale: en ? "en_US" : "es_UY",
      ...(image ? { images: [{ url: image }] } : {}),
    },
  };
}

/** schema.org data for the page, as a plain object to serialise into a script tag. */
export function seoJsonLd(profile: SeoProfile) {
  const { studio } = profile;
  const rubro = RUBRO[studio.vertical];
  const area = studio.seoArea?.trim();
  return {
    "@context": "https://schema.org",
    "@type": rubro.type,
    name: studio.name,
    url: profile.url,
    ...(studio.about ? { description: studio.about } : {}),
    ...(studio.logoUrl ? { image: new URL(studio.logoUrl, profile.url).toString(), logo: new URL(studio.logoUrl, profile.url).toString() } : {}),
    ...(studio.whatsappNumber ? { telephone: studio.whatsappNumber } : {}),
    ...(profile.address || area
      ? {
          address: {
            "@type": "PostalAddress",
            ...(profile.address ? { streetAddress: profile.address } : {}),
            ...(area ? { addressLocality: area } : {}),
            addressCountry: studio.currency === "UYU" ? "UY" : studio.currency === "ARS" ? "AR" : undefined,
          },
        }
      : {}),
    ...(area ? { areaServed: area } : {}),
    ...(profile.instagramUrl ? { sameAs: [profile.instagramUrl] } : {}),
    ...(profile.hours.length
      ? {
          openingHoursSpecification: profile.hours.map((h) => ({
            "@type": "OpeningHoursSpecification",
            dayOfWeek: `https://schema.org/${DAYS[h.weekday]}`,
            opens: h.open,
            closes: h.close,
          })),
        }
      : {}),
    ...(profile.offers.length
      ? {
          makesOffer: profile.offers.map((o) => ({
            "@type": "Offer",
            itemOffered: { "@type": "Service", name: o.name },
            price: (o.priceCents / 100).toFixed(0),
            priceCurrency: studio.currency,
          })),
        }
      : {}),
    potentialAction: {
      "@type": "ReserveAction",
      target: { "@type": "EntryPoint", urlTemplate: profile.url, actionPlatform: ["https://schema.org/DesktopWebPlatform", "https://schema.org/MobileWebPlatform"] },
    },
  };
}

/** "Lunes a viernes" style lines for the visible block. */
export function hoursLines(profile: SeoProfile, locale: string) {
  const names = locale === "en" ? DAYS : DAYS_ES;
  return profile.hours.map((h) => ({ day: names[h.weekday], time: `${h.open} – ${h.close}` }));
}
