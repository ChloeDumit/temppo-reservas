"use server";

import { db } from "@/lib/db";
import { assertUser, ADMIN_ROLES } from "@/lib/auth/guards";

/**
 * Marks the guided tour as seen for this account.
 *
 * Called the moment the tour opens rather than when it finishes: a walkthrough
 * that reappears because someone closed the app halfway through is the exact
 * thing this is meant to prevent. Replaying it stays available on demand.
 */
export async function markTourSeenAction() {
  const user = await assertUser();
  if (user.tourSeenAt) return;

  await db.user.update({
    where: { id: user.id },
    data: { tourSeenAt: new Date() },
  });
}

/**
 * How far the studio has actually got with its setup.
 *
 * Fetched when the tour opens rather than passed down from the layout: this is
 * a handful of counts, and a walkthrough that runs once must not put them on the path of
 * every page view. Re-read each time the tour resumes, so a step the owner has
 * just completed is ticked off by the time they come back to it.
 */
export async function tourProgressAction(): Promise<Record<string, number>> {
  const user = await assertUser();

  // Only the roles that can run setup see the counts behind it.
  if (!ADMIN_ROLES.includes(user.role)) return {};

  const studioId = user.studioId;

  if (user.studio.vertical === "APPOINTMENTS") {
    const [services, hours, clients] = await Promise.all([
      db.service.count({ where: { studioId, isActive: true } }),
      db.workingHours.count({ where: { studioId } }),
      db.user.count({ where: { studioId, role: "STUDENT", isActive: true } }),
    ]);
    return {
      services,
      hours,
      clients,
      whatsapp: user.studio.whatsappNumber ? 1 : 0,
      mercadoPago: user.studio.mpConnectedAt ? 1 : 0,
    };
  }

  if (user.studio.vertical === "VENUES") {
    const [spaces, bands, deposits] = await Promise.all([
      db.space.count({ where: { studioId, isActive: true, hours: { some: {} } } }),
      db.spacePriceBand.count({ where: { space: { studioId, isActive: true } } }),
      db.space.count({ where: { studioId, isActive: true, depositType: { not: "NONE" } } }),
    ]);
    return {
      spaces,
      bands,
      deposits,
      transfer: user.studio.transferInstructions ? 1 : 0,
      whatsapp: user.studio.whatsappNumber ? 1 : 0,
      mercadoPago: user.studio.mpConnectedAt ? 1 : 0,
    };
  }

  const [locations, teachers, packs, classes, students, spots] = await Promise.all([
    db.location.count({ where: { studioId, isActive: true } }),
    db.instructorProfile.count({ where: { user: { studioId, isActive: true } } }),
    db.classPack.count({ where: { studioId } }),
    db.classTemplate.count({ where: { studioId } }),
    db.user.count({ where: { studioId, role: "STUDENT", isActive: true } }),
    db.recurringBooking.count({ where: { studioId, status: "ACTIVE" } }),
  ]);

  return { locations, teachers, packs, classes, students, spots };
}
