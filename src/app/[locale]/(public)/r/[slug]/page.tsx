import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/lib/db";
import { hasSeo, seoMetadata, seoProfile } from "@/lib/seo/business";
import { BusinessPage } from "@/components/business-page/business-page";
import { formatMoney } from "@/lib/money";
import { waLink } from "@/lib/appointments/whatsapp-text";
import { priceRange } from "@/lib/venues/pricing";
import { depositFor } from "@/lib/appointments/deposit";
import { BrandFooter } from "@/components/brand-footer";
import { RentalFlow, type FlowSpace } from "./rental-flow";
import { isMixedNow, offersNow } from "@/lib/verticals-server";
import { Link } from "@/i18n/navigation";
import { Icon } from "@/components/app/icon";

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
    title: `${studio.name} — reservá tu cancha`,
    description: `Reservá online en ${studio.name}: elegí día, horario y duración.`,
  };
}

export default async function RentPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio || !(await offersNow(studio, "VENUES")) || studio.suspendedAt) notFound();

  const t = await getTranslations("rentPublic");

  const spaces = await db.space.findMany({
    where: { studioId: studio.id, isActive: true },
    include: { hours: true, bands: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });

  /*
    A space with no opening hours can never return a time, so listing it would
    only lead someone to an empty grid and a shrug.
  */
  const bookable: FlowSpace[] = spaces
    .filter((s) => s.hours.length > 0 && s.durationsMin.length > 0)
    .map((s) => ({
      id: s.id,
      name: s.name,
      kind: s.kind,
      durationsMin: s.durationsMin,
      fromCents: priceRange(s).minCents,
      /*
        Enough to say a seña applies, from the cheapest hour this court has.
        Which court a booking lands on is only known once it is made, so the
        flow says that one is coming rather than quoting a number it might
        have to take back.
      */
      depositHintCents: depositFor(
        s.depositType,
        s.depositValue,
        priceRange(s).minCents,
      ),
    }));

  const contact = waLink(studio.whatsappNumber, t("hello", { studio: studio.name }));

  // Resolved here so the client component carries no translation machinery.
  const copy = {
    askKind: t("askKind"),
    askDuration: t("askDuration"),
    askDay: t("askDay"),
    askTime: t("askTime"),
    askWho: t("askWho"),
    from: t("from"),
    today: t("today"),
    freeCount: t.raw("freeCount"),
    pickCourt: t("pickCourt"),
    courtChosen: t.raw("courtChosen"),
    anySpace: t("anySpace"),
    summaryWhen: t("summaryWhen"),
    summaryWhat: t("summaryWhat"),
    summaryTotal: t("summaryTotal"),
    depositWarning: t("depositWarning"),
    holdAndPay: t("holdAndPay"),
    phoneHint: t("phoneHint"),
    back: t("back"),
    loading: t("loading"),
    noTimes: t("noTimes"),
    name: t("name"),
    phone: t("phone"),
    notes: t("notes"),
    confirm: t("confirm"),
    booking: t("booking"),
    taken: t("taken"),
    generic: t("generic"),
    doneTitle: t("doneTitle"),
    heldTitle: t("heldTitle"),
    /*
      Raw on purpose: the amount is only known once the booking comes back, so
      the flow fills {amount} in the browser. Asking t() for it here would be
      asking next-intl to format a placeholder nothing can supply yet.
    */
    payToHold: t.raw("payToHold"),
    payNow: t("payNow"),
    manageLink: t("manageLink"),
  };

  // One line per kind of space, from its cheapest hour.
  const kinds = [...new Set(bookable.map((s) => s.kind))].map((kind) => ({
    name: kind ?? bookable.find((s) => s.kind === kind)!.name,
    detail: null,
    price: t("from") + " " + formatMoney(Math.min(...bookable.filter((s) => s.kind === kind).map((s) => s.fromCents)), studio.currency, locale),
  }));
  // In a business with more than one product, back to what to book.
  const backLabel = (await isMixedNow(studio)) ? (await getTranslations("bookDoors"))("back") : null;

  return (
    <BusinessPage
      studio={studio}
      vertical="VENUES"
      locale={locale}
      contact={contact}
      address={null}
      offers={kinds}
      footer={<BrandFooter />}
      classicHeader={
      <header className="mb-6 text-center">
        {studio.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={studio.logoUrl} alt={studio.name} className="mx-auto mb-3 h-16 object-contain" />
        ) : null}
        <h1 className="text-[28px] leading-tight">{studio.name}</h1>
        <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
        {contact && (
          <a
            href={contact}
            className="mt-2 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline"
          >
            {t("askOnWhatsapp")}
          </a>
        )}
      </header>
      }
    >
      {backLabel && (
        <Link href={`/b/${studio.slug}`} className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-ink-soft">
          <Icon name="chevronLeft" className="size-4" />
          {backLabel}
        </Link>
      )}
      {bookable.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] bg-surface p-6 text-center text-sm text-muted shadow-[var(--shadow-soft)]">
          {t("notReady")}
        </p>
      ) : (
        <RentalFlow
          slug={studio.slug}
          spaces={bookable}
          currency={studio.currency}
          locale={locale}
          copy={copy}
        />
      )}
    </BusinessPage>
  );
}
