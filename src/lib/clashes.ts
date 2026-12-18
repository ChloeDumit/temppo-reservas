import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { occurrencesOf } from "@/lib/classes";
import { isMixedNow } from "@/lib/verticals-server";
import { liveAppointmentFilter } from "@/lib/appointments/availability";

/*
  In a business with turnos and clases, one person can do both: see clients
  one to one and teach a class. Her time is one time. An appointment never
  lands on a class she teaches, and a class never lands on her appointments.
  Each side refuses; nothing is moved or cancelled for her.

  Only while the business is mixed: a business with one product never reads
  any of this.
*/

type Client = Prisma.TransactionClient | typeof db;
type MixedStudio = Parameters<typeof isMixedNow>[0] & { id: string };

/** How far ahead a recurring class is checked against appointments. */
const TEMPLATE_HORIZON_DAYS = 120;


/** The class this person teaches at any point of [start, end), if there is one. */
export async function teachingAt(
  studioId: string,
  staffUserId: string,
  start: Date,
  end: Date,
  client: Client = db,
): Promise<{ name: string; startsAt: Date } | null> {
  const studio = await client.studio.findUnique({ where: { id: studioId }, select: { vertical: true, verticals: true, extras: true } });
  if (!studio || !(await isMixedNow(studio))) return null;
  return client.classInstance.findFirst({
    where: {
      studioId,
      status: "SCHEDULED",
      instructor: { userId: staffUserId },
      startsAt: { lt: end },
      endsAt: { gt: start },
    },
    select: { name: true, startsAt: true },
    orderBy: { startsAt: "asc" },
  });
}

export type ClassClash = { startsAt: Date; count: number; teacher: string };

/**
 * The first appointment the teacher already has during any of these class
 * times, and how many of those times have one.
 */
async function appointmentsDuring(
  studio: MixedStudio,
  instructorId: string | null | undefined,
  slots: { start: Date; end: Date }[],
): Promise<ClassClash | null> {
  if (!instructorId || !slots.length || !(await isMixedNow(studio))) return null;
  const instructor = await db.instructorProfile.findFirst({
    where: { id: instructorId, user: { studioId: studio.id } },
    select: { userId: true, user: { select: { name: true } } },
  });
  if (!instructor) return null;

  const appointments = await db.appointment.findMany({
    where: {
      studioId: studio.id,
      staffId: instructor.userId,
      ...liveAppointmentFilter(new Date()),
      startsAt: { lt: slots[slots.length - 1].end },
      endsAt: { gt: slots[0].start },
    },
    select: { startsAt: true, endsAt: true },
    orderBy: { startsAt: "asc" },
  });
  const hit = slots.filter((s) => appointments.some((a) => a.startsAt < s.end && a.endsAt > s.start));
  if (!hit.length) return null;
  const first = appointments.find((a) => a.startsAt < hit[0].end && a.endsAt > hit[0].start)!;
  return { startsAt: first.startsAt, count: hit.length, teacher: instructor.user.name };
}

/** A recurring class, as it would be saved: does it land on its teacher's appointments? */
export async function templateClash(
  studio: MixedStudio & { timezone: string },
  template: {
    weekdays: number[];
    startTime: string;
    startDate: Date;
    endDate: Date | null;
    durationMins: number;
    instructorId: string | null;
  },
  now = new Date(),
): Promise<ClassClash | null> {
  if (!template.instructorId) return null;
  const slots = occurrencesOf(template, studio.timezone, now, TEMPLATE_HORIZON_DAYS).map((start) => ({
    start,
    end: new Date(start.getTime() + template.durationMins * 60_000),
  }));
  return appointmentsDuring(studio, template.instructorId, slots);
}

/** A single class, as it would be saved. */
export async function oneClassClash(
  studio: MixedStudio,
  instructorId: string | null | undefined,
  start: Date,
  end: Date,
): Promise<ClassClash | null> {
  return appointmentsDuring(studio, instructorId, [{ start, end }]);
}
