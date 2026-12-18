"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { cancelEnrollmentAction, deleteCourseAction, type CourseState } from "../actions";

/** «Sacar del curso», after asking. The money, if any, she settles with the person. */
export function CancelEnrollment({ id, name, paid }: { id: string; name: string; paid: boolean }) {
  return (
    <form
      action={cancelEnrollmentAction}
      onSubmit={(e) => {
        const note = paid ? " Ya pagó la seña: si corresponde devolverla, lo arreglás directamente." : "";
        if (!window.confirm(`¿Sacar a ${name} del curso? Su lugar queda libre.${note}`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="enrollmentId" value={id} />
      <button className="text-xs font-medium text-critical underline-offset-4 hover:underline">Sacar del curso</button>
    </form>
  );
}

/** Only for a course nobody signed up to. */
export function DeleteCourse({ id, name }: { id: string; name: string }) {
  const [state, submit] = useActionState<CourseState, FormData>(deleteCourseAction, null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) router.push("/courses");
  }, [state, router]);
  return (
    <form
      action={submit}
      onSubmit={(e) => {
        if (!window.confirm(`¿Borrar «${name}»? Sale de tu página y de la agenda.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="text-sm font-medium text-critical underline-offset-4 hover:underline">Borrar curso</button>
      {state?.ok === false && <p className="mt-1 text-xs text-critical">{state.message}</p>}
    </form>
  );
}
