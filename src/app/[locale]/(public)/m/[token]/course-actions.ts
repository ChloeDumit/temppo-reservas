"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { findEnrollmentByToken } from "@/lib/courses";
import { startCourseDepositCheckout, submitCourseTransfer } from "@/lib/courses/payments";
import { notifyCourseTransfer } from "@/lib/courses/notify";
import { localePath } from "@/i18n/routing";

export type CourseManageState = { error?: string } | null;

/** The site this request arrived on, so a return URL points back at it. */
async function baseUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return process.env.APP_URL || (host ? `${proto}://${host}` : "http://localhost:3000");
}

/**
 * Pays the seña for a course place, by card or by saying a transfer is on its
 * way. The token only finds the enrollment: the amount comes from the row.
 */
export async function payCourseAction(_prev: CourseManageState, formData: FormData): Promise<CourseManageState> {
  const token = String(formData.get("token") ?? "");
  const method = String(formData.get("method") ?? "transfer");

  const enrollment = await findEnrollmentByToken(token);
  if (!enrollment || enrollment.status !== "PENDING_PAYMENT") return { error: "generic" };
  if (enrollment.holdExpiresAt && enrollment.holdExpiresAt <= new Date()) return { error: "expired" };

  if (method === "transfer") {
    const payment = await submitCourseTransfer(enrollment.id);
    if (!payment) return { error: "generic" };
    await notifyCourseTransfer(enrollment.id, payment.shortCode, payment.amountCents).catch((error) =>
      console.error("[course] transfer notice failed", error),
    );
    revalidatePath(`/[locale]/(public)/m/[token]`, "page");
    return null;
  }

  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "generic" };

  const base = await baseUrl();
  const back = `${base}${localePath(enrollment.studio.locale, `/m/${token}`)}`;
  const url = await startCourseDepositCheckout({
    enrollmentId: enrollment.id,
    payerEmail: email,
    successUrl: `${back}?paid=1`,
    failureUrl: back,
    notificationUrl: `${base}/api/payments/webhook`,
  }).catch((error) => {
    console.error("[course] checkout failed", error);
    return null;
  });
  if (!url) return { error: "generic" };

  redirect(url);
}
