import type { MetadataRoute } from "next";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

/** Crawl the public pages; keep out of the API and the clients' private manage links. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/es/m/", "/en/m/", "/es/mis/", "/en/mis/"] }],
    sitemap: `${proto}://${host}/sitemap.xml`,
  };
}
