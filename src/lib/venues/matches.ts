import "server-only";
import { db } from "@/lib/db";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { findOrCreateClient } from "@/lib/appointments/clients";

/*
  Open matches ("partidos abiertos").

  Someone books a court as usual and says it is open: "we are two, we need
  two more". The booking is a normal Rental (the court is theirs, the seña is
  theirs), with playersTotal set. Anyone on the club's page can then take one
  of the free places with a name and a phone, and gets their own link to see
  the match and drop out. Each player pays their share at the club; the
  page only shows what that share comes to.
*/

/** The levels a club's players describe themselves with, in order. */
export const MATCH_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type MatchLevel = (typeof MATCH_LEVELS)[number];

export const MAX_PLAYERS = 22;

/**
 * How many usually play on a court of this kind: padel and tennis doubles
 * are four, "Fútbol 5" is ten. A guess the organizer can change.
 */
export function defaultPlayers(kindOrName: string | null | undefined, capacity?: number | null) {
  const text = (kindOrName ?? "").toLowerCase();
  const football = text.match(/f[uú]t(?:bol)?\s*(\d{1,2})/);
  if (football) return Math.min(MAX_PLAYERS, Number(football[1]) * 2);
  if (/p[aá]del|tenis|tennis|squash|pickle/.test(text)) return 4;
  if (/b[aá]squet|basket/.test(text)) return 10;
  if (/v[oó]ley|volley/.test(text)) return 12;
  if (capacity && capacity >= 2) return Math.min(MAX_PLAYERS, capacity);
  return 4;
}

/** The players still in, and the places left, of an open match. */
export function spotsLeft(rental: {
  playersTotal: number | null;
  playersBooked: number;
  players: { leftAt: Date | null }[];
}) {
  if (!rental.playersTotal) return 0;
  const joined = rental.players.filter((p) => !p.leftAt).length;
  return Math.max(0, rental.playersTotal - rental.playersBooked - joined);
}

/** A player's share of the court, rounded to whole units of currency. */
export function shareCents(priceCents: number, playersTotal: number) {
  return Math.ceil(priceCents / playersTotal / 100) * 100;
}

function digits(phone: string | null | undefined) {
  return (phone ?? "").replace(/\D/g, "").slice(-8);
}

/**
 * The open matches a club's page shows: confirmed, still ahead, with a place
 * free. A held booking whose seña has not arrived is not shown: it may never
 * happen, and nobody should plan an evening around it.
 */
export async function openMatches(studioId: string, now = new Date(), days = 14) {
  const rentals = await db.rental.findMany({
    where: {
      studioId,
      playersTotal: { not: null },
      status: "CONFIRMED",
      startsAt: { gt: now, lt: new Date(now.getTime() + days * 86_400_000) },
    },
    include: {
      players: { where: { leftAt: null }, select: { name: true, leftAt: true }, orderBy: { createdAt: "asc" } },
      space: { select: { kind: true } },
    },
    orderBy: { startsAt: "asc" },
    take: 50,
  });
  return rentals.filter((r) => spotsLeft(r) > 0);
}

export type JoinResult =
  | { ok: true; token: string; rentalId: string; playerId: string; spotsLeft: number }
  | { ok: false; error: "full" | "gone" | "already" | "generic" };

/**
 * Takes one place in an open match.
 *
 * The match row is locked for the count and the insert, so two people taking
 * the last place at the same moment get one yes and one "full", never five
 * players on a padel court.
 */
export async function joinMatch(
  studioId: string,
  rentalId: string,
  input: { name: string; phone: string; now?: Date },
): Promise<JoinResult> {
  const now = input.now ?? new Date();
  const name = input.name.trim().slice(0, 80);
  const phone = input.phone.trim().slice(0, 30);
  if (!name || digits(phone).length < 6) return { ok: false, error: "generic" };

  // The match must be this club's before anyone is added to its client list.
  const exists = await db.rental.findFirst({ where: { id: rentalId, studioId, playersTotal: { not: null } }, select: { id: true } });
  if (!exists) return { ok: false, error: "generic" };

  const client = await findOrCreateClient(studioId, { name, phone });
  const token = generateToken();

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Rental" WHERE id = ${rentalId} FOR UPDATE`;
    const rental = await tx.rental.findFirst({
      where: { id: rentalId, studioId },
      include: { players: { where: { leftAt: null } } },
    });
    if (!rental || !rental.playersTotal) return { ok: false, error: "generic" } as const;
    if (rental.status !== "CONFIRMED" || rental.startsAt <= now) return { ok: false, error: "gone" } as const;

    const mine = digits(phone);
    if (digits(rental.contactPhone) === mine || rental.players.some((p) => digits(p.phone) === mine)) {
      return { ok: false, error: "already" } as const;
    }
    const left = spotsLeft(rental);
    if (left <= 0) return { ok: false, error: "full" } as const;

    const player = await tx.rentalPlayer.create({
      data: {
        studioId,
        rentalId,
        clientId: client.profile.id,
        name,
        phone,
        manageTokenHash: hashToken(token),
      },
    });
    return { ok: true, token, rentalId, playerId: player.id, spotsLeft: left - 1 } as const;
  });
}

/** The place behind a player's own link. */
export function findPlayerByToken(token: string) {
  return db.rentalPlayer.findUnique({
    where: { manageTokenHash: hashToken(token) },
    include: {
      rental: {
        include: {
          studio: true,
          space: { select: { kind: true } },
          players: { where: { leftAt: null }, select: { id: true, name: true, leftAt: true }, orderBy: { createdAt: "asc" } },
        },
      },
    },
  });
}

/** Gives a place back. Only before the match starts. */
export async function leaveMatch(token: string, now = new Date()) {
  const player = await findPlayerByToken(token);
  if (!player || player.leftAt || player.rental.startsAt <= now) return null;
  await db.rentalPlayer.update({ where: { id: player.id }, data: { leftAt: now } });
  return player;
}
