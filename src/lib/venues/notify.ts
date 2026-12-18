import "server-only";
import { db } from "@/lib/db";
import { notify, notifyOwners } from "@/lib/notifications";
import { isDeliverableAddress } from "@/lib/notifications/email";
import { notifyWhatsApp } from "@/lib/notifications/whatsapp";
import type { WhatsAppTemplateKey } from "@/lib/notifications/whatsapp-templates";
import { formatMoney } from "@/lib/money";
import { whenText } from "@/lib/appointments/whatsapp-text";
import { manageUrlFor } from "@/lib/appointments/notify";
import { toWhatsAppNumber } from "@/lib/phone";
import { appUrlFor } from "@/lib/brand/url";
import { localePath } from "@/i18n/routing";
import type { RentalSettleOutcome } from "./payments";

/*
  Who hears what about a court.

  The club hears everything it has to act on or would otherwise miss: a
  booking made online, a seña on its way by transfer (with the code to match
  the receipt), a seña paid, a booking given back. The player hears that the
  booking exists, with the link to it, and is reminded before playing.

  A player usually gives only a phone. Email goes when there is an address;
  WhatsApp goes when the club has automatic WhatsApp on (waMode CLOUD, which
  also holds the quota). Neither is guaranteed, so the booking page also
  offers to keep the link (see rental-flow.tsx).
*/

async function load(rentalId: string) {
  return db.rental.findUnique({
    where: { id: rentalId },
    include: { studio: true, client: { include: { user: true } } },
  });
}

type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

function playerEmail(rental: Loaded) {
  const email = rental.contactEmail || rental.client?.user.email || null;
  return isDeliverableAddress(email) ? email : null;
}

async function toPlayerWhatsApp(rental: Loaded, template: WhatsAppTemplateKey, params: string[], now?: Date) {
  if (rental.studio.waMode !== "CLOUD") return false;
  return notifyWhatsApp({
    studioId: rental.studioId,
    phone: rental.contactPhone || rental.client?.user.phone,
    template,
    language: rental.studio.locale,
    params,
    relatedType: "Rental",
    relatedId: rental.id,
    now,
  });
}

function money(rental: Loaded, cents: number) {
  return formatMoney(cents, rental.studio.currency, rental.studio.locale);
}

function line(rental: Loaded) {
  return `${rental.spaceName} · ${whenText(rental.startsAt, rental.studio)}`;
}

function phoneLine(rental: Loaded, en: boolean) {
  return rental.contactPhone ? `\n${en ? "Phone" : "Tel"}: ${rental.contactPhone}` : "";
}

/**
 * A booking made on the public page. The manage token only exists now, so
 * this is the one chance to send the player their link.
 */
export async function notifyRentalBooked(rentalId: string, manageToken: string) {
  const rental = await load(rentalId);
  if (!rental) return;
  const { studio } = rental;
  const en = studio.locale === "en";
  const url = manageUrlFor(studio, manageToken);
  const when = whenText(rental.startsAt, studio);
  const pending = rental.status === "PENDING_PAYMENT";
  const name = firstName(rental.contactName);

  const email = playerEmail(rental);
  if (email) {
    await notify({
      studioId: studio.id,
      to: email,
      template: "rental_booked",
      subject: `${studio.name} — ${rental.spaceName}`,
      body: pending
        ? en
          ? `Hi ${name}, we're holding ${rental.spaceName} for you on ${when}. It is confirmed once the deposit of ${money(rental, rental.depositCents)} arrives.\n\nPay it and see your booking here: ${url}`
          : `Hola ${name}, te guardamos ${rental.spaceName} el ${when}. Queda confirmada cuando llegue la seña de ${money(rental, rental.depositCents)}.\n\nPagala y mirá tu reserva acá: ${url}`
        : en
          ? `Hi ${name}! Your booking of ${rental.spaceName} at ${studio.name} is confirmed for ${when}.\n\nTo see or cancel it: ${url}`
          : `¡Hola ${name}! Tu reserva de ${rental.spaceName} en ${studio.name} quedó confirmada para el ${when}.\n\nPara verla o cancelarla: ${url}`,
      relatedType: "Rental",
      relatedId: rental.id,
    });
  }
  await toPlayerWhatsApp(rental, pending ? "rental_held" : "rental_booked", [name, rental.spaceName, studio.name, when, url]);

  await notifyOwners(studio.id, {
    url: `/rentals?date=${rental.startsAt.toISOString().slice(0, 10)}`,
    template: "rental_new",
    subject: en ? `New booking — ${rental.contactName}` : `Nueva reserva — ${rental.contactName}`,
    body:
      `${line(rental)} · ${money(rental, rental.priceCents)}` +
      (pending ? `\n${en ? "Deposit pending" : "Seña pendiente"}: ${money(rental, rental.depositCents)}` : "") +
      phoneLine(rental, en),
    relatedType: "Rental",
    relatedId: rental.id,
  });
}

/** The player says a transfer is on its way: the club gets the code to match. */
export async function notifyRentalTransferAnnounced(rentalId: string) {
  const rental = await load(rentalId);
  if (!rental) return;
  const payment = await db.payment.findFirst({
    where: { rentalId, method: "BANK_TRANSFER", status: "PENDING" },
    select: { shortCode: true, amountCents: true },
  });
  if (!payment) return;
  const en = rental.studio.locale === "en";
  await notifyOwners(rental.studioId, {
    url: "/payments",
    template: "rental_transfer",
    subject: en ? `Deposit by transfer — ${rental.contactName}` : `Seña por transferencia — ${rental.contactName}`,
    body: en
      ? `${line(rental)}: ${money(rental, payment.amountCents)}.\n\nThey'll send the receipt on WhatsApp with code ${payment.shortCode}. When you see the money, approve it in Payments and the booking is confirmed.`
      : `${line(rental)}: ${money(rental, payment.amountCents)}.\n\nTe va a mandar el comprobante por WhatsApp con el código ${payment.shortCode}. Cuando veas la plata, aprobalo en Pagos y la reserva queda confirmada.`,
    relatedType: "Rental",
    relatedId: rental.id,
  });
}

/** What a seña did, told to the player and to the club. */
export async function afterRentalSettled(rentalId: string, outcome: RentalSettleOutcome | null) {
  if (!outcome || outcome === "ignored" || outcome === "rejected") return;
  const rental = await load(rentalId);
  if (!rental) return;
  const { studio } = rental;
  const en = studio.locale === "en";
  const name = firstName(rental.contactName);
  const when = whenText(rental.startsAt, studio);
  const deposit = money(rental, rental.depositCents);

  if (outcome === "paid_too_late") {
    // The court went to someone else meanwhile: the club owes this money back.
    await notifyOwners(studio.id, {
      url: "/payments",
      template: "rental_deposit_late",
      subject: en ? `Deposit to return — ${rental.contactName}` : `Seña para devolver — ${rental.contactName}`,
      body: en
        ? `${rental.contactName} paid ${deposit} for ${line(rental)} after the hold ran out, and the court had been booked again. Get in touch to offer another time or return the money.${phoneLine(rental, en)}`
        : `${rental.contactName} pagó ${deposit} por ${line(rental)} después de que se venció la retención, y la cancha ya se había vuelto a reservar. Escribile para ofrecerle otro horario o devolverle la plata.${phoneLine(rental, en)}`,
      relatedType: "Rental",
      relatedId: rental.id,
    });
    return;
  }

  const email = playerEmail(rental);
  if (email) {
    await notify({
      studioId: studio.id,
      to: email,
      template: "rental_confirmed",
      subject: `${studio.name} — ${rental.spaceName}`,
      body: en
        ? `Hi ${name}! We received your deposit of ${deposit}. Your booking of ${rental.spaceName} at ${studio.name} is confirmed for ${when}.`
        : `¡Hola ${name}! Recibimos tu seña de ${deposit}. Tu reserva de ${rental.spaceName} en ${studio.name} quedó confirmada para el ${when}.`,
      relatedType: "Rental",
      relatedId: rental.id,
    });
  }
  await toPlayerWhatsApp(rental, "rental_confirmed", [name, deposit, rental.spaceName, studio.name, when]);

  await notifyOwners(studio.id, {
    url: `/rentals?date=${rental.startsAt.toISOString().slice(0, 10)}`,
    template: "rental_paid",
    subject: en ? `Deposit received — ${rental.contactName}` : `Seña recibida — ${rental.contactName}`,
    body: `${line(rental)}: ${deposit}.`,
    relatedType: "Rental",
    relatedId: rental.id,
  });
}

/** The player gave the court back from their link: the club can let it again. */
export async function notifyRentalCancelledByClient(rentalId: string) {
  const rental = await load(rentalId);
  if (!rental) return;
  const en = rental.studio.locale === "en";
  const paid = rental.depositStatus === "PAID";
  await notifyOwners(rental.studioId, {
    url: `/rentals?date=${rental.startsAt.toISOString().slice(0, 10)}`,
    template: "rental_cancelled",
    subject: en ? `Booking cancelled — ${rental.contactName}` : `Cancelaron una reserva — ${rental.contactName}`,
    body:
      `${line(rental)}. ${en ? "The slot is free again." : "El horario quedó libre."}` +
      (paid
        ? en
          ? `\nThey had paid a deposit of ${money(rental, rental.depositCents)}.`
          : `\nHabía pagado una seña de ${money(rental, rental.depositCents)}.`
        : "") +
      phoneLine(rental, en),
    relatedType: "Rental",
    relatedId: rental.id,
  });
}

/**
 * Reminds players before they play, once per booking. `remindersSentAt` is
 * the guard, so the cron can run this as often as it likes.
 *
 * The manage link is not stored (only its hash), so a reminder cannot carry
 * the player's own link; it gives the club's WhatsApp instead (or its booking
 * page when it has none), so a player who cannot come says so to a person.
 */
export async function sendRentalReminders(
  studio: { id: string; reminderHoursBefore: number },
  now: Date,
): Promise<number> {
  const windowEnd = new Date(now.getTime() + studio.reminderHoursBefore * 3_600_000);
  const due = await db.rental.findMany({
    where: {
      studioId: studio.id,
      status: "CONFIRMED",
      remindersSentAt: null,
      startsAt: { gt: now, lte: windowEnd },
    },
    include: { studio: true, client: { include: { user: true } } },
  });

  let sent = 0;
  for (const rental of due) {
    // Marked first: a send that throws must not repeat every fifteen minutes.
    await db.rental.update({ where: { id: rental.id }, data: { remindersSentAt: now } });
    const en = rental.studio.locale === "en";
    const name = firstName(rental.contactName);
    const when = whenText(rental.startsAt, rental.studio);
    const wa = toWhatsAppNumber(rental.studio.whatsappNumber);
    const contact = wa
      ? `wa.me/${wa}`
      : `${appUrlFor(rental.studio)}${localePath(rental.studio.locale, `/r/${rental.studio.slug}`)}`;

    let reached = false;
    const email = playerEmail(rental);
    if (email) {
      reached = await notify({
        studioId: rental.studioId,
        to: email,
        template: "rental_reminder",
        subject: `${rental.studio.name} — ${rental.spaceName}`,
        body: en
          ? `Hi ${name}, a reminder of your booking of ${rental.spaceName} at ${rental.studio.name}: ${when}. See you then!`
          : `Hola ${name}, te recordamos tu reserva de ${rental.spaceName} en ${rental.studio.name}: ${when}. ¡Nos vemos!`,
        relatedType: "Rental",
        relatedId: rental.id,
      });
    }
    if (await toPlayerWhatsApp(rental, "rental_reminder", [name, rental.spaceName, rental.studio.name, when, contact], now)) {
      reached = true;
    }
    if (reached) sent++;
  }
  return sent;
}
