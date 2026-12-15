import "server-only";
import { db } from "@/lib/db";

/*
  What each professional brought in, and how it splits with the business.
  The basis is what the client was charged for appointments that happened —
  after any coupon, with the extras — the same figure the reports call
  "Facturado". Cancellations and no-shows bring in nothing to split.

  Each service says what of every appointment goes to the business; the
  professional keeps the rest. A service without an amount is all hers, and
  the owner's own appointments are all the business's.
*/

type Range = { from: Date; to: Date };

/** The business's part of one appointment: the service's amount, never more than was charged. */
export function appointmentBusinessCents(priceCents: number, businessCutCents: number | null | undefined) {
  return Math.min(Math.max(0, businessCutCents ?? 0), priceCents);
}

export type StaffEarnings = {
  staffId: string;
  name: string;
  photoUrl: string | null;
  isOwner: boolean;
  appointments: number;
  billedCents: number;
  businessCents: number;
  staffCents: number;
};

/** One row per professional with appointments in the range or on the team now. */
export async function staffEarnings(studioId: string, range: Range, onlyStaffId?: string): Promise<StaffEarnings[]> {
  const [done, staff] = await Promise.all([
    db.appointment.findMany({
      where: { studioId, status: "COMPLETED", startsAt: { gte: range.from, lt: range.to }, ...(onlyStaffId ? { staffId: onlyStaffId } : {}) },
      select: { staffId: true, priceCents: true, service: { select: { businessCutCents: true } } },
    }),
    db.user.findMany({
      where: { studioId, role: { in: ["OWNER", "ADMIN", "INSTRUCTOR"] }, ...(onlyStaffId ? { id: onlyStaffId } : {}) },
      select: { id: true, name: true, photoUrl: true, role: true, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return staff
    // Someone no longer on the team still shows for a month she worked in.
    .filter((s) => s.isActive || done.some((a) => a.staffId === s.id))
    .map((s) => {
      const isOwner = s.role === "OWNER";
      const hers = done.filter((a) => a.staffId === s.id);
      const billedCents = hers.reduce((sum, a) => sum + a.priceCents, 0);
      const businessCents = isOwner ? billedCents : hers.reduce((sum, a) => sum + appointmentBusinessCents(a.priceCents, a.service?.businessCutCents), 0);
      return {
        staffId: s.id,
        name: s.name,
        photoUrl: s.photoUrl,
        isOwner,
        appointments: hers.length,
        billedCents,
        businessCents,
        staffCents: billedCents - businessCents,
      };
    });
}

/** A professional's own appointments in the range, for her to check line by line. */
export async function staffAppointmentsDone(studioId: string, staffId: string, range: Range) {
  return db.appointment.findMany({
    where: { studioId, staffId, status: "COMPLETED", startsAt: { gte: range.from, lt: range.to } },
    select: {
      id: true,
      startsAt: true,
      serviceName: true,
      priceCents: true,
      service: { select: { businessCutCents: true } },
      client: { select: { user: { select: { name: true } } } },
    },
    orderBy: { startsAt: "desc" },
    take: 200,
  });
}
