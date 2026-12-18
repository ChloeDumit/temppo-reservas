import "server-only";
import { db } from "@/lib/db";
import { paymentProvider } from "@/lib/payments";
import { paymentRef } from "@/lib/payments/reference";
import { studioAccessToken } from "@/lib/payments/mercadopago-oauth";
import { marketplaceFeeCents } from "@/lib/payments/fees";
import type { ProviderPaymentStatus } from "@/lib/payments/types";
import { onlineSurchargeFor } from "@/lib/appointments/deposit";
import { generatePaymentCode } from "@/lib/payment-code";
import { placesTaken } from "./index";

/**
 * Taking the seña for a place in a course. Shaped like the court's (see
 * venues/payments.ts): the awkward case is the same one, money arriving after
 * the hold has lapsed. Here the question is only whether a place is left.
 */

export type CourseSettleOutcome = "confirmed" | "confirmed_late" | "paid_too_late" | "rejected" | "ignored";

/** Sends her to Mercado Pago for the seña. Null when it cannot start. */
export async function startCourseDepositCheckout(opts: {
  enrollmentId: string;
  payerEmail: string;
  successUrl: string;
  failureUrl: string;
  notificationUrl: string;
}) {
  const enrollment = await db.courseEnrollment.findUnique({
    where: { id: opts.enrollmentId },
    include: { studio: true, course: { select: { name: true } } },
  });
  if (!enrollment || enrollment.status !== "PENDING_PAYMENT" || enrollment.depositCents <= 0) return null;

  const provider = paymentProvider();
  const studioToken = await studioAccessToken(enrollment.studioId);
  if (!studioToken && !provider.isConfigured()) return null;

  const surchargeCents = onlineSurchargeFor(enrollment.depositCents, enrollment.studio);
  const payment = await db.payment.create({
    data: {
      studioId: enrollment.studioId,
      studentId: enrollment.clientId,
      courseEnrollmentId: enrollment.id,
      amountCents: enrollment.depositCents,
      surchargeCents,
      currency: enrollment.studio.currency,
      method: "MERCADO_PAGO",
      status: "PENDING",
      provider: provider.name,
      collectedByStudio: Boolean(studioToken),
    },
  });

  // The webhook needs to know whose account to read the payment from.
  const notificationUrl = new URL(opts.notificationUrl);
  if (studioToken) notificationUrl.searchParams.set("studio", enrollment.studioId);

  const session = await provider.createCheckout({
    studioId: enrollment.studioId,
    externalReference: paymentRef("course", enrollment.id),
    title: `${enrollment.studio.name} — seña ${enrollment.course.name}`,
    amountCents: enrollment.depositCents,
    ...(surchargeCents ? { surcharge: { title: "Cargo por pago online", amountCents: surchargeCents } } : {}),
    currency: enrollment.studio.currency,
    payerEmail: opts.payerEmail,
    successUrl: opts.successUrl,
    failureUrl: opts.failureUrl,
    notificationUrl: notificationUrl.toString(),
    // A little past the hold, so a card mid-payment as it ends still goes through.
    ...(enrollment.holdExpiresAt ? { expiresAt: new Date(enrollment.holdExpiresAt.getTime() + 5 * 60_000) } : {}),
    ...(studioToken ? { accessToken: studioToken, marketplaceFeeCents: marketplaceFeeCents(enrollment.depositCents) } : {}),
  });

  await db.payment.update({ where: { id: payment.id }, data: { providerPaymentId: session.providerReference } });
  return session.redirectUrl;
}

/** What the provider told us about a seña. Idempotent: webhooks arrive twice. */
export async function settleCourseDeposit(opts: {
  enrollmentId: string;
  providerPaymentId: string;
  status: ProviderPaymentStatus;
  amountCents: number;
  now?: Date;
}): Promise<CourseSettleOutcome> {
  const now = opts.now ?? new Date();
  const enrollment = await db.courseEnrollment.findUnique({
    where: { id: opts.enrollmentId },
    include: {
      course: { select: { capacity: true, name: true } },
      payments: { where: { method: "MERCADO_PAGO" }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!enrollment) return "ignored";

  // The payment this event is about: the one already carrying its id, or the
  // newest checkout still waiting.
  const payment =
    enrollment.payments.find((p) => p.providerPaymentId === opts.providerPaymentId) ??
    enrollment.payments.find((p) => p.status === "PENDING");
  if (!payment) return "ignored";

  // She pays the seña plus any fee passed on; only the seña is income.
  if (opts.amountCents !== payment.amountCents + payment.surchargeCents) {
    console.error(`[courses] amount mismatch for ${payment.id}: provider ${opts.amountCents}`);
    return "ignored";
  }

  if (opts.status === "REJECTED") {
    if (payment.status !== "PENDING") return "ignored";
    // The hold stands until it lapses: a declined card is often retried.
    await db.payment.update({ where: { id: payment.id }, data: { status: "REJECTED", providerPaymentId: opts.providerPaymentId } });
    return "rejected";
  }
  if (opts.status !== "APPROVED") return "ignored";
  if (payment.status === "APPROVED" || enrollment.depositStatus === "PAID") return "ignored";

  const approve = [
    db.payment.update({
      where: { id: payment.id },
      data: { status: "APPROVED", approvedAt: now, providerPaymentId: opts.providerPaymentId },
    }),
    db.transaction.create({
      data: {
        studioId: enrollment.studioId,
        type: "INCOME",
        category: "Señas",
        description: `Curso ${enrollment.course.name}`,
        amountCents: payment.amountCents,
        occurredAt: now,
        paymentId: payment.id,
      },
    }),
  ];

  const lapsed = enrollment.status !== "PENDING_PAYMENT" || Boolean(enrollment.holdExpiresAt && enrollment.holdExpiresAt < now);
  if (lapsed) {
    // Paid as the hold ran out: keep her if a place is still free, else it is owed back.
    const taken = await placesTaken(enrollment.courseId, now);
    if (taken >= enrollment.course.capacity) {
      await db.$transaction([
        ...approve,
        db.courseEnrollment.update({
          where: { id: enrollment.id },
          data: { depositStatus: "REFUNDED", status: "CANCELLED", cancelledAt: enrollment.cancelledAt ?? now, cancelReason: "hold_expired" },
        }),
      ]);
      return "paid_too_late";
    }
  }

  await db.$transaction([
    ...approve,
    db.courseEnrollment.update({
      where: { id: enrollment.id },
      data: { status: "CONFIRMED", depositStatus: "PAID", holdExpiresAt: null, cancelledAt: null, cancelReason: null },
    }),
  ]);
  return lapsed ? "confirmed_late" : "confirmed";
}

/** She says the transfer is on its way: a short code to quote with the receipt. */
export async function submitCourseTransfer(enrollmentId: string, now = new Date()) {
  const enrollment = await db.courseEnrollment.findUnique({ where: { id: enrollmentId }, include: { studio: true } });
  if (!enrollment || enrollment.status !== "PENDING_PAYMENT" || enrollment.depositCents <= 0) return null;

  const existing = await db.payment.findFirst({
    where: { courseEnrollmentId: enrollment.id, method: "BANK_TRANSFER", status: "PENDING" },
  });
  if (existing) return existing;

  /*
    A transfer takes longer than a card, and the business checks it by hand:
    once she says it is on its way, her place waits for that check instead
    of lapsing under her.
  */
  const [payment] = await db.$transaction([
    db.payment.create({
      data: {
        studioId: enrollment.studioId,
        studentId: enrollment.clientId,
        courseEnrollmentId: enrollment.id,
        amountCents: enrollment.depositCents,
        currency: enrollment.studio.currency,
        method: "BANK_TRANSFER",
        status: "PENDING",
        shortCode: generatePaymentCode(),
        createdAt: now,
      },
    }),
    db.courseEnrollment.update({ where: { id: enrollment.id }, data: { holdExpiresAt: null } }),
  ]);
  return payment;
}

/** The business saw the receipt: the place is hers. */
export async function approveCourseTransfer(studioId: string, paymentId: string, approvedById: string, now = new Date()) {
  const payment = await db.payment.findFirst({ where: { id: paymentId, studioId }, include: { courseEnrollment: true } });
  if (!payment?.courseEnrollment || payment.status !== "PENDING") return false;

  const course = await db.course.findUnique({ where: { id: payment.courseEnrollment.courseId }, select: { name: true } });
  await db.$transaction([
    db.payment.update({ where: { id: payment.id }, data: { status: "APPROVED", approvedAt: now, approvedById } }),
    db.transaction.create({
      data: {
        studioId,
        type: "INCOME",
        category: "Señas",
        description: `Curso ${course?.name ?? ""}`.trim(),
        amountCents: payment.amountCents,
        occurredAt: now,
        paymentId: payment.id,
      },
    }),
    db.courseEnrollment.update({
      where: { id: payment.courseEnrollment.id },
      data: { status: "CONFIRMED", depositStatus: "PAID", holdExpiresAt: null },
    }),
  ]);
  return true;
}
