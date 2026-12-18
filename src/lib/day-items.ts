import "server-only";
import type { Vertical } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

/*
  Everything a business has on between two moments, whatever product it
  belongs to, as one list: appointments, classes and court rentals. Used where
  a business with more than one product sees its day in one place — the home
  page and the shared day view.
*/

export type DayItem = {
  kind: Vertical;
  id: string;
  startsAt: Date;
  endsAt: Date;
  /** The service, the class or the court. */
  title: string;
  /** The client, or how many are booked into a class. */
  detail: string;
  /** Who does it: the professional or the teacher. Null for a court. */
  personId: string | null;
  personName: string | null;
  /** The court, for a rental. */
  spaceId: string | null;
  colorHex: string | null;
  /** Where staff open it. */
  href: string;
};

export async function dayItems(
  studioId: string,
  kinds: Vertical[],
  from: Date,
  to: Date,
  opts: { personId?: string; locale?: string } = {},
): Promise<DayItem[]> {
  const en = opts.locale === "en";
  const [appointments, classes, rentals] = await Promise.all([
    kinds.includes("APPOINTMENTS")
      ? db.appointment.findMany({
          where: {
            studioId,
            startsAt: { gte: from, lt: to },
            status: { in: ["PENDING_PAYMENT", "CONFIRMED", "COMPLETED", "NO_SHOW"] },
            ...(opts.personId ? { staffId: opts.personId } : {}),
          },
          include: { client: { include: { user: { select: { name: true } } } }, staff: { select: { name: true } }, service: { select: { colorHex: true } } },
          orderBy: { startsAt: "asc" },
        })
      : [],
    kinds.includes("CLASSES")
      ? db.classInstance.findMany({
          where: {
            studioId,
            status: "SCHEDULED",
            startsAt: { gte: from, lt: to },
            ...(opts.personId ? { instructor: { userId: opts.personId } } : {}),
          },
          include: {
            instructor: { include: { user: { select: { id: true, name: true } } } },
            _count: { select: { bookings: { where: { status: { in: ["BOOKED", "ATTENDED"] } } } } },
          },
          orderBy: { startsAt: "asc" },
        })
      : [],
    kinds.includes("VENUES") && !opts.personId
      ? db.rental.findMany({
          where: { studioId, startsAt: { gte: from, lt: to }, status: { in: ["PENDING_PAYMENT", "CONFIRMED", "NO_SHOW"] } },
          orderBy: { startsAt: "asc" },
        })
      : [],
  ]);

  const items: DayItem[] = [
    ...appointments.map((a) => ({
      kind: "APPOINTMENTS" as const,
      id: a.id,
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      title: a.serviceName,
      detail: a.client.user.name,
      personId: a.staffId,
      personName: a.staff.name,
      spaceId: null,
      colorHex: a.service?.colorHex ?? null,
      href: "/agenda",
    })),
    ...classes.map((c) => ({
      kind: "CLASSES" as const,
      id: c.id,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      title: c.name,
      detail: en ? `${c._count.bookings} of ${c.capacity}` : `${c._count.bookings} de ${c.capacity}`,
      personId: c.instructor?.user.id ?? null,
      personName: c.instructor?.user.name ?? null,
      spaceId: null,
      colorHex: c.colorHex,
      href: `/schedule/${c.id}`,
    })),
    ...rentals.map((r) => ({
      kind: "VENUES" as const,
      id: r.id,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      title: r.spaceName,
      detail: r.contactName,
      personId: null,
      personName: null,
      spaceId: r.spaceId,
      colorHex: null,
      href: `/rentals`,
    })),
  ];
  return items.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
