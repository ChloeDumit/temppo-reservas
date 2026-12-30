import { NextRequest, NextResponse } from "next/server";
import { inboxMark, readInboxPass } from "@/lib/notifications/inbox-mark";

export const dynamic = "force-dynamic";

/**
 * What the bell polls: whether the inbox changed since the mark it holds.
 * Must never query the database. A panel open all day would keep it awake,
 * which is what this route exists to avoid.
 */
export async function GET(request: NextRequest) {
  const userId = readInboxPass(request.headers.get("x-inbox-pass"));
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const mark = await inboxMark(userId);
  // No marks here: say yes, and the panel loads the list as it always did.
  const changed = mark === null || mark !== request.headers.get("x-inbox-mark");
  return NextResponse.json({ changed }, { headers: { "Cache-Control": "no-store" } });
}
