import type { Vertical } from "@/generated/prisma/enums";

/*
  What a business offers. `vertical` is its main product, fixed at signup;
  `verticals` is everything it offers, the main one included. A row written
  before `verticals` existed has it empty, and reads as offering only its main
  product, exactly as it always did.

  Use offers() for "may this business use this screen / page / job" and keep
  reading `vertical` for "which is its home": the default landing page, the
  price list, the domain.
*/

type WithVerticals = { vertical: Vertical; verticals?: Vertical[] | null };

const ORDER: Vertical[] = ["APPOINTMENTS", "CLASSES", "VENUES"];

/** Every product the business offers, main one first, the rest in a fixed order. */
export function studioVerticals(studio: WithVerticals): Vertical[] {
  const extra = (studio.verticals ?? []).filter((v) => v !== studio.vertical);
  return [studio.vertical, ...ORDER.filter((v) => extra.includes(v))];
}

export function offers(studio: WithVerticals, vertical: Vertical): boolean {
  return studio.vertical === vertical || (studio.verticals ?? []).includes(vertical);
}

/** More than one product under the same roof. */
export function isMixed(studio: WithVerticals): boolean {
  return studioVerticals(studio).length > 1;
}
