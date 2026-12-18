import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

/**
 * A cover or gallery picture of a business's public page. Public, like the
 * page. Each upload gets a new id, so the bytes behind one never change.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const image = await db.studioImage.findUnique({ where: { id }, select: { data: true, mimeType: true } });
  if (!image) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
