import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/lib/db";
import { hasSeo, seoMetadata, seoProfile } from "@/lib/seo/business";
import { BusinessPage } from "@/components/business-page/business-page";
import { formatMoney } from "@/lib/money";
import { waLink } from "@/lib/appointments/whatsapp-text";
import { ensureInstances } from "@/lib/classes";
import { addDays, formatDateTime } from "@/lib/dates";
import { Brand } from "@/components/brand";
import { LeadForm } from "./lead-form";
import { offersNow } from "@/lib/verticals-server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio) return {};
  // With the Google extra: a title, description and card made to be found.
  if (await hasSeo(studio)) return seoMetadata(await seoProfile(studio));
  return {
    title: `${studio.name} — clase de prueba`,
    description: `Reservá tu clase de prueba gratis en ${studio.name}.`,
  };
}

export default async function TrialPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ utm_source?: string; source?: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const query = await searchParams;

  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio) notFound();
  // An appointment business has a booking page, not a trial-class form.
  if ((await offersNow(studio, "APPOINTMENTS")) && !(await offersNow(studio, "CLASSES"))) redirect({ href: `/b/${slug}`, locale });

  const t = await getTranslations("trial");
  await ensureInstances(studio);

  const now = new Date();
  const upcoming = await db.classInstance.findMany({
    where: {
      studioId: studio.id,
      status: "SCHEDULED",
      allowTrialBooking: true,
      startsAt: { gt: now, lte: addDays(now, 14) },
    },
    orderBy: { startsAt: "asc" },
    take: 30,
    include: {
      _count: { select: { bookings: { where: { status: { in: ["BOOKED", "ATTENDED"] } } } } },
    },
  });

  // Only offer times that still have room.
  const options = upcoming
    .filter((klass) => klass._count.bookings < klass.capacity)
    .map((klass) => ({
      id: klass.id,
      label: `${formatDateTime(klass.startsAt, studio.timezone, locale)} · ${klass.name}`,
    }));

  const packs = await db.classPack.findMany({
    where: { studioId: studio.id, isActive: true },
    orderBy: { priceCents: "asc" },
    take: 4,
    select: { name: true, credits: true, isUnlimited: true, priceCents: true },
  });

  return (
    <BusinessPage
      studio={studio}
      vertical="CLASSES"
      locale={locale}
      contact={waLink(studio.whatsappNumber, studio.name)}
      address={null}
      width="md"
      offers={packs.map((p) => ({
        name: p.name,
        detail: p.isUnlimited ? null : `${p.credits} ${locale === "en" ? (p.credits === 1 ? "class" : "classes") : p.credits === 1 ? "clase" : "clases"}`,
        price: formatMoney(p.priceCents, studio.currency, locale),
      }))}
      flowTitle={{ title: t("title"), subtitle: options.length ? t("subtitle") : t("noClasses") }}
      footer={
        <footer className="flex items-center justify-center gap-2 pb-8 text-xs text-muted">
          {t("poweredBy")} <Brand subdued className="text-xs" />
        </footer>
      }
      classicHeader={
      <header className="mb-8 text-center">
        {studio.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={studio.logoUrl}
            alt={studio.name}
            className="mx-auto mb-3 h-14 object-contain"
          />
        ) : null}
        <p className="text-sm font-medium uppercase tracking-widest text-accent">
          {studio.name}
        </p>
        <h1 className="mt-2 text-3xl">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted">{t("subtitle")}</p>
        {options.length === 0 && (
          <p className="mt-3 text-sm text-muted">{t("noClasses")}</p>
        )}
      </header>
      }
    >
      <LeadForm
        slug={studio.slug}
        classes={options}
        source={query.utm_source ?? query.source}
      />
    </BusinessPage>
  );
}
