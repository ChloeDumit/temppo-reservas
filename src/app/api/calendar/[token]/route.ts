import { NextRequest, NextResponse } from "next/server";
import { findByManageToken } from "@/lib/appointments/book";
import { findRentalByManageToken } from "@/lib/venues/book";
import { calendarFile } from "@/lib/calendar-links";

/**
 * The booking as an .ics file, for "Agregar al calendario" on the
 * confirmation. An iPhone opens it straight into Calendar; the token is the
 * same secret as the manage link, so it shows nothing that page doesn't.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const appt = await findByManageToken(token);
  let file: string | null = null;
  if (appt) {
    file = calendarFile({
      uid: `appt-${appt.id}`,
      title: `${appt.serviceName} · ${appt.studio.name}`,
      startsAt: appt.startsAt,
      endsAt: appt.endsAt,
      location: appt.location?.address ?? appt.location?.name ?? null,
      details: `Con ${appt.staff.name}`,
    });
  } else {
    const rental = await findRentalByManageToken(token);
    if (rental) {
      file = calendarFile({
        uid: `rental-${rental.id}`,
        title: `${rental.spaceName} · ${rental.studio.name}`,
        startsAt: rental.startsAt,
        endsAt: rental.endsAt,
        location: null,
        details: null,
      });
    }
  }
  if (!file) return new NextResponse(null, { status: 404 });

  return new NextResponse(file, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="reserva.ics"',
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
