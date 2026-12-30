import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { inboxChanged, inboxMark, inboxPass } from "@/lib/notifications/inbox-mark";

export const dynamic = "force-dynamic";

const STAFF = ["OWNER", "ADMIN", "INSTRUCTOR"];

/**
 * The list behind the bell. The panel polls /api/inbox/news and comes here
 * only when that says something changed. Only ever the signed-in person's
 * own items, newest first, and how many are unread.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || !STAFF.includes(user.role)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Read before the list: news landing in between shows up on the next poll.
  const mark = await inboxMark(user.id);
  const [items, unread] = await Promise.all([
    db.inboxItem.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, kind: true, title: true, body: true, url: true, readAt: true, createdAt: true },
    }),
    db.inboxItem.count({ where: { userId: user.id, readAt: null } }),
  ]);
  return NextResponse.json({ items, unread, mark: mark ?? "", pass: inboxPass(user.id) }, { headers: { "Cache-Control": "no-store" } });
}

/** Marks everything, or the given items, as read. */
export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !STAFF.includes(user.role)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.filter((id): id is string => typeof id === "string").slice(0, 100) : null;
  await db.inboxItem.updateMany({
    where: { userId: user.id, readAt: null, ...(ids ? { id: { in: ids } } : {}) },
    data: { readAt: new Date() },
  });
  // So the bell clears on this person's other devices too.
  await inboxChanged(user.id);
  return NextResponse.json({ ok: true });
}
