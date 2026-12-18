"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertStaff } from "@/lib/auth/guards";
import { recordAudit } from "@/lib/audit";

/** The gift from a full card was handed over. */
export async function markRewardDeliveredAction(formData: FormData) {
  const user = await assertStaff();
  const id = String(formData.get("id") ?? "");
  const done = await db.loyaltyReward.updateMany({
    where: { id, studioId: user.studioId, deliveredAt: null },
    data: { deliveredAt: new Date() },
  });
  if (!done.count) return;
  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "loyalty.reward_delivered",
    entityType: "LoyaltyReward",
    entityId: id,
  });
  revalidatePath("/[locale]/(app)/clients/[id]", "page");
  revalidatePath("/[locale]/(app)/students/[id]", "page");
}
