import "server-only";
import { db } from "@/lib/db";
import type { PaymentMethod } from "@/generated/prisma/enums";

/*
  What a player pays at the club: the rest after the seña, or the whole court
  when it was booked by phone. Each one is an income row tied to the booking,
  so Pagos and Reportes count it once and the agenda knows what is left.
*/

/** What is still owed: the price, less the seña if it came in, less what was collected. */
export function balanceOf(rental: {
  priceCents: number;
  depositCents: number;
  depositStatus: string;
  charges: { amountCents: number }[];
}) {
  const deposit = rental.depositStatus === "PAID" ? rental.depositCents : 0;
  const collected = rental.charges.reduce((sum, c) => sum + c.amountCents, 0);
  return Math.max(0, rental.priceCents - deposit - collected);
}

export type ChargeResult = { ok: true; chargeId: string } | { ok: false; code: "NOT_FOUND" | "TOO_MUCH" };

export async function chargeRental(opts: {
  studioId: string;
  rentalId: string;
  amountCents: number;
  method: PaymentMethod;
  now?: Date;
}): Promise<ChargeResult> {
  return db.$transaction(async (tx) => {
    // Locked, so a double tap cannot collect the same balance twice.
    await tx.$queryRaw`SELECT id FROM "Rental" WHERE id = ${opts.rentalId} FOR UPDATE`;
    const rental = await tx.rental.findFirst({
      where: { id: opts.rentalId, studioId: opts.studioId, status: "CONFIRMED" },
      include: { charges: { select: { amountCents: true } } },
    });
    if (!rental || opts.amountCents <= 0) return { ok: false, code: "NOT_FOUND" } as const;
    if (opts.amountCents > balanceOf(rental)) return { ok: false, code: "TOO_MUCH" } as const;

    const charge = await tx.transaction.create({
      data: {
        studioId: opts.studioId,
        type: "INCOME",
        category: "Canchas",
        description: `${rental.spaceName} · ${rental.contactName}`,
        amountCents: opts.amountCents,
        occurredAt: opts.now ?? new Date(),
        rentalId: rental.id,
        method: opts.method,
      },
    });
    return { ok: true, chargeId: charge.id } as const;
  });
}

/** Takes back a charge typed by mistake. The seña is never one of these. */
export async function undoCharge(opts: { studioId: string; rentalId: string; chargeId: string }) {
  const { count } = await db.transaction.deleteMany({
    where: { id: opts.chargeId, studioId: opts.studioId, rentalId: opts.rentalId },
  });
  return count > 0;
}
