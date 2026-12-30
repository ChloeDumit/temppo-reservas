import { NextRequest, NextResponse } from "next/server";
import { runWakeup, sendDueReminders } from "@/lib/reminders";
import { planSweep } from "@/lib/sweep";

// Long enough for a batch of studios; reminders are I/O bound.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Scheduled job. Vercel Cron sends an Authorization header built from
 * CRON_SECRET; keep the secret set in production or this refuses to run.
 *
 * Called every 15 minutes, but the full round runs once an hour from 7 to 23
 * (see lib/sweep.ts): each query keeps Neon awake, and billing, for 5 minutes.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;

  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }

  try {
    // Decided without a query: most calls end here and let the database sleep.
    const plan = await planSweep();
    if (plan.kind === "none") return NextResponse.json({ ok: true, sweep: "none" });
    const result = plan.kind === "full" ? await sendDueReminders() : await runWakeup();
    await plan.done();
    return NextResponse.json({ ok: true, sweep: plan.kind, ...result });
  } catch (error) {
    console.error("[cron/reminders]", error);
    return NextResponse.json({ ok: false, error: String(error) }, { status: 500 });
  }
}
