import "server-only";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { signId, verifyId } from "@/lib/crypto/secret-box";
import { localePath } from "@/i18n/routing";
import { appUrlFor } from "@/lib/brand/url";

/*
  The client's link to her upcoming bookings with one business: /mis/<token>.

  Online, a name and a phone are the whole identity and nobody proves either,
  so a booking made on the public page can never open the rest of that client's
  file. Hence two kinds of link:

  - "device": what was booked online from one browser. Named after the first
    booking made there; later ones point at it (Appointment.bookedWithId).
    This is the one shown on screen after booking.
  - "client": everything on the client's file, staff bookings included. Only
    the business hands it out, from the client's file or a reminder.

  Tokens are signed, not stored: the id alone opens nothing.
*/

export type ClientLink = { kind: "device" | "client"; id: string };

const PREFIX = { device: "d", client: "c" } as const;

export function clientLinkToken(link: ClientLink) {
  return `${PREFIX[link.kind]}${signId(`client-link:${link.kind}`, link.id)}`;
}

export function readClientLink(token: string | null | undefined): ClientLink | null {
  const kind = token?.[0] === "d" ? "device" : token?.[0] === "c" ? "client" : null;
  if (!token || !kind) return null;
  const id = verifyId(`client-link:${kind}`, token.slice(1));
  return id ? { kind, id } : null;
}

export function clientLinkUrl(studio: { brand: string; locale: string }, link: ClientLink) {
  return `${appUrlFor(studio)}${localePath(studio.locale, `/mis/${clientLinkToken(link)}`)}`;
}

type Booked = { id: string; clientId: string; source: string; bookedWithId: string | null };

/** The link a booking's own page can offer: none for one the business made. */
export function deviceLinkOf(appt: Booked): ClientLink | null {
  return appt.source === "CLIENT_PUBLIC" ? { kind: "device", id: appt.bookedWithId ?? appt.id } : null;
}

/** Whether a booking is one of those this link shows. */
export function linkCovers(link: ClientLink, appt: Booked) {
  if (link.kind === "client") return link.id === appt.clientId;
  return link.id === appt.id || link.id === appt.bookedWithId;
}

/** The business behind a link, and its bookings still to come, soonest first. */
export async function upcomingFor(link: ClientLink, now = new Date()) {
  const studio =
    link.kind === "client"
      ? (await db.studentProfile.findUnique({ where: { id: link.id }, select: { user: { select: { studio: true } } } }))?.user.studio
      : (await db.appointment.findUnique({ where: { id: link.id }, select: { studio: true } }))?.studio;
  if (!studio || studio.vertical !== "APPOINTMENTS") return null;

  const appointments = await db.appointment.findMany({
    where: {
      studioId: studio.id,
      startsAt: { gt: now },
      AND: [
        link.kind === "client" ? { clientId: link.id } : { OR: [{ id: link.id }, { bookedWithId: link.id }] },
        // A hold that ran out is over, even before the sweep marks it so.
        { OR: [{ status: "CONFIRMED" }, { status: "PENDING_PAYMENT", OR: [{ holdExpiresAt: null }, { holdExpiresAt: { gt: now } }] }] },
      ],
    },
    orderBy: { startsAt: "asc" },
    take: 50,
    select: {
      id: true,
      serviceName: true,
      startsAt: true,
      status: true,
      staff: { select: { name: true } },
      location: { select: { name: true } },
    },
  });
  return { studio, appointments };
}

/*
  Which device links this browser holds for a business. Written only when
  someone books here, never by opening a link: otherwise whoever sent a link
  would go on seeing what its recipient books next.
*/
const cookieName = (studioId: string) => `bookings_${studioId}`;
const KEEP = 5;

async function heldLinks(studioId: string) {
  const raw = (await cookies()).get(cookieName(studioId))?.value ?? "";
  return raw.split(".").filter((token) => readClientLink(token)?.kind === "device").slice(0, KEEP);
}

/** The first booking this browser made for this same client, if it made one. */
export async function bookedWithFor(studioId: string, clientId: string) {
  const ids = (await heldLinks(studioId)).map((token) => readClientLink(token)!.id);
  return ids.length ? firstBookingOf(studioId, clientId, ids) : null;
}

/** Same business and same client, or the link would mix two people's bookings. */
export async function firstBookingOf(studioId: string, clientId: string, ids: string[]) {
  const first = await db.appointment.findFirst({
    where: { id: { in: ids }, studioId, clientId, source: "CLIENT_PUBLIC" },
    select: { id: true },
  });
  return first?.id ?? null;
}

export async function rememberBooking(studioId: string, firstBookingId: string) {
  const token = clientLinkToken({ kind: "device", id: firstBookingId });
  const others = (await heldLinks(studioId)).filter((held) => held !== token);
  (await cookies()).set(cookieName(studioId), [token, ...others].slice(0, KEEP).join("."), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 86_400,
  });
}
