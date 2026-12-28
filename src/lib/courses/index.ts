import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { depositMethods } from "@/lib/appointments/methods";
import { findOrCreateClient } from "@/lib/appointments/clients";
import { liveAppointmentFilter } from "@/lib/appointments/availability";
import { coursesIncluded } from "@/lib/brand/pricing";

/*
  Courses: a turnos business teaching a few sessions on fixed dates, with a
  number of places and one price. Whoever gives it has one time: her sessions
  block her appointments and her appointments block her sessions.
*/

type Client = Prisma.TransactionClient | typeof db;
const MINUTE = 60_000;

/**
 * Places that count as taken: confirmed, held and not yet lapsed, or waiting
 * for the business to check a transfer (the hold is lifted then, not lost).
 */
export function takenPlaceFilter(now: Date): Prisma.CourseEnrollmentWhereInput {
  return {
    OR: [
      { status: "CONFIRMED" },
      { status: "PENDING_PAYMENT", holdExpiresAt: { gt: now } },
      { status: "PENDING_PAYMENT", holdExpiresAt: null },
    ],
  };
}

export async function placesTaken(courseId: string, now = new Date(), client: Client = db) {
  return client.courseEnrollment.count({ where: { courseId, ...takenPlaceFilter(now) } });
}

/** Courses still to come or under way, open for sign-ups, for the booking page. */
/** Courses with dates still ahead: what Equipo's one-at-a-time counts. */
export async function activeCourses(studioId: string, now = new Date(), exceptId?: string) {
  return db.course.count({
    where: { studioId, sessions: { some: { startsAt: { gt: now } } }, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
}

/** How many courses she may have running at once: her plan's, or no limit when she pays the extra. */
export function courseLimit(studio: { plan: string; extras: readonly string[] }) {
  if (studio.extras.includes("courses")) return null;
  const included = coursesIncluded(studio.plan);
  // 0 means her plan does not include them; if she still has courses, nothing counts them.
  return included === 0 ? null : included;
}

export async function openCourses(studioId: string, now = new Date()) {
  const courses = await db.course.findMany({
    where: { studioId, isOpen: true, sessions: { some: { startsAt: { gt: now } } } },
    include: {
      sessions: { orderBy: { startsAt: "asc" } },
      staff: { select: { name: true } },
      location: { select: { name: true, address: true } },
    },
  });
  const withPlaces = await Promise.all(
    courses.map(async (c) => ({ ...c, placesLeft: Math.max(0, c.capacity - (await placesTaken(c.id, now))) })),
  );
  // Signing up after the first session has started makes little sense.
  return withPlaces
    .filter((c) => c.sessions[0].startsAt > now)
    .sort((a, b) => a.sessions[0].startsAt.getTime() - b.sessions[0].startsAt.getTime());
}

/** The course session this person gives at any point of [start, end), if any. */
export async function courseSessionAt(staffId: string, start: Date, end: Date, client: Client = db, excludeCourseId?: string) {
  return client.courseSession.findFirst({
    where: {
      staffId,
      startsAt: { lt: end },
      endsAt: { gt: start },
      ...(excludeCourseId ? { courseId: { not: excludeCourseId } } : {}),
    },
    select: { startsAt: true, course: { select: { name: true } } },
    orderBy: { startsAt: "asc" },
  });
}

export type SessionClash = { startsAt: Date; what: "appointment" | "course"; name: string };

/**
 * Whether any of these session times lands on the teacher's appointments or
 * on another course of hers. Nothing is moved: the owner picks another time.
 */
export async function sessionClash(
  studioId: string,
  staffId: string,
  slots: { start: Date; end: Date }[],
  excludeCourseId?: string,
): Promise<SessionClash | null> {
  if (!slots.length) return null;
  const from = new Date(Math.min(...slots.map((s) => s.start.getTime())));
  const to = new Date(Math.max(...slots.map((s) => s.end.getTime())));
  const [appointments, sessions] = await Promise.all([
    db.appointment.findMany({
      where: { studioId, staffId, startsAt: { lt: to }, blockedUntil: { gt: from }, ...liveAppointmentFilter(new Date()) },
      select: { startsAt: true, blockedUntil: true, serviceName: true },
      orderBy: { startsAt: "asc" },
    }),
    db.courseSession.findMany({
      where: { staffId, startsAt: { lt: to }, endsAt: { gt: from }, ...(excludeCourseId ? { courseId: { not: excludeCourseId } } : {}) },
      select: { startsAt: true, endsAt: true, course: { select: { name: true } } },
      orderBy: { startsAt: "asc" },
    }),
  ]);
  for (const s of [...slots].sort((a, b) => a.start.getTime() - b.start.getTime())) {
    const appt = appointments.find((a) => a.startsAt < s.end && a.blockedUntil > s.start);
    if (appt) return { startsAt: appt.startsAt, what: "appointment", name: appt.serviceName };
    const other = sessions.find((o) => o.startsAt < s.end && o.endsAt > s.start);
    if (other) return { startsAt: other.startsAt, what: "course", name: other.course.name };
  }
  return null;
}

export type EnrollResult =
  | { ok: true; token: string; pending: boolean; enrollmentId: string }
  | { ok: false; code: "FULL" | "CLOSED" | "NOT_FOUND" | "ALREADY" };

/**
 * Takes a place. With a seña and a way to pay it, the place is held until
 * holdExpiresAt; otherwise it is confirmed at once. Counted inside the
 * transaction, so two people on the last place cannot both get it.
 */
export async function enroll(opts: {
  studio: {
    id: string;
    holdMinutes: number;
    acceptMercadoPago: boolean;
    acceptTransfer: boolean;
    mpConnectedAt: Date | null;
    whatsappNumber: string | null;
  };
  courseId: string;
  name: string;
  phone: string;
  email?: string | null;
  now?: Date;
}): Promise<EnrollResult> {
  const now = opts.now ?? new Date();
  const course = await db.course.findFirst({
    where: { id: opts.courseId, studioId: opts.studio.id },
    include: { sessions: { orderBy: { startsAt: "asc" }, take: 1 } },
  });
  if (!course) return { ok: false, code: "NOT_FOUND" };
  if (!course.isOpen || !course.sessions[0] || course.sessions[0].startsAt <= now) return { ok: false, code: "CLOSED" };

  const client = await findOrCreateClient(opts.studio.id, { name: opts.name, phone: opts.phone, email: opts.email });
  const methods = depositMethods(opts.studio);
  const depositCents = methods.mp || methods.transfer ? Math.min(course.depositCents, course.priceCents) : 0;
  const pending = depositCents > 0;
  const token = generateToken();

  return db.$transaction(
    async (tx) => {
      /*
        One place per person. Signing up again does not hand out her link:
        anyone can type a phone number, and the link is hers. She already got
        it, and the business can resend it.
      */
      const mine = await tx.courseEnrollment.findFirst({
        where: { courseId: course.id, clientId: client.profile.id, ...takenPlaceFilter(now) },
        select: { id: true },
      });
      if (mine) return { ok: false as const, code: "ALREADY" as const };
      if ((await placesTaken(course.id, now, tx)) >= course.capacity) return { ok: false as const, code: "FULL" as const };

      const created = await tx.courseEnrollment.create({
        data: {
          studioId: opts.studio.id,
          courseId: course.id,
          clientId: client.profile.id,
          status: pending ? "PENDING_PAYMENT" : "CONFIRMED",
          priceCents: course.priceCents,
          depositCents,
          depositStatus: pending ? "PENDING" : "NONE",
          holdExpiresAt: pending ? new Date(now.getTime() + opts.studio.holdMinutes * MINUTE) : null,
          manageTokenHash: hashToken(token),
        },
      });
      return { ok: true as const, token, pending, enrollmentId: created.id };
    },
    { isolationLevel: "Serializable" },
  );
}

export function findEnrollmentByToken(token: string) {
  return db.courseEnrollment.findUnique({
    where: { manageTokenHash: hashToken(token) },
    include: {
      studio: true,
      client: { include: { user: true } },
      course: {
        include: {
          sessions: { orderBy: { startsAt: "asc" } },
          staff: { select: { name: true } },
          location: { select: { name: true, address: true } },
        },
      },
    },
  });
}

/** Lets go of places held for a seña nobody paid. */
export async function expireCourseHolds(studioId: string, now: Date) {
  const { count } = await db.courseEnrollment.updateMany({
    where: { studioId, status: "PENDING_PAYMENT", holdExpiresAt: { lt: now } },
    data: { status: "CANCELLED", cancelledAt: now, cancelReason: "hold_expired" },
  });
  return count;
}
