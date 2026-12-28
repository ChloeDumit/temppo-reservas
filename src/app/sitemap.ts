import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { brandForHost } from "@/lib/brand/registry";
import { localePath } from "@/i18n/routing";

export const dynamic = "force-dynamic";

/*
  What search engines should find on this host: its landings. Each host lists
  only its own addresses — a sitemap may not point at another domain.
*/
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const brand = brandForHost(host);
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;


  const landings = ["/", "/turnos", "/clases", "/canchas"].map((path) => ({
    url: `${origin}${localePath("es", path === "/" ? "" : path)}`,
    changeFrequency: "monthly" as const,
    priority: path === "/" ? 1 : 0.8,
  }));

  // Business pages were listed only with "Tu página en Google", now withdrawn.
  return landings;
}
