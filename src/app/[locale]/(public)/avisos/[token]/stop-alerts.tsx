"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { removeMatchAlertAction } from "../../r/[slug]/actions";

export function StopAlerts({ token, copy }: { token: string; copy: { ask: string; stop: string; stopped: string; failed: string } }) {
  const [state, setState] = useState<"ask" | "stopped" | "failed">("ask");
  const [pending, startTransition] = useTransition();

  if (state === "stopped") return <p className="text-sm text-ink-soft">{copy.stopped}</p>;
  return (
    <>
      <p className="text-sm text-ink-soft">{copy.ask}</p>
      {state === "failed" && <p className="mt-2 text-sm text-critical">{copy.failed}</p>}
      <Button
        type="button"
        className="mt-4 w-full"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            try {
              await removeMatchAlertAction(token);
              setState("stopped");
            } catch {
              setState("failed");
            }
          })
        }
      >
        {copy.stop}
      </Button>
    </>
  );
}
