import "server-only";
import { db } from "@/lib/db";
import { notifyOwners } from "@/lib/notifications";
import { formatMoney } from "@/lib/money";

async function load(enrollmentId: string) {
  return db.courseEnrollment.findUnique({
    where: { id: enrollmentId },
    include: { studio: true, course: { select: { id: true, name: true } }, client: { include: { user: { select: { name: true } } } } },
  });
}

/** Someone signed up from the link: whoever runs the business hears it. */
export async function notifyEnrolled(enrollmentId: string) {
  const e = await load(enrollmentId);
  if (!e) return;
  const en = e.studio.locale === "en";
  const name = e.client.user.name;
  const owed = e.status === "PENDING_PAYMENT" ? formatMoney(e.depositCents, e.studio.currency, e.studio.locale) : null;
  await notifyOwners(e.studioId, {
    url: `/courses/${e.course.id}`,
    template: "course_enrolled",
    subject: en ? `New sign-up — ${e.course.name}` : `Nueva inscripción — ${e.course.name}`,
    body: en
      ? `${name} signed up for ${e.course.name}.${owed ? ` The place is held until the ${owed} deposit is paid.` : ""}`
      : `${name} se anotó a ${e.course.name}.${owed ? ` El lugar queda reservado hasta que pague la seña de ${owed}.` : ""}`,
    relatedType: "CourseEnrollment",
    relatedId: e.id,
  });
}

/** She says the transfer is on its way: the code to match with the receipt. */
export async function notifyCourseTransfer(enrollmentId: string, shortCode: string | null, amountCents: number) {
  const e = await load(enrollmentId);
  if (!e) return;
  const en = e.studio.locale === "en";
  const amount = formatMoney(amountCents, e.studio.currency, e.studio.locale);
  await notifyOwners(e.studioId, {
    url: `/courses/${e.course.id}`,
    template: "course_transfer",
    subject: en ? `Deposit by transfer — ${e.client.user.name}` : `Seña por transferencia — ${e.client.user.name}`,
    body: en
      ? `${e.client.user.name}, ${e.course.name}: ${amount}. Code ${shortCode ?? "—"}. Approve it from the course once it arrives.`
      : `${e.client.user.name}, ${e.course.name}: ${amount}. Código ${shortCode ?? "—"}. Aprobala desde el curso cuando llegue.`,
    relatedType: "CourseEnrollment",
    relatedId: e.id,
  });
}
