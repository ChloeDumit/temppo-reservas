import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { accentVars } from "@/lib/color";
import { formatMoney } from "@/lib/money";
import { depositMethods } from "@/lib/appointments/methods";
import { onlineSurchargeFor } from "@/lib/appointments/deposit";
import { waLink } from "@/lib/appointments/whatsapp-text";
import { Badge } from "@/components/ui/badge";
import { BrandFooter } from "@/components/brand-footer";
import { CopyButton } from "@/components/app/copy-button";
import { CelebrationBadge } from "@/components/app/celebration";
import type { findEnrollmentByToken } from "@/lib/courses";
import { PayCourseForm } from "./course-forms";

type Enrollment = NonNullable<Awaited<ReturnType<typeof findEnrollmentByToken>>>;

/**
 * Her place in a course, behind her link: the dates, what is owed, and how to
 * pay the seña. Dropping out is talked through with the business, for now.
 */
export async function CourseManage({
  enrollment,
  token,
  locale,
  paid,
  isNew,
}: {
  enrollment: Enrollment;
  token: string;
  locale: string;
  /** Back from Mercado Pago; the webhook is what actually confirms. */
  paid?: boolean;
  isNew?: boolean;
}) {
  const { studio, course } = enrollment;
  const t = await getTranslations("courseManage");
  const now = new Date();

  const transfer = await db.payment.findFirst({
    where: { courseEnrollmentId: enrollment.id, method: "BANK_TRANSFER", status: "PENDING" },
  });

  // A hold that ran out is over, even before the sweep marks it so.
  const holdOver = enrollment.status === "PENDING_PAYMENT" && enrollment.holdExpiresAt !== null && enrollment.holdExpiresAt <= now;
  const status = holdOver ? "EXPIRED" : enrollment.status === "CANCELLED" && enrollment.cancelReason === "hold_expired" ? "EXPIRED" : enrollment.status;
  const owes = status === "PENDING_PAYMENT" && enrollment.depositCents > 0 && enrollment.depositStatus !== "PAID";

  const money = (cents: number) => formatMoney(cents, studio.currency, locale);
  const methods = depositMethods(studio);
  const mpSurcharge = methods.mp ? onlineSurchargeFor(enrollment.depositCents, studio) : 0;
  const day = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: studio.timezone });
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: studio.timezone });
  const name = enrollment.client.user.name;
  const contact = waLink(studio.whatsappNumber, t("hello", { course: course.name, name }));
  const receipt =
    transfer &&
    waLink(studio.whatsappNumber, t("receiptMessage", { code: transfer.shortCode ?? "", name, amount: money(transfer.amountCents), course: course.name }));

  const badge = {
    PENDING_PAYMENT: <Badge tone="caution">{transfer ? t("statusTransfer") : t("statusPending")}</Badge>,
    CONFIRMED: <Badge tone="positive">{t("statusConfirmed")}</Badge>,
    CANCELLED: <Badge>{t("statusCancelled")}</Badge>,
    EXPIRED: <Badge tone="critical">{t("statusExpired")}</Badge>,
  }[status];
  const card = "rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-[var(--shadow-soft)]";
  const celebrate = (isNew || paid) && status === "CONFIRMED";

  return (
    <div className="accent-scope flex min-h-dvh flex-col" style={accentVars(studio.accentColor)}>
      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-16 pt-8">
        <header className="text-center">
          {celebrate && <CelebrationBadge />}
          <p className="text-sm font-medium text-ink-soft">{studio.name}</p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight text-ink">
            {celebrate ? t("youreIn", { name: name.split(" ")[0] }) : course.name}
          </h1>
          {celebrate && <p className="mt-1 text-sm text-muted">{course.name}</p>}
          {isNew && owes && !transfer && <p className="mt-1 text-sm text-muted">{t("heldFor", { minutes: studio.holdMinutes })}</p>}
        </header>

        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 text-sm text-ink-soft">
              {t("by", { name: course.staff.name })}
              {course.location ? ` · ${course.location.name}` : ""}
            </p>
            {badge}
          </div>
          <ul className="mt-4 space-y-1 border-t border-line pt-4 text-sm text-ink">
            {course.sessions.map((s) => (
              <li key={s.id} className="flex justify-between gap-3">
                <span className="first-letter:uppercase">{day.format(s.startsAt).replace(".", "")}</span>
                <span className="whitespace-nowrap tabular-nums text-ink-soft">
                  {time.format(s.startsAt)}–{time.format(s.endsAt)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1 border-t border-line pt-4 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{t("total")}</dt>
              <dd className="whitespace-nowrap tabular-nums text-ink">{money(enrollment.priceCents)}</dd>
            </div>
            {enrollment.depositCents > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{t("deposit")}</dt>
                <dd className="whitespace-nowrap tabular-nums text-ink">
                  {money(enrollment.depositCents)}
                  {enrollment.depositStatus === "PAID" ? ` · ${t("depositPaid")}` : ""}
                </dd>
              </div>
            )}
            {enrollment.depositStatus === "PAID" && enrollment.priceCents > enrollment.depositCents && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{t("balance")}</dt>
                <dd className="whitespace-nowrap tabular-nums text-ink">{money(enrollment.priceCents - enrollment.depositCents)}</dd>
              </div>
            )}
          </dl>
        </section>

        {paid && owes && <p className="rounded-[var(--radius-md)] bg-sunken px-4 py-3 text-sm text-ink-soft">{t("checkingPayment")}</p>}

        {status === "EXPIRED" && (
          <p className="rounded-[var(--radius-md)] bg-caution-soft px-4 py-3 text-sm text-caution">
            {enrollment.depositStatus === "REFUNDED" ? t("paidTooLate") : t("expired")}
          </p>
        )}

        {owes && (
          <section className={card}>
            <h2 className="text-base font-semibold text-ink">{t("payTitle")}</h2>
            <p className="mt-1 text-sm text-ink-soft">{t("payBody", { amount: money(enrollment.depositCents) })}</p>
            {transfer?.shortCode ? (
              <div className="mt-4 rounded-[var(--radius-md)] bg-sunken p-4 text-center">
                {studio.transferInstructions && (
                  <p className="mb-3 whitespace-pre-line rounded-[var(--radius-md)] border border-line bg-surface px-3 py-2.5 text-left text-sm text-ink">
                    {studio.transferInstructions}
                  </p>
                )}
                <p className="text-xs uppercase tracking-widest text-muted">{t("yourCode")}</p>
                <p className="mt-1 font-display text-2xl tracking-widest text-ink">{transfer.shortCode}</p>
                <div className="mt-2 flex justify-center">
                  <CopyButton value={transfer.shortCode} label={t("copyCode")} copiedLabel={t("copiedCode")} />
                </div>
                <p className="mt-3 text-xs text-muted">{t("transferNote")}</p>
                {receipt && (
                  <a href={receipt} className="mt-2 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline">
                    {t("sendReceipt")}
                  </a>
                )}
              </div>
            ) : (
              <PayCourseForm
                token={token}
                methods={methods}
                email=""
                surchargeLabel={mpSurcharge ? money(enrollment.depositCents + mpSurcharge) : null}
                copy={{
                  payOnline: t("payOnline"),
                  payTransfer: t("payTransfer"),
                  emailLabel: t("emailLabel"),
                  generic: t("generic"),
                  expired: t("expired"),
                }}
              />
            )}
          </section>
        )}

        <p className="px-2 text-center text-xs text-muted">{t("saveLink")}</p>

        {contact && (
          <p className="text-center">
            <a href={contact} className="text-sm font-medium text-accent underline-offset-4 hover:underline">
              {status === "CONFIRMED" ? t("cantCome") : t("ask")}
            </a>
          </p>
        )}
      </main>
      <BrandFooter />
    </div>
  );
}
