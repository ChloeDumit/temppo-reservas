import "server-only";
import { redirect } from "next/navigation";
import { requireAdmin, requireStaff } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/auth/session";
import { offersNow } from "@/lib/verticals-server";

/*
  Appointment screens make no sense for a class studio and vice versa; a
  stray link lands on the studio's own home instead of an empty page.
*/

export async function requireAppointmentStaff() {
  const user = await requireStaff();
  if (!(await offersNow(user.studio, "APPOINTMENTS"))) redirect("/dashboard");
  return user;
}

export async function requireAppointmentAdmin() {
  const user = await requireAdmin();
  if (!(await offersNow(user.studio, "APPOINTMENTS"))) redirect("/dashboard");
  return user;
}

/**
 * The other way round: a class screen reached by a business that does not run
 * classes — a typed URL, an old bookmark — sends it home. Appointment clients
 * go to their appointments, everyone else to their dashboard. Used by the
 * class routes' layouts.
 */
export async function forbidNonClassStudios() {
  const user = await getCurrentUser();
  if (!user || (await offersNow(user.studio, "CLASSES"))) return;
  redirect(user.studio.vertical === "APPOINTMENTS" && user.role === "STUDENT" ? "/appointments" : "/dashboard");
}

/** Minutes as "1 h 30 min" for a service card. */
export function durationLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
