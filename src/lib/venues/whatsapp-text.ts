import { whenText } from "@/lib/appointments/whatsapp-text";

/**
 * The reminder the counter sends from its own WhatsApp, for a club on the
 * free plan or a player who booked by phone. Same words as the automatic one.
 */
export function rentalReminderText(
  rental: { spaceName: string; startsAt: Date },
  studio: { name: string; timezone: string; locale: string },
  contactName: string,
) {
  const when = whenText(rental.startsAt, studio);
  const first = contactName.trim().split(" ")[0];
  if (studio.locale === "en") {
    return `Hi ${first}, a reminder of your booking at ${studio.name}: ${rental.spaceName}, ${when}. If you can't make it, just let us know here. See you then!`;
  }
  return `Hola ${first}, te recordamos tu reserva en ${studio.name}: ${rental.spaceName}, ${when}. Si no podés venir, avisanos por acá. ¡Nos vemos!`;
}
