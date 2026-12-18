import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { getBrand } from "@/lib/brand/server";

/**
 * The app's manifest for a club: the same app, with the canchas green mascot
 * on the home screen instead of the domain's default. The app layout points
 * a club's pages here; everything else keeps /manifest.webmanifest.
 */
export async function GET() {
  const brand = await getBrand();
  return NextResponse.json(
    {
      name: brand.name,
      short_name: brand.shortName,
      description: "Reservas de canchas y espacios: agenda cancha por cancha, precio por franja y seña al reservar.",
      start_url: `/${routing.defaultLocale}/dashboard`,
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: brand.background,
      theme_color: brand.themeColor,
      lang: "es",
      categories: ["business", "productivity", "sports"],
      icons: [
        { src: "/canchas/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/canchas/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/canchas/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
