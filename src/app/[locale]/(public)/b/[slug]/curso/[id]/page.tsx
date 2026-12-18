import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { accentVars } from "@/lib/color";
import { formatMoney } from "@/lib/money";
import { isOn } from "@/lib/flags";
import { placesTaken } from "@/lib/courses";
import { depositMethods } from "@/lib/appointments/methods";
import { waLink } from "@/lib/appointments/whatsapp-text";
import { BrandFooter } from "@/components/brand-footer";
import { EnrollForm } from "./enroll-form";

async function load(slug: string, id: string) {
  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio || studio.vertical !== "APPOINTMENTS" || studio.suspendedAt || !(await isOn(studio, "courses"))) return null;
  const course = await db.course.findFirst({
    where: { id, studioId: studio.id },
    include: {
      sessions: { orderBy: { startsAt: "asc" } },
      staff: { select: { name: true } },
      location: { select: { name: true, address: true } },
    },
  });
  return course ? { studio, course } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string; id: string }> }): Promise<Metadata> {
  const { slug, id } = await params;
  const found = await load(slug, id);
  if (!found) return {};
  return {
    title: `${found.course.name} — ${found.studio.name}`,
    description: found.course.description?.slice(0, 160) ?? `Anotate a ${found.course.name} en ${found.studio.name}.`,
  };
}

/** One course, and the form to take a place in it. */
export default async function CoursePublicPage({ params }: { params: Promise<{ locale: string; slug: string; id: string }> }) {
  const { locale, slug, id } = await params;
  setRequestLocale(locale);
  const found = await load(slug, id);
  if (!found) notFound();
  const { studio, course } = found;
  const t = await getTranslations("coursePublic");
  const now = new Date();

  const left = Math.max(0, course.capacity - (await placesTaken(course.id, now)));
  const started = !course.sessions[0] || course.sessions[0].startsAt <= now;
  const methods = depositMethods(studio);
  const deposit = methods.mp || methods.transfer ? Math.min(course.depositCents, course.priceCents) : 0;
  const money = (cents: number) => formatMoney(cents, studio.currency, locale);
  const contact = waLink(studio.whatsappNumber, t("hello", { course: course.name }));

  const day = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: studio.timezone });
  const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: studio.timezone });

  const closedReason = started ? t("started") : !course.isOpen ? t("closed") : left === 0 ? t("full") : null;
  const card = "rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-[var(--shadow-soft)]";

  return (
    <div className="accent-scope flex min-h-dvh flex-col" style={accentVars(studio.accentColor)}>
      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-16 pt-8">
        <header className="text-center">
          <Link href={`/b/${studio.slug}`} className="text-sm font-medium text-ink-soft underline-offset-4 hover:underline">
            {studio.name}
          </Link>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight text-ink">{course.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {t("by", { name: course.staff.name })}
            {course.location ? ` · ${course.location.name}` : ""}
          </p>
        </header>

        <section className={card}>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{t("price")}</dt>
              <dd className="whitespace-nowrap font-medium tabular-nums text-ink">{money(course.priceCents)}</dd>
            </div>
            {deposit > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{t("deposit")}</dt>
                <dd className="whitespace-nowrap tabular-nums text-ink">{money(deposit)}</dd>
              </div>
            )}
            {!closedReason && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{t("places")}</dt>
                <dd className="whitespace-nowrap tabular-nums text-ink">{t("placesLeft", { count: left })}</dd>
              </div>
            )}
          </dl>

          <div className="mt-4 border-t border-line pt-4">
            <p className="mb-2 text-sm font-medium text-ink-soft">{t("sessions", { count: course.sessions.length })}</p>
            <ul className="space-y-1 text-sm text-ink">
              {course.sessions.map((s) => (
                <li key={s.id} className="flex justify-between gap-3">
                  <span className="first-letter:uppercase">{day.format(s.startsAt).replace(".", "")}</span>
                  <span className="whitespace-nowrap tabular-nums text-ink-soft">
                    {time.format(s.startsAt)}–{time.format(s.endsAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {course.location?.address && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(course.location.address)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-block text-sm text-ink-soft underline-offset-4 hover:underline"
            >
              📍 {course.location.address}
            </a>
          )}
        </section>

        {course.description && (
          <section className={card}>
            <p className="whitespace-pre-line text-sm text-ink-soft">{course.description}</p>
          </section>
        )}

        <section className={card}>
          {closedReason ? (
            <p className="text-center text-sm text-ink-soft">{closedReason}</p>
          ) : (
            <>
              <h2 className="mb-1 text-base font-semibold text-ink">{t("signUp")}</h2>
              <p className="mb-4 text-sm text-muted">
                {deposit > 0 ? t("signUpDeposit", { amount: money(deposit), minutes: studio.holdMinutes }) : t("signUpFree")}
              </p>
              <EnrollForm slug={studio.slug} courseId={course.id} cta={deposit > 0 ? t("ctaDeposit") : t("cta")} />
            </>
          )}
        </section>

        {contact && (
          <p className="text-center">
            <a href={contact} className="text-sm font-medium text-accent underline-offset-4 hover:underline">
              {t("ask")}
            </a>
          </p>
        )}
      </main>
      <BrandFooter />
    </div>
  );
}
