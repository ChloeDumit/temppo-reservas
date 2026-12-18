import "server-only";
import { db } from "@/lib/db";
import { addDays } from "@/lib/dates";
import { isMixedNow } from "@/lib/verticals-server";

/*
  In a business with turnos and clases, the same person can be booked twice:
  an appointment at the hour she teaches. New appointments already skip her
  classes (availability.ts); this finds the other way round, for the owner to
  sort out by hand: classes in the next weeks whose teacher already has an
  appointment at that time. Nothing is moved or cancelled automatically.
*/
export async function classClashes(
  studio: Parameters<typeof isMixedNow>[0] & { id: string },
  where: { templateId?: string; instanceId?: string },
  days = 30,
): Promise<{ count: number; first: Date | null }> {
  if (!(await isMixedNow(studio))) return { count: 0, first: null };
  const now = new Date();
  const classes = await db.classInstance.findMany({
    where: {
      studioId: studio.id,
      status: "SCHEDULED",
      startsAt: { gt: now, lte: addDays(now, days) },
      instructorId: { not: null },
      ...(where.templateId ? { templateId: where.templateId } : {}),
      ...(where.instanceId ? { id: where.instanceId } : {}),
    },
    select: { startsAt: true, endsAt: true, instructor: { select: { userId: true } } },
    orderBy: { startsAt: "asc" },
  });
  if (!classes.length) return { count: 0, first: null };

  const appointments = await db.appointment.findMany({
    where: {
      studioId: studio.id,
      staffId: { in: [...new Set(classes.map((c) => c.instructor!.userId))] },
      status: { in: ["PENDING_PAYMENT", "CONFIRMED"] },
      startsAt: { lt: classes[classes.length - 1].endsAt },
      endsAt: { gt: classes[0].startsAt },
    },
    select: { staffId: true, startsAt: true, endsAt: true },
  });
  const clashing = classes.filter((c) =>
    appointments.some((a) => a.staffId === c.instructor!.userId && a.startsAt < c.endsAt && a.endsAt > c.startsAt),
  );
  return { count: clashing.length, first: clashing[0]?.startsAt ?? null };
}
