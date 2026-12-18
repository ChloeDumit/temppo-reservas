import "server-only";
import { db } from "@/lib/db";
import { paymentProvider } from "@/lib/payments";
import { paymentRef } from "@/lib/payments/reference";
import { studioAccessToken } from "@/lib/payments/mercadopago-oauth";
import type { ProviderPaymentStatus } from "@/lib/payments/types";
import { generatePaymentCode } from "@/lib/payment-code";
import { marketplaceFeeCents } from "@/lib/payments/fees";
import { isOverlapError } from "./book";
import { onlineSurchargeFor } from "./deposit";

/**
 * Deposits (señas). A studio that connected its own Mercado Pago is paid
 * there directly. Otherwise the platform collects them online on its behalf,
 * and every approved online deposit is owed to the studio until a payout
 * settles it. Transfers and cash go straight to the studio and are only
 * recorded here.
 */

/**
 * Opens a Mercado Pago checkout for an appointment's deposit, in the
 * studio's own account when it has one connected.
 */
export async function startDepositCheckout(opts: {
  appointmentId: string;
  payerEmail: string;
  successUrl: string;
  failureUrl: string;
  notificationUrl: string;
}) {
  const appt = await db.appointment.findUnique({
    where: { id: opts.appointmentId },
    include: { studio: true },
  });
  if (!appt || appt.status !== "PENDING_PAYMENT" || appt.depositCents <= 0) return null;

  const provider = paymentProvider();
  const studioToken = await studioAccessToken(appt.studioId);
  if (!studioToken && !provider.isConfigured()) return null;

  const surchargeCents = onlineSurchargeFor(appt.depositCents, appt.studio);
  const payment = await db.payment.create({
    data: {
      studioId: appt.studioId,
      studentId: appt.clientId,
      appointmentId: appt.id,
      amountCents: appt.depositCents,
      surchargeCents,
      currency: appt.studio.currency,
      method: "MERCADO_PAGO",
      status: "PENDING",
      provider: provider.name,
      collectedByStudio: Boolean(studioToken),
    },
  });

  // The webhook needs to know whose account to read the payment from.
  const notificationUrl = new URL(opts.notificationUrl);
  if (studioToken) notificationUrl.searchParams.set("studio", appt.studioId);

  const session = await provider.createCheckout({
    studioId: appt.studioId,
    externalReference: paymentRef("appt", appt.id),
    title: `${appt.studio.name} — seña ${appt.serviceName}`,
    amountCents: appt.depositCents,
    ...(surchargeCents ? { surcharge: { title: "Cargo por pago online", amountCents: surchargeCents } } : {}),
    currency: appt.studio.currency,
    payerEmail: opts.payerEmail,
    successUrl: opts.successUrl,
    failureUrl: opts.failureUrl,
    notificationUrl: notificationUrl.toString(),
    // A little past the hold, so a card mid-payment as it ends still goes through.
    ...(appt.holdExpiresAt ? { expiresAt: new Date(appt.holdExpiresAt.getTime() + 5 * 60_000) } : {}),
    ...(studioToken
      ? { accessToken: studioToken, marketplaceFeeCents: marketplaceFeeCents(appt.depositCents) }
      : {}),
  });

  await db.payment.update({ where: { id: payment.id }, data: { providerPaymentId: session.providerReference } });
  return session.redirectUrl;
}

export type SettleOutcome =
  | "confirmed"
  /** Paid, but the hold had lapsed and the slot is gone: owed back. */
  | "paid_too_late"
  | "already_settled"
  | "rejected"
  | "ignored";

/**
 * Applies what the provider says about a deposit. Idempotent — providers
 * retry — and it trusts nothing but the amount it was told to collect.
 */
export async function settleDeposit(opts: {
  appointmentId: string;
  providerPaymentId: string;
  status: ProviderPaymentStatus;
  amountCents: number;
  now?: Date;
}): Promise<SettleOutcome> {
  const now = opts.now ?? new Date();
  const appt = await db.appointment.findUnique({
    where: { id: opts.appointmentId },
    include: {
      payments: { where: { method: "MERCADO_PAGO" }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!appt) return "ignored";

  // The payment this event is about: the one already carrying its id, or the
  // newest checkout still waiting.
  const payment =
    appt.payments.find((p) => p.providerPaymentId === opts.providerPaymentId) ??
    appt.payments.find((p) => p.status === "PENDING");
  if (!payment) return "ignored";

  // She pays the deposit plus any fee passed on; only the deposit is income.
  const chargedCents = payment.amountCents + payment.surchargeCents;
  if (opts.amountCents !== chargedCents) {
    console.error(
      `[deposits] amount mismatch for ${payment.id}: provider ${opts.amountCents}, expected ${chargedCents}`,
    );
    return "ignored";
  }

  if (opts.status === "REJECTED") {
    if (payment.status !== "PENDING") return "already_settled";
    await db.payment.update({
      where: { id: payment.id },
      data: { status: "REJECTED", providerPaymentId: opts.providerPaymentId },
    });
    // The hold stays: she can try another card before it runs out.
    return "rejected";
  }

  if (opts.status !== "APPROVED") return "ignored";
  if (payment.status === "APPROVED") return "already_settled";

  await db.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: "APPROVED", approvedAt: now, providerPaymentId: opts.providerPaymentId },
    });
    await tx.transaction.create({
      data: {
        studioId: appt.studioId,
        type: "INCOME",
        category: "Señas",
        description: appt.serviceName,
        amountCents: payment.amountCents,
        occurredAt: now,
        paymentId: payment.id,
      },
    });
  });

  return confirmPaidAppointment(appt.id, now);
}

/**
 * The deposit is in: confirm the appointment. If the hold ran out first, try
 * to take the slot back; if someone else has it, the money is owed back and
 * the appointment says so where staff will see it.
 */
async function confirmPaidAppointment(appointmentId: string, now: Date): Promise<SettleOutcome> {
  const appt = await db.appointment.findUniqueOrThrow({ where: { id: appointmentId } });

  if (appt.status === "PENDING_PAYMENT" || appt.status === "EXPIRED") {
    try {
      await db.appointment.update({
        where: { id: appt.id },
        data: { status: "CONFIRMED", depositStatus: "PAID", holdExpiresAt: null },
      });
      return "confirmed";
    } catch (error) {
      if (!isOverlapError(error)) throw error;
    }
  }

  if (appt.status === "CONFIRMED") {
    await db.appointment.update({ where: { id: appt.id }, data: { depositStatus: "PAID" } });
    return "confirmed";
  }

  await db.appointment.update({
    where: { id: appt.id },
    data: {
      depositStatus: "REFUNDED",
      staffNotes: [appt.staffNotes, `Seña pagada el ${now.toISOString().slice(0, 10)} después de liberarse el horario: devolver.`]
        .filter(Boolean)
        .join("\n"),
    },
  });
  return "paid_too_late";
}

/**
 * The client will pay the deposit by transfer and send the receipt over
 * WhatsApp. A transfer takes longer than a card, so the hold is stretched
 * to give her time; staff confirm it from Payments.
 */
export async function submitDepositTransfer(appointmentId: string, now = new Date()) {
  const appt = await db.appointment.findUnique({ where: { id: appointmentId }, include: { studio: true } });
  if (!appt || appt.status !== "PENDING_PAYMENT") return null;

  const existing = await db.payment.findFirst({
    where: { appointmentId, method: "BANK_TRANSFER", status: "PENDING" },
  });
  if (existing) return existing;

  const holdMs = Math.max(appt.studio.holdMinutes * 4, 120) * 60_000;
  const [payment] = await db.$transaction([
    db.payment.create({
      data: {
        studioId: appt.studioId,
        studentId: appt.clientId,
        appointmentId,
        amountCents: appt.depositCents,
        currency: appt.studio.currency,
        method: "BANK_TRANSFER",
        status: "PENDING",
        shortCode: generatePaymentCode(),
      },
    }),
    db.appointment.update({
      where: { id: appointmentId },
      data: { holdExpiresAt: new Date(now.getTime() + holdMs) },
    }),
  ]);
  return payment;
}

/** Staff confirm a transfer or cash deposit by hand. */
export async function approveDepositByStaff(paymentId: string, approvedById: string, now = new Date()) {
  const payment = await db.payment.findUnique({ where: { id: paymentId } });
  if (!payment?.appointmentId || payment.status === "APPROVED") return null;

  const appt = await db.appointment.findUniqueOrThrow({ where: { id: payment.appointmentId } });
  await db.$transaction([
    db.payment.update({
      where: { id: payment.id },
      data: { status: "APPROVED", approvedById, approvedAt: now },
    }),
    db.transaction.create({
      data: {
        studioId: payment.studioId,
        type: "INCOME",
        category: "Señas",
        description: appt.serviceName,
        amountCents: payment.amountCents,
        occurredAt: now,
        paymentId: payment.id,
      },
    }),
  ]);
  return confirmPaidAppointment(appt.id, now);
}

/**
 * Staff mark an appointment's deposit as received, from the agenda: the
 * transfer showed up in the bank, or she paid in cash at the counter. Uses
 * the transfer the client already announced when there is one, so the code
 * and the payment stay one record; otherwise records a new one.
 */
export async function markDepositReceived(opts: {
  studioId: string;
  appointmentId: string;
  method: "BANK_TRANSFER" | "CASH";
  approvedById: string;
  now?: Date;
}) {
  const now = opts.now ?? new Date();
  const appt = await db.appointment.findFirst({
    where: { id: opts.appointmentId, studioId: opts.studioId },
    include: { studio: { select: { currency: true } } },
  });
  if (!appt || appt.depositCents <= 0 || appt.depositStatus === "PAID") return null;
  if (!["PENDING_PAYMENT", "EXPIRED", "CONFIRMED"].includes(appt.status)) return null;

  const announced = await db.payment.findFirst({
    where: { appointmentId: appt.id, status: "PENDING", method: { not: "MERCADO_PAGO" } },
    orderBy: { createdAt: "desc" },
  });
  const payment =
    announced && announced.method === opts.method
      ? announced
      : await db.payment.create({
          data: {
            studioId: appt.studioId,
            studentId: appt.clientId,
            appointmentId: appt.id,
            amountCents: appt.depositCents,
            currency: appt.studio.currency,
            method: opts.method,
            status: "PENDING",
          },
        });
  // A transfer announced but paid in cash instead: the announcement is void.
  if (announced && announced.id !== payment.id) {
    await db.payment.update({ where: { id: announced.id }, data: { status: "REJECTED", rejectedReason: "Pagó por otro medio" } });
  }
  return approveDepositByStaff(payment.id, opts.approvedById, now);
}

/**
 * Staff accept the booking without waiting for the deposit: a regular client,
 * a favour, a seña they'd rather take at the chair. The appointment is
 * confirmed with no deposit owed, and a transfer she announced is set aside.
 * Returns the deposit that was waived, or null when there was nothing to accept.
 */
export async function waiveDeposit(opts: { studioId: string; appointmentId: string }) {
  const appt = await db.appointment.findFirst({ where: { id: opts.appointmentId, studioId: opts.studioId } });
  if (!appt || appt.depositCents <= 0 || appt.depositStatus === "PAID") return null;
  if (appt.status !== "PENDING_PAYMENT" && appt.status !== "EXPIRED") return null;

  try {
    await db.$transaction([
      db.appointment.update({
        where: { id: appt.id },
        data: { status: "CONFIRMED", depositCents: 0, depositStatus: "NONE", holdExpiresAt: null },
      }),
      db.payment.updateMany({
        where: { appointmentId: appt.id, status: "PENDING", method: { not: "MERCADO_PAGO" } },
        data: { status: "REJECTED", rejectedReason: "Aceptado sin seña" },
      }),
    ]);
  } catch (error) {
    // An expired hold whose time someone else has taken since.
    if (isOverlapError(error)) return { ok: false as const };
    throw error;
  }
  return { ok: true as const, waivedCents: appt.depositCents };
}

/**
 * What the platform holds for a studio: online deposits approved into the
 * platform's account and not yet handed over. Transfers, cash and deposits
 * paid into the studio's own Mercado Pago never pass through the platform.
 */
export async function owedToStudio(studioId: string) {
  const result = await db.payment.aggregate({
    where: {
      studioId,
      // Deposits for appointments and for courts alike.
      OR: [{ appointmentId: { not: null } }, { rentalId: { not: null } }],
      method: "MERCADO_PAGO",
      status: "APPROVED",
      payoutId: null,
      collectedByStudio: false,
    },
    _sum: { amountCents: true },
    _count: true,
  });
  return { amountCents: result._sum.amountCents ?? 0, count: result._count };
}

/**
 * Records that the platform paid a studio what it was owed, up to now. The
 * payments it covers point back at it, so they drop out of the balance and
 * the studio can see which deposits each transfer settled.
 */
export async function createPayout(opts: {
  studioId: string;
  createdById: string | null;
  reference?: string | null;
  notes?: string | null;
  upTo?: Date;
}) {
  const upTo = opts.upTo ?? new Date();
  return db.$transaction(async (tx) => {
    const payments = await tx.payment.findMany({
      where: {
        studioId: opts.studioId,
        // Deposits for appointments and for courts alike.
        OR: [{ appointmentId: { not: null } }, { rentalId: { not: null } }],
        method: "MERCADO_PAGO",
        status: "APPROVED",
        payoutId: null,
        collectedByStudio: false,
        approvedAt: { lte: upTo },
      },
      select: { id: true, amountCents: true, currency: true },
    });
    if (!payments.length) return null;

    const payout = await tx.studioPayout.create({
      data: {
        studioId: opts.studioId,
        amountCents: payments.reduce((sum, p) => sum + p.amountCents, 0),
        currency: payments[0].currency,
        status: "PAID",
        paidAt: new Date(),
        reference: opts.reference || null,
        notes: opts.notes || null,
        createdById: opts.createdById,
      },
    });
    await tx.payment.updateMany({
      where: { id: { in: payments.map((p) => p.id) } },
      data: { payoutId: payout.id },
    });
    return payout;
  });
}

/** What has come in for an appointment so far: its deposit and anything after. */
export async function collectedFor(appointmentId: string) {
  const sum = await db.payment.aggregate({
    where: { appointmentId, status: "APPROVED" },
    _sum: { amountCents: true },
  });
  return sum._sum.amountCents ?? 0;
}

/**
 * Staff took the rest of the price at the chair — cash, transfer, card.
 * Recorded as income for the service so the month's numbers are what was
 * actually charged, not only deposits.
 */
export async function recordAppointmentPayment(opts: {
  studioId: string;
  appointmentId: string;
  amountCents: number;
  method: "CASH" | "BANK_TRANSFER" | "MERCADO_PAGO" | "OTHER";
  approvedById: string;
  now?: Date;
}) {
  const now = opts.now ?? new Date();
  const appt = await db.appointment.findFirst({
    where: { id: opts.appointmentId, studioId: opts.studioId },
    include: { studio: { select: { currency: true } } },
  });
  if (!appt || opts.amountCents <= 0) return null;
  if (!["CONFIRMED", "COMPLETED", "PENDING_PAYMENT"].includes(appt.status)) return null;

  return db.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        studioId: appt.studioId,
        studentId: appt.clientId,
        appointmentId: appt.id,
        amountCents: opts.amountCents,
        currency: appt.studio.currency,
        method: opts.method,
        status: "APPROVED",
        approvedById: opts.approvedById,
        approvedAt: now,
        // Charged at the chair: it never passes through the platform.
        collectedByStudio: true,
      },
    });
    await tx.transaction.create({
      data: {
        studioId: appt.studioId,
        type: "INCOME",
        category: "Servicios",
        description: appt.serviceName,
        amountCents: opts.amountCents,
        occurredAt: now,
        paymentId: payment.id,
      },
    });
    return payment;
  });
}
