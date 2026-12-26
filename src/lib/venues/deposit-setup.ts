import "server-only";
import { db } from "@/lib/db";
import { depositMethods } from "@/lib/appointments/methods";

type DepositStudio = Parameters<typeof depositMethods>[0] & {
  id: string;
  transferInstructions: string | null;
};

/**
 * Whether the seña a club asks for can actually be paid.
 *
 * With no way to pay it the booking page asks for nothing and confirms
 * outright (see depositMethods), so a club that set a seña and nothing else
 * would find out from an empty court. Null when there is nothing to fix.
 */
export async function depositGap(studio: DepositStudio): Promise<"noWhatsapp" | "noMethod" | "noAccount" | null> {
  const methods = depositMethods(studio);
  const gap =
    !methods.mp && !methods.transfer
      ? studio.acceptTransfer
        ? "noWhatsapp"
        : "noMethod"
      : methods.transfer && !studio.transferInstructions
        ? "noAccount"
        : null;
  if (!gap) return null;

  const asking = await db.space.count({
    where: { studioId: studio.id, isActive: true, depositType: { not: "NONE" }, depositValue: { gt: 0 } },
  });
  return asking > 0 ? gap : null;
}
