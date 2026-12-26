import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { normalizeHex } from "@/lib/color";

const SIZES = [180, 192, 512];

/**
 * A club's logo as a phone icon: square, opaque and with room around it, since
 * phones crop icons to their own shape and paint transparency black.
 *
 * The background continues the logo's own when it has one. A see-through logo
 * goes on white, or on the club's colour when the logo itself is light.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const asked = Number(request.nextUrl.searchParams.get("size"));
  const size = SIZES.includes(asked) ? asked : 192;

  const club = await db.studio.findUnique({ where: { slug }, select: { id: true, accentColor: true, vertical: true } });
  const logo = club?.vertical === "VENUES" ? await db.studioLogo.findUnique({ where: { studioId: club.id } }) : null;
  if (!club || !logo) return new NextResponse(null, { status: 404 });

  try {
    const source = Buffer.from(logo.data);
    const background = await backgroundFor(source, normalizeHex(club.accentColor ?? ""));
    const inner = Math.round(size * 0.74);
    const mark = await sharp(source).resize(inner, inner, { fit: "contain", background: "#00000000" }).png().toBuffer();
    const icon = await sharp({ create: { width: size, height: size, channels: 3, background } })
      .composite([{ input: mark, gravity: "center" }])
      .png()
      .toBuffer();
    return new NextResponse(new Uint8Array(icon), {
      headers: {
        "Content-Type": "image/png",
        // The address carries the logo's version, so a new logo is a new address.
        "Cache-Control": "public, max-age=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[club icon]", error);
    return NextResponse.redirect(new URL("/canchas/icon-192.png", request.url));
  }
}

async function backgroundFor(source: Buffer, accent: string) {
  const { data, info } = await sharp(source)
    .resize(32, 32, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];

  const corners = [at(1, 1), at(30, 1), at(1, 30), at(30, 30)];
  if (corners.every((c) => c[3] > 250)) {
    const [r, g, b] = [0, 1, 2].map((i) => Math.round(corners.reduce((sum, c) => sum + c[i], 0) / 4));
    return { r, g, b };
  }

  let light = 0;
  let seen = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    seen++;
    if (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] > 200) light++;
  }
  return seen > 0 && light / seen > 0.6 ? accent : "#ffffff";
}
