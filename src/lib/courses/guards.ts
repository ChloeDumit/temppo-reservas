import "server-only";
import { redirect } from "next/navigation";
import { requireAppointmentAdmin } from "@/lib/appointments/guards";
import { isOn } from "@/lib/flags";

/** Course screens, for an appointment business with the extra. Without it, settings, where it can be asked for. */
export async function requireCoursesAdmin() {
  const user = await requireAppointmentAdmin();
  if (!(await isOn(user.studio, "courses"))) redirect("/settings#cursos");
  return user;
}
