import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { brandForHost } from "@/lib/brand/registry";
import { publicPath } from "@/lib/seo/business";
import { studiosWith } from "@/lib/flags";
import { localePath } from "@/i18n/routing";

export const dynamic = "force-dynamic";

/*
  What search engines should find on this host: the landings, and the public
  page of every business on this brand with the Google extra ("seo"). Each
  host lists only its own addresses — a sitemap may not point at another
  domain.
*/
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const brand = brandForHost(host);
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;

  const studios = await db.studio.findMany({
    where: { ...(await studiosWith("seo")), suspendedAt: null, brand: brand.key },
    select: { slug: true, vertical: true, locale: true, updatedAt: true },
  });

  const landings = ["/", "/turnos", "/clases", "/canchas"].map((path) => ({
    url: `${origin}${localePath("es", path === "/" ? "" : path)}`,
    changeFrequency: "monthly" as const,
    priority: path === "/" ? 1 : 0.8,
  }));

  return [
    ...landings,
    ...studios.map((s) => ({
      url: `${origin}${localePath(s.locale, publicPath(s))}`,
      lastModified: s.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
