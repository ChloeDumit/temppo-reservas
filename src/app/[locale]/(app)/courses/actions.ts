"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth/guards";
import type { SessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { formatDateTime, wallTimeToUtc } from "@/lib/dates";
import { parseMoneyToCents } from "@/lib/money";
import { isOn } from "@/lib/flags";
import { activeCourses, courseLimit, placesTaken, sessionClash } from "@/lib/courses";
import { approveCourseTransfer } from "@/lib/courses/payments";

const LIST = "/[locale]/(app)/courses";
const DETAIL = "/[locale]/(app)/courses/[id]";

export type CourseState = { ok?: boolean; message?: string; id?: string } | null;

const fail = (message: string): CourseState => ({ ok: false, message });

/** Only an appointment business that has the extra. */
async function assertCourses(): Promise<SessionUser> {
  const user = await assertAdmin();
  if (user.studio.vertical !== "APPOINTMENTS" || !(await isOn(user.studio, "courses"))) {
    throw new Error("Courses are not enabled for this business");
  }
  return user;
}

const schema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(2000).optional(),
  staffId: z.string().min(1),
  locationId: z.string().optional(),
  capacity: z.coerce.number().int().min(1).max(500),
  price: z.string(),
  deposit: z.string().optional(),
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/**
 * Creates or edits a course. Its sessions are fixed once someone signed up:
 * she enrolled for those dates. Price and seña can change, but only for
 * whoever signs up next; each enrollment keeps what she agreed to.
 */
export async function saveCourseAction(_prev: CourseState, formData: FormData): Promise<CourseState> {
  const user = await assertCourses();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Revisá el nombre, quién lo da y el cupo.");
  const v = parsed.data;
  const studio = user.studio;

  const priceCents = parseMoneyToCents(v.price);
  if (priceCents === null || priceCents < 0) return fail("Revisá el precio.");
  const depositCents = v.deposit?.trim() ? parseMoneyToCents(v.deposit) : 0;
  if (depositCents === null || depositCents < 0) return fail("Revisá la seña.");
  if (depositCents > priceCents) return fail("La seña no puede ser más que el precio.");

  const teacher = await db.user.findFirst({
    where: { id: v.staffId, studioId: studio.id, isActive: true, role: { in: ["OWNER", "ADMIN", "INSTRUCTOR"] } },
    select: { id: true, name: true },
  });
  if (!teacher) return fail("Elegí quién da el curso.");

  const locationId = v.locationId
    ? ((await db.location.findFirst({ where: { id: v.locationId, studioId: studio.id }, select: { id: true } }))?.id ?? null)
    : null;

  const existing = v.id
    ? await db.course.findFirst({ where: { id: v.id, studioId: studio.id }, include: { sessions: { orderBy: { startsAt: "asc" } } } })
    : null;
  if (v.id && !existing) return fail("Ese curso ya no existe.");

  const enrolled = existing
    ? await db.courseEnrollment.count({ where: { courseId: existing.id, status: { not: "CANCELLED" } } })
    : 0;
  const locked = enrolled > 0;

  if (locked && existing && existing.staffId !== teacher.id) {
    return fail("Ya hay gente anotada: no se puede cambiar quién lo da.");
  }
  if (existing) {
    const taken = await placesTaken(existing.id);
    if (v.capacity < taken) return fail(`Ya hay ${taken} lugares tomados: el cupo no puede ser menos.`);
  }

  // The sessions, as typed: date, start and end, in the business's own time.
  let slots: { start: Date; end: Date }[] = [];
  if (!locked) {
    const days = formData.getAll("sessionDate").map(String);
    const starts = formData.getAll("sessionStart").map(String);
    const ends = formData.getAll("sessionEnd").map(String);
    for (let i = 0; i < days.length; i++) {
      if (!days[i] && !starts[i] && !ends[i]) continue;
      if (!DAY.test(days[i]) || !TIME.test(starts[i] ?? "") || !TIME.test(ends[i] ?? "")) {
        return fail("Completá fecha, inicio y fin de cada encuentro.");
      }
      const start = wallTimeToUtc(days[i], starts[i], studio.timezone);
      const end = wallTimeToUtc(days[i], ends[i], studio.timezone);
      if (end <= start) return fail("Cada encuentro tiene que terminar después de empezar.");
      slots.push({ start, end });
    }
    if (!slots.length) return fail("Agregá al menos un encuentro.");
    if (slots.length > 60) return fail("Son demasiados encuentros para un curso.");
    slots.sort((a, b) => a.start.getTime() - b.start.getTime());
    for (let i = 1; i < slots.length; i++) {
      if (slots[i].start < slots[i - 1].end) return fail("Hay dos encuentros que se pisan.");
    }
    if (slots[0].start <= new Date() && !existing) return fail("El primer encuentro tiene que ser más adelante.");

    // Her time is one: refuse what lands on her appointments or another course.
    const clash = await sessionClash(studio.id, teacher.id, slots, existing?.id);
    if (clash) {
      const when = formatDateTime(clash.startsAt, studio.timezone, "es");
      return fail(
        clash.what === "appointment"
          ? `${teacher.name} tiene un turno (${clash.name}) el ${when}. Elegí otro horario o mové el turno.`
          : `${teacher.name} ya da «${clash.name}» el ${when}.`,
      );
    }
  } else if (existing) {
    slots = existing.sessions.map((s) => ({ start: s.startsAt, end: s.endsAt }));
  }

  // Equipo runs one course at a time: another can start once this one is over.
  const limit = courseLimit(studio);
  if (limit !== null && slots.some((s) => s.start > new Date()) && (await activeCourses(studio.id, new Date(), existing?.id)) >= limit) {
    return fail(
      `Tu plan incluye ${limit === 1 ? "1 curso" : `${limit} cursos`} a la vez: cuando termine el que tenés, podés armar el siguiente. Para tener varios a la vez, pasate al plan Salón desde Mi plan.`,
    );
  }

  const data = {
    name: v.name,
    description: v.description || null,
    staffId: teacher.id,
    locationId,
    capacity: v.capacity,
    priceCents,
    depositCents: depositCents ?? 0,
  };

  let id: string;
  if (existing) {
    await db.$transaction(async (tx) => {
      await tx.course.update({ where: { id: existing.id }, data });
      if (!locked) {
        await tx.courseSession.deleteMany({ where: { courseId: existing.id } });
        await tx.courseSession.createMany({
          data: slots.map((s) => ({ courseId: existing.id, studioId: studio.id, staffId: teacher.id, startsAt: s.start, endsAt: s.end })),
        });
      }
    });
    id = existing.id;
  } else {
    const course = await db.course.create({
      data: {
        ...data,
        studioId: studio.id,
        sessions: { create: slots.map((s) => ({ studioId: studio.id, staffId: teacher.id, startsAt: s.start, endsAt: s.end })) },
      },
    });
    id = course.id;
  }

  await recordAudit({
    studioId: studio.id,
    actorId: user.id,
    action: existing ? "course.update" : "course.create",
    entityType: "Course",
    entityId: id,
    metadata: { name: v.name, sessions: slots.length, priceCents, depositCents, capacity: v.capacity },
  });
  revalidatePath(LIST, "page");
  revalidatePath(DETAIL, "page");
  // A new course opens on its own page, where its link and sign-ups live.
  if (!existing) redirect(`/courses/${id}`);
  return { ok: true, id, message: "Curso guardado." };
}

/** Opens or closes sign-ups. Whoever is already in stays in. */
export async function toggleCourseOpenAction(formData: FormData) {
  const user = await assertCourses();
  const id = String(formData.get("id") ?? "");
  const course = await db.course.findFirst({ where: { id, studioId: user.studioId } });
  if (!course) return;
  await db.course.update({ where: { id }, data: { isOpen: !course.isOpen } });
  revalidatePath(LIST, "page");
  revalidatePath(DETAIL, "page");
}

/** Only a course nobody signed up for can go; otherwise close it. */
export async function deleteCourseAction(_prev: CourseState, formData: FormData): Promise<CourseState> {
  const user = await assertCourses();
  const id = String(formData.get("id") ?? "");
  const course = await db.course.findFirst({ where: { id, studioId: user.studioId }, include: { _count: { select: { enrollments: true } } } });
  if (!course) return fail("Ese curso ya no existe.");
  if (course._count.enrollments > 0) return fail("Ya tiene inscripciones: cerrá la inscripción en vez de borrarlo.");
  await db.course.delete({ where: { id } });
  await recordAudit({ studioId: user.studioId, actorId: user.id, action: "course.delete", entityType: "Course", entityId: id, metadata: { name: course.name } });
  revalidatePath(LIST, "page");
  return { ok: true, message: "Curso borrado." };
}

/** The receipt checked out: her place is confirmed. */
export async function approveCourseTransferAction(formData: FormData) {
  const user = await assertCourses();
  const paymentId = String(formData.get("paymentId") ?? "");
  const ok = await approveCourseTransfer(user.studioId, paymentId, user.id);
  if (ok) {
    await recordAudit({ studioId: user.studioId, actorId: user.id, action: "course.transfer_approve", entityType: "Payment", entityId: paymentId });
  }
  revalidatePath(DETAIL, "page");
}

/** Takes someone off the course. Any money back is settled with her directly. */
export async function cancelEnrollmentAction(formData: FormData) {
  const user = await assertCourses();
  const id = String(formData.get("enrollmentId") ?? "");
  const enrollment = await db.courseEnrollment.findFirst({ where: { id, studioId: user.studioId, status: { not: "CANCELLED" } } });
  if (!enrollment) return;
  await db.$transaction([
    db.courseEnrollment.update({
      where: { id },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "staff", holdExpiresAt: null },
    }),
    // A transfer still waiting to be checked will not be.
    db.payment.updateMany({ where: { courseEnrollmentId: id, status: "PENDING" }, data: { status: "REJECTED" } }),
  ]);
  await recordAudit({ studioId: user.studioId, actorId: user.id, action: "course.enrollment_cancel", entityType: "CourseEnrollment", entityId: id });
  revalidatePath(DETAIL, "page");
}
