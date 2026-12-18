import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";

/**
 * What a business that lets space by the hour calls the things it lets.
 *
 * "court" for a club with padel or five-a-side, "space" for one that only
 * lets halls and rooms: a party venue told to "cargar canchas" has been sold
 * the wrong product. Worked out from the kinds it has loaded, so nobody has
 * to set it; a club with no spaces yet is a club.
 */
export type VenueNoun = "court" | "space";

const HALL = /sal[oó]n|sala|quincho|parrill|evento|espacio|hall|room|oficina|estudio|cowork/i;

export function nounFor(kinds: (string | null)[]): VenueNoun {
  const named = kinds.filter((k): k is string => Boolean(k?.trim()));
  if (named.length === 0) return "court";
  return named.every((k) => HALL.test(k)) ? "space" : "court";
}

export const venueNoun = cache(async (studioId: string): Promise<VenueNoun> => {
  const spaces = await db.space.findMany({
    where: { studioId, isActive: true },
    select: { kind: true, name: true },
  });
  // A space with no kind says what it is in its name: "Salón principal".
  return nounFor(spaces.map((s) => s.kind || s.name));
});
