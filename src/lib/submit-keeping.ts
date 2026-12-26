import { startTransition, type FormEvent } from "react";

/**
 * For a form whose fields must survive an error.
 *
 * React empties an uncontrolled form once its action finishes, whatever the
 * action answered, so one bad field cost the person every other one they had
 * typed. Submitting by hand keeps them. Pair it with the pending flag from
 * useActionState, since useFormStatus does not see a submit made this way.
 */
export function submitKeeping(action: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  };
}
