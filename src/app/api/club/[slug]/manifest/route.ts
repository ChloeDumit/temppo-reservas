import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizeHex } from "@/lib/color";
import { localePath, routing } from "@/i18n/routing";
import { clubIconUrl, shortClubName } from "@/lib/venues/club-app";

/** The manifest behind a club's page, so saving it to a phone saves the club. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const club = await db.studio.findUnique({
    where: { slug },
    select: { slug: true, name: true, logoUrl: true, accentColor: true, vertical: true, suspendedAt: true },
  });
  if (!club || club.vertical !== "VENUES" || club.suspendedAt) return new NextResponse(null, { status: 404 });

  const asked = request.nextUrl.searchParams.get("locale");
  const locale = routing.locales.includes(asked as never) ? asked! : routing.defaultLocale;
  const page = localePath(locale, `/r/${club.slug}`);

  return NextResponse.json(
    {
      id: `/r/${club.slug}`,
      name: club.name,
      short_name: shortClubName(club.name),
      start_url: page,
      // The whole site: a booking's own link (/m/…) opens inside too.
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: "#ffffff",
      theme_color: normalizeHex(club.accentColor ?? ""),
      lang: locale,
      icons: [
        { src: clubIconUrl(club, 192), sizes: "192x192", type: "image/png", purpose: "any" },
        { src: clubIconUrl(club, 512), sizes: "512x512", type: "image/png", purpose: "any" },
        {
          src: club.logoUrl ? clubIconUrl(club, 512) : "/canchas/icon-maskable.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" } },
  );
}
