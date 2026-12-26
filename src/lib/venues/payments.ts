import "server-only";
import { db } from "@/lib/db";
import { paymentProvider } from "@/lib/payments";
import { paymentRef } from "@/lib/payments/reference";
import { studioAccessToken } from "@/lib/payments/mercadopago-oauth";
import { marketplaceFeeCents } from "@/lib/payments/fees";
import type { ProviderPaymentStatus } from "@/lib/payments/types";
import { onlineSurchargeFor } from "@/lib/appointments/deposit";
import { generatePaymentCode } from "@/lib/payment-code";
import { isSlotOpen } from "@/lib/appointments/slots";
import { dateKeyInZone } from "@/lib/dates";
import { venueAvailabilityQuery } from "./availability";

/**
 * Taking the seña for a court.
 *
 * Shaped like the appointments deposit it sits beside, because the awkward
 * case is the same one: money arriving after the hold has lapsed. A court is
 * not a chair, though — nobody is waiting to be told which professional got
 * the slot — so this is its own file rather than a flag through that one.
 */

export type RentalSettleOutcome =
  | "confirmed"
  /** Paid, but the hold had lapsed and the court is gone: owed back. */
  | "paid_too_late"
  /** Paid late, but nobody took the court meanwhile: confirmed anyway. */
  | "confirmed_late"
  | "rejected"
  | "ignored";

/** Sends the client to Mercado Pago for the seña. Null when it cannot start. */
export async function startRentalDepositCheckout(opts: {
  rentalId: string;
  payerEmail: string;
  successUrl: string;
  failureUrl: string;
  notificationUrl: string;
}) {
  const rental = await db.rental.findUnique({
    where: { id: opts.rentalId },
    include: { studio: true },
  });
  if (!rental || rental.status !== "PENDING_PAYMENT" || rental.depositCents <= 0) return null;

  const provider = paymentProvider();
  const studioToken = await studioAccessToken(rental.studioId);
  if (!studioToken && !provider.isConfigured()) return null;

  const surchargeCents = onlineSurchargeFor(rental.depositCents, rental.studio);
  const payment = await db.payment.create({
    data: {
      studioId: rental.studioId,
      studentId: rental.clientId!,
      rentalId: rental.id,
      amountCents: rental.depositCents,
      surchargeCents,
      currency: rental.studio.currency,
      method: "MERCADO_PAGO",
      status: "PENDING",
      provider: provider.name,
      collectedByStudio: Boolean(studioToken),
    },
  });

  // The webhook needs to know whose account to read the payment from.
  const notificationUrl = new URL(opts.notificationUrl);
  if (studioToken) notificationUrl.searchParams.set("studio", rental.studioId);

  const session = await provider.createCheckout({
    studioId: rental.studioId,
    externalReference: paymentRef("rental", rental.id),
    title: `${rental.studio.name} — seña ${rental.spaceName}`,
    amountCents: rental.depositCents,
    ...(surchargeCents
      ? { surcharge: { title: "Cargo por pago online", amountCents: surchargeCents } }
      : {}),
    currency: rental.studio.currency,
    payerEmail: opts.payerEmail,
    successUrl: opts.successUrl,
    failureUrl: opts.failureUrl,
    notificationUrl: notificationUrl.toString(),
    // A little past the hold, so a card mid-payment as it ends still goes through.
    ...(rental.holdExpiresAt
      ? { expiresAt: new Date(rental.holdExpiresAt.getTime() + 5 * 60_000) }
      : {}),
    ...(studioToken
      ? { accessToken: studioToken, marketplaceFeeCents: marketplaceFeeCents(rental.depositCents) }
      : {}),
  });

  await db.payment.update({
    where: { id: payment.id },
    data: { providerPaymentId: session.providerReference },
  });
  return session.redirectUrl;
}

/**
 * What the provider told us about a seña.
 *
 * Idempotent: the provider retries, and a court must not be confirmed twice
 * or refunded twice because a webhook arrived again.
 */
export async function settleRentalDeposit(opts: {
  rentalId: string;
  providerPaymentId: string;
  status: ProviderPaymentStatus;
  amountCents: number;
  now?: Date;
}): Promise<RentalSettleOutcome> {
  const now = opts.now ?? new Date();

  const rental = await db.rental.findUnique({
    where: { id: opts.rentalId },
    include: {
      studio: true,
      payments: { where: { method: "MERCADO_PAGO" }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!rental) return "ignored";

  // A refund is reconciled by the club, not by flipping the court back.
  if (opts.status === "PENDING" || opts.status === "REFUNDED") return "ignored";

  /*
    The payment this event is about. The row is created with the checkout's id
    and the event carries the payment's, so the first event for a checkout
    matches by elimination: the newest one not yet approved, waiting ones first
    (a declined card can be retried in the same checkout).
  */
  const payment =
    rental.payments.find((p) => p.providerPaymentId === opts.providerPaymentId) ??
    rental.payments.find((p) => p.status === "PENDING") ??
    rental.payments.find((p) => p.status === "REJECTED") ??
    null;

  if (opts.status === "REJECTED") {
    // The hold stands until it lapses: a declined card is often retried.
    if (payment && payment.status === "PENDING") {
      await db.payment.update({
        where: { id: payment.id },
        data: { status: "REJECTED", providerPaymentId: opts.providerPaymentId },
      });
    }
    return "rejected";
  }

  // Already settled by an earlier delivery of the same webhook.
  if (rental.depositStatus === "PAID") return "ignored";

  // Short payment: treat as unpaid rather than confirming a court for less.
  // A booking accepted without its seña owes nothing any more; if the player
  // had the checkout open and paid anyway, the seña is what that checkout asked.
  const depositCents = rental.depositCents || payment?.amountCents || 0;
  if (depositCents <= 0 || opts.amountCents < depositCents) return "ignored";

  const approvePayment = db.payment.updateMany({
    where: { id: payment?.id ?? "" },
    data: { status: "APPROVED", approvedAt: now, providerPaymentId: opts.providerPaymentId },
  });

  const lapsed = rental.status === "CANCELLED" || Boolean(rental.holdExpiresAt && rental.holdExpiresAt < now);

  if (lapsed) {
    /*
      Paid as the hold ran out. If nobody took the court meanwhile, honour it —
      the client did pay, and refusing would be both unkind and bad business.
      If someone did, the money is owed back and the club is told.
    */
    const stillFree = await courtStillFree(rental, now);
    if (!stillFree) {
      await db.$transaction([
        approvePayment,
        db.rental.update({
          where: { id: rental.id },
          data: { depositCents, depositStatus: "PAID", status: "CANCELLED", cancelledAt: now, cancelReason: "hold_expired" },
        }),
      ]);
      return "paid_too_late";
    }
  }

  await db.$transaction([
    approvePayment,
    db.rental.update({
      where: { id: rental.id },
      data: { status: "CONFIRMED", depositCents, depositStatus: "PAID", holdExpiresAt: null, cancelledAt: null, cancelReason: null },
    }),
    // The seña is money in: Pagos and Reportes count it like any other.
    depositIncome(rental, depositCents, payment?.id ?? null, now),
  ]);

  return lapsed ? "confirmed_late" : "confirmed";
}

/** The income row a paid seña leaves in the club's books. */
function depositIncome(
  rental: { studioId: string; spaceName: string },
  amountCents: number,
  paymentId: string | null,
  now: Date,
) {
  return db.transaction.create({
    data: {
      studioId: rental.studioId,
      type: "INCOME",
      category: "Señas",
      description: rental.spaceName,
      amountCents,
      occurredAt: now,
      paymentId,
    },
  });
}

/** Whether this court is still open at this time, ignoring the booking itself. */
async function courtStillFree(
  rental: { id: string; spaceId: string; startsAt: Date; endsAt: Date; studio: { id: string; timezone: string; bookingOpensDaysAhead: number; minNoticeMinutes: number; slotStepMinutes: number } },
  now: Date,
) {
  const durationMin = Math.round((rental.endsAt.getTime() - rental.startsAt.getTime()) / 60_000);

  const found = await venueAvailabilityQuery(
    // The notice has nothing to say here: the booking was made in good time.
    // Nor has the step: the club may have changed it since.
    { ...rental.studio, minNoticeMinutes: 0, slotStepMinutes: 5 },
    {
      spaceIds: [rental.spaceId],
      durationMin,
      fromDate: dateKeyInZone(rental.startsAt, rental.studio.timezone),
      days: 1,
      now,
      excludeRentalId: rental.id,
    },
  );
  if (!found) return false;
  // A club often gets to its transfers once the court is already being played:
  // that the hour has started does not mean someone else has it.
  const asOf = rental.startsAt < now ? rental.startsAt : now;
  return isSlotOpen({ ...found.query, now: asOf }, rental.spaceId, rental.startsAt);
}

/**
 * The client says they have transferred the seña.
 *
 * Records the claim with a short code they quote when they send the receipt,
 * so the club can match a screenshot to a court without asking who they are.
 * Asking twice returns the same code rather than minting another.
 */
export async function submitRentalTransfer(rentalId: string, now = new Date()) {
  const rental = await db.rental.findUnique({ where: { id: rentalId }, include: { studio: true } });
  if (!rental || rental.status !== "PENDING_PAYMENT" || rental.depositCents <= 0 || !rental.clientId) return null;

  const existing = await db.payment.findFirst({
    where: { rentalId: rental.id, method: "BANK_TRANSFER", status: "PENDING" },
  });
  if (existing) return existing;

  /*
    A transfer takes longer than a card, and the club has to see the receipt
    before it can confirm: the hold is stretched, as for an appointment, so
    the court is not handed back while the receipt is still on its way.
  */
  const holdMs = Math.max(rental.studio.holdMinutes * 4, 120) * 60_000;
  const [payment] = await db.$transaction([
    db.payment.create({
      data: {
        studioId: rental.studioId,
        studentId: rental.clientId,
        rentalId: rental.id,
        amountCents: rental.depositCents,
        currency: rental.studio.currency,
        method: "BANK_TRANSFER",
        status: "PENDING",
        shortCode: generatePaymentCode(),
        createdAt: now,
      },
    }),
    db.rental.update({
      where: { id: rental.id },
      data: { holdExpiresAt: new Date(now.getTime() + holdMs) },
    }),
  ]);
  return payment;
}

/**
 * The club saw the receipt. Confirms the court and books the seña as income.
 *
 * If the hold ran out first, the court comes back when nobody else took it;
 * otherwise the payment still counts as received and the outcome says it is
 * owed back, the same as a late Mercado Pago payment.
 */
export async function approveRentalTransfer(
  paymentId: string,
  approvedById: string,
  now = new Date(),
): Promise<RentalSettleOutcome | null> {
  const payment = await db.payment.findUnique({
    where: { id: paymentId },
    include: { rental: { include: { studio: true } } },
  });
  if (!payment?.rental || payment.status !== "PENDING") return null;
  const rental = payment.rental;

  const lapsed = rental.status === "CANCELLED" || Boolean(rental.holdExpiresAt && rental.holdExpiresAt < now);
  if (lapsed && !(await courtStillFree(rental, now))) {
    await db.$transaction([
      db.payment.update({
        where: { id: payment.id },
        data: { status: "APPROVED", approvedAt: now, approvedById },
      }),
      db.rental.update({
        where: { id: rental.id },
        data: { depositStatus: "PAID", status: "CANCELLED", cancelledAt: rental.cancelledAt ?? now, cancelReason: "hold_expired" },
      }),
    ]);
    return "paid_too_late";
  }

  await db.$transaction([
    db.payment.update({
      where: { id: payment.id },
      data: { status: "APPROVED", approvedAt: now, approvedById },
    }),
    db.rental.update({
      where: { id: rental.id },
      data: { status: "CONFIRMED", depositStatus: "PAID", holdExpiresAt: null, cancelledAt: null, cancelReason: null },
    }),
    depositIncome(rental, payment.amountCents, payment.id, now),
  ]);
  return lapsed ? "confirmed_late" : "confirmed";
}

/**
 * The club accepts a booking without waiting for its seña: a regular, a
 * favour, money it would rather take at the desk. The court is confirmed with
 * nothing owed, so it is no longer released on its own, and a transfer the
 * player announced is set aside. The appointments twin is waiveDeposit.
 *
 * A hold that ran out can still be accepted while nobody else took the court.
 * Returns null when there was nothing to accept.
 */
export async function waiveRentalDeposit(opts: { studioId: string; rentalId: string; now?: Date }) {
  const now = opts.now ?? new Date();
  const rental = await db.rental.findFirst({
    where: { id: opts.rentalId, studioId: opts.studioId },
    include: { studio: true },
  });
  if (!rental || rental.depositCents <= 0 || rental.depositStatus === "PAID") return null;

  const released = rental.status === "CANCELLED" && rental.cancelReason === "hold_expired";
  if (rental.status !== "PENDING_PAYMENT" && !released) return null;

  const lapsed = released || Boolean(rental.holdExpiresAt && rental.holdExpiresAt <= now);
  if (lapsed && !(await courtStillFree(rental, now))) return { ok: false as const };

  const accepted = await db.$transaction(async (tx) => {
    // Matched on what was just read: a seña landing meanwhile wins.
    const { count } = await tx.rental.updateMany({
      where: { id: rental.id, status: rental.status, depositStatus: rental.depositStatus },
      data: {
        status: "CONFIRMED",
        depositCents: 0,
        depositStatus: "NONE",
        holdExpiresAt: null,
        cancelledAt: null,
        cancelReason: null,
      },
    });
    if (count === 0) return false;
    // An open Mercado Pago checkout stays: if it is paid anyway, the money is
    // matched to it (see settleRentalDeposit).
    await tx.payment.updateMany({
      where: { rentalId: rental.id, status: "PENDING", method: { not: "MERCADO_PAGO" } },
      data: { status: "REJECTED", rejectedReason: "Aceptado sin seña" },
    });
    return true;
  });
  return accepted ? { ok: true as const, waivedCents: rental.depositCents } : null;
}

/**
 * Hands back courts nobody paid for.
 *
 * A hold that lapses frees the slot by itself — liveRentalFilter stops
 * counting it — but leaving the row as PENDING_PAYMENT would show a club a
 * booking that is not one, so it is closed off explicitly.
 */
export async function expireRentalHolds(studioId: string, now: Date) {
  const stale = await db.rental.findMany({
    where: { studioId, status: "PENDING_PAYMENT", holdExpiresAt: { lt: now } },
    select: { id: true },
  });
  if (stale.length === 0) return 0;

  await db.rental.updateMany({
    where: { id: { in: stale.map((r) => r.id) } },
    data: { status: "CANCELLED", cancelledAt: now, cancelReason: "hold_expired" },
  });
  return stale.length;
}
