"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { localePath } from "@/i18n/routing";
import { isOn } from "@/lib/flags";
import { enroll } from "@/lib/courses";
import { notifyEnrolled } from "@/lib/courses/notify";

const schema = z.object({
  slug: z.string().min(1),
  courseId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .min(6)
    .max(30)
    .refine((p) => p.replace(/\D/g, "").length >= 7),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email()]).optional(),
});

export type EnrollState = { error?: string } | null;

/**
 * Signing up for a course from its public page. No account: name and phone
 * are who she is. She lands on her own link, where the seña is paid.
 */
export async function enrollAction(_prev: EnrollState, formData: FormData): Promise<EnrollState> {
  // A field people never see; bots fill it in.
  if (String(formData.get("website") ?? "").trim() !== "") return { error: "generic" };

  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "phone" ? "phone" : field === "email" ? "email" : field === "name" ? "name" : "generic" };
  }
  const v = parsed.data;

  const studio = await db.studio.findUnique({ where: { slug: v.slug } });
  if (!studio || studio.vertical !== "APPOINTMENTS" || studio.suspendedAt || !(await isOn(studio, "courses"))) {
    return { error: "generic" };
  }

  const result = await enroll({ studio, courseId: v.courseId, name: v.name, phone: v.phone, email: v.email || null });
  if (!result.ok) return { error: result.code };

  await recordAudit({
    studioId: studio.id,
    actorLabel: v.name,
    action: "course.enroll_public",
    entityType: "CourseEnrollment",
    entityId: result.enrollmentId,
    metadata: { courseId: v.courseId, pending: result.pending },
  });
  await notifyEnrolled(result.enrollmentId).catch((error) => console.error("[course] notify failed", error));

  // Relative, so it stays on the host she is on.
  redirect(`${localePath(studio.locale, `/m/${result.token}`)}?new=1`);
}
