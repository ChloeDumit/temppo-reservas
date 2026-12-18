import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { paymentProvider, verifyMercadoPagoSignature } from "@/lib/payments";
import {
  recordAuthorizedPayment,
  resolveBillingTopic,
  syncPreapproval,
  verifyBillingSignature,
} from "@/lib/billing";
import { recordAudit } from "@/lib/audit";
import { notifyPreferred } from "@/lib/notifications";
import { parsePaymentRef } from "@/lib/payments/reference";
import { settleRentalDeposit } from "@/lib/venues/payments";
import { afterRentalSettled } from "@/lib/venues/notify";
import { settleCourseDeposit } from "@/lib/courses/payments";
import { settleDeposit } from "@/lib/appointments/payments";
import { afterDepositSettled } from "@/lib/appointments/notify";
import { studioAccessToken } from "@/lib/payments/mercadopago-oauth";
import { settlePlatformCharge } from "@/lib/billing/beauty-server";

export const dynamic = "force-dynamic";

/**
 * Provider callback. The body is untrusted — it only tells us which payment to
 * go and read. Everything acted on comes from the provider's own API.
 */
export async function POST(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const dataId = (payload as { data?: { id?: string | number } })?.data?.id;

  /*
    Mercado Pago allows one webhook URL per application, so a deployment that
    runs both flows through a single application sends subscription events here
    too. They are handed straight to the billing side rather than half-handled:
    /api/billing/webhook stays the dedicated endpoint for when the two are split
    across applications, and both spellings of the setup work unchanged.
  */
  const billingTopic = resolveBillingTopic(
    (payload ?? {}) as { type?: string; entity?: string; action?: string },
  );

  if (billingTopic) {
    const ok = verifyBillingSignature({
      signatureHeader: request.headers.get("x-signature"),
      requestIdHeader: request.headers.get("x-request-id"),
      dataId: dataId != null ? String(dataId) : null,
    });

    if (!ok) {
      console.warn("[payments/webhook] rejected subscription event: bad signature");
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    if (dataId != null) {
      try {
        if (billingTopic === "preapproval") await syncPreapproval(String(dataId));
        else await recordAuthorizedPayment(String(dataId));
      } catch (error) {
        console.error("[payments/webhook] subscription handler failed", error);
      }
    }

    return NextResponse.json({ ok: true });
  }

  // Reject anything that isn't actually from Mercado Pago before we act.
  const signatureOk = verifyMercadoPagoSignature({
    signatureHeader: request.headers.get("x-signature"),
    requestIdHeader: request.headers.get("x-request-id"),
    dataId: dataId != null ? String(dataId) : null,
  });

  if (!signatureOk) {
    console.warn("[payments/webhook] rejected: bad signature");
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  /*
    A deposit charged into a studio's own Mercado Pago comes back tagged with
    the studio, and is read with that account's token — the platform's
    cannot see it. The signature above is still required: the token belongs
    to our application, which signs its notifications.
  */
  const studioId = request.nextUrl.searchParams.get("studio");
  const studioToken = studioId ? await studioAccessToken(studioId) : null;
  if (studioId && !studioToken) return NextResponse.json({ ok: true });

  const provider = paymentProvider();
  const resolved = await provider.resolveWebhook(payload, studioToken ?? undefined).catch((error) => {
    console.error("[payments/webhook] resolve failed", error);
    return null;
  });

  // Always 200 on anything we can't act on, so the provider stops retrying.
  const ref = parsePaymentRef(resolved?.externalReference);
  if (!resolved || !ref) return NextResponse.json({ ok: true });
  // A studio's own account only ever carries its own deposits.
  if (studioId && ref.kind !== "appt" && ref.kind !== "rental" && ref.kind !== "course") {
    return NextResponse.json({ ok: true });
  }

  // A seña for a court.
  if (ref.kind === "rental") {
    if (studioId) {
      const rental = await db.rental.findUnique({ where: { id: ref.id }, select: { studioId: true } });
      if (rental?.studioId !== studioId) return NextResponse.json({ ok: true });
    }
    const outcome = await settleRentalDeposit({
      rentalId: ref.id,
      providerPaymentId: resolved.providerPaymentId,
      status: resolved.status,
      amountCents: resolved.amountCents,
    });
    await afterRentalSettled(ref.id, outcome).catch((error) => console.error("[webhook] rental notify failed", error));
    return NextResponse.json({ ok: true });
  }

  // A seña for a place in a course.
  if (ref.kind === "course") {
    if (studioId) {
      const enrollment = await db.courseEnrollment.findUnique({ where: { id: ref.id }, select: { studioId: true } });
      if (enrollment?.studioId !== studioId) return NextResponse.json({ ok: true });
    }
    await settleCourseDeposit({
      enrollmentId: ref.id,
      providerPaymentId: resolved.providerPaymentId,
      status: resolved.status,
      amountCents: resolved.amountCents,
    });
    return NextResponse.json({ ok: true });
  }

  // A studio paying the platform: its plan, or extra WhatsApp messages.
  if (ref.kind === "charge") {
    await settlePlatformCharge({
      chargeId: ref.id,
      providerPaymentId: resolved.providerPaymentId,
      status: resolved.status,
      amountCents: resolved.amountCents,
    });
    return NextResponse.json({ ok: true });
  }

  // A deposit for an appointment rather than a pack.
  if (ref.kind === "appt") {
    if (studioId) {
      const appt = await db.appointment.findUnique({ where: { id: ref.id }, select: { studioId: true } });
      if (appt?.studioId !== studioId) return NextResponse.json({ ok: true });
    }
    const outcome = await settleDeposit({
      appointmentId: ref.id,
      providerPaymentId: resolved.providerPaymentId,
      status: resolved.status,
      amountCents: resolved.amountCents,
    });
    await afterDepositSettled(ref.id, outcome, `${provider.name} webhook`);
    return NextResponse.json({ ok: true });
  }

  const studentPack = await db.studentPack.findUnique({
    where: { id: ref.id },
    include: {
      pack: true,
      student: { include: { user: true } },
      payments: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!studentPack) return NextResponse.json({ ok: true });

  const payment = studentPack.payments[0];
  if (!payment) return NextResponse.json({ ok: true });

  // Amounts must agree before anything is credited.
  if (resolved.amountCents !== payment.amountCents) {
    console.error(
      `[payments/webhook] amount mismatch for ${payment.id}: provider ${resolved.amountCents}, expected ${payment.amountCents}`,
    );
    return NextResponse.json({ ok: true });
  }

  if (payment.status === "APPROVED" && resolved.status === "APPROVED") {
    return NextResponse.json({ ok: true }); // already handled
  }

  const now = new Date();

  if (resolved.status === "APPROVED") {
    await db.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "APPROVED",
          approvedAt: now,
          providerPaymentId: resolved.providerPaymentId,
        },
      });

      await tx.studentPack.update({
        where: { id: studentPack.id },
        data: {
          status: "ACTIVE",
          startsAt: now,
          expiresAt: new Date(now.getTime() + studentPack.pack.validityDays * 86_400_000),
        },
      });

      await tx.transaction.create({
        data: {
          studioId: payment.studioId,
          type: "INCOME",
          category: "Packs",
          description: studentPack.pack.name,
          amountCents: payment.amountCents,
          occurredAt: now,
          paymentId: payment.id,
        },
      });
    });

    await notifyPreferred({
      studioId: payment.studioId,
      to: studentPack.student.user.email,
      template: "payment_approved",
      subject: "Pago confirmado",
      body: `Hola ${studentPack.student.user.name}, tu pago fue confirmado. Ya podés reservar tus clases.`,
      relatedType: "Payment",
      relatedId: payment.id,
    });
  } else if (resolved.status === "REJECTED" || resolved.status === "REFUNDED") {
    await db.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: resolved.status === "REFUNDED" ? "REFUNDED" : "REJECTED",
          providerPaymentId: resolved.providerPaymentId,
        },
      });
      await tx.studentPack.update({
        where: { id: studentPack.id },
        data: { status: "CANCELLED" },
      });
    });
  } else {
    return NextResponse.json({ ok: true }); // still pending
  }

  await recordAudit({
    studioId: payment.studioId,
    actorLabel: `${provider.name} webhook`,
    action: `payment.webhook_${resolved.status.toLowerCase()}`,
    entityType: "Payment",
    entityId: payment.id,
    metadata: { providerPaymentId: resolved.providerPaymentId },
  });

  return NextResponse.json({ ok: true });
}
