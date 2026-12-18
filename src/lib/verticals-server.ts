import "server-only";
import type { Vertical } from "@/generated/prisma/enums";
import type { Studio } from "@/generated/prisma/client";
import { isOn } from "@/lib/flags";
import { isMixed } from "@/lib/verticals";

/*
  offers() and isMixed() with the "mixed" feature flag applied. While the flag
  is off for a business, it offers only its main product, whatever its
  `verticals` list says: exactly what it did before businesses could combine.
  A business with one product never reads the flag at all.
*/

type FlaggedStudio = Pick<Studio, "vertical" | "verticals" | "extras">;

export async function offersNow(studio: FlaggedStudio, vertical: Vertical): Promise<boolean> {
  if (studio.vertical === vertical) return true;
  if (!(studio.verticals ?? []).includes(vertical)) return false;
  return isOn(studio, "mixed");
}

export async function isMixedNow(studio: FlaggedStudio): Promise<boolean> {
  return isMixed(studio) && isOn(studio, "mixed");
}
