import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/lib/db";
import { hasSeo, seoMetadata, seoProfile } from "@/lib/seo/business";
import { BusinessPage } from "@/components/business-page/business-page";
import { formatMoney } from "@/lib/money";
import { durationLabel } from "@/lib/appointments/guards";
import { asStyle, sectionsFor } from "@/lib/page-style";
import { availabilityQuery } from "@/lib/appointments/availability";
import { findSlots } from "@/lib/appointments/slots";
import { dateKeyInZone } from "@/lib/dates";
import { depositMethods } from "@/lib/appointments/methods";
import { waLink } from "@/lib/appointments/whatsapp-text";
import { BrandFooter } from "@/components/brand-footer";
import { BookingFlow, type FlowService } from "./booking-flow";
import { isOn } from "@/lib/flags";
import { openCourses } from "@/lib/courses";
import { Link } from "@/i18n/navigation";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio) return {};
  // With the Google extra: a title, description and card made to be found.
  if (await hasSeo(studio)) return seoMetadata(await seoProfile(studio));
  return {
    title: `${studio.name} — reservá tu turno`,
    description: `Reservá online en ${studio.name}: elegí servicio, día y horario.`,
  };
}

export default async function BookPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio || studio.vertical !== "APPOINTMENTS" || studio.suspendedAt) notFound();
  const t = await getTranslations("bookPublic");

  const [services, addOns, staff, locations, shifts] = await Promise.all([
    db.service.findMany({
      where: { studioId: studio.id, isActive: true },
      include: { category: true, staff: true },
      orderBy: [{ category: { position: "asc" } }, { position: "asc" }],
    }),
    db.addOn.findMany({ where: { studioId: studio.id, isActive: true }, orderBy: { name: "asc" } }),
    db.user.findMany({
      where: { studioId: studio.id, isActive: true, role: { in: ["OWNER", "ADMIN", "INSTRUCTOR"] }, workingHours: { some: {} } },
      select: { id: true, name: true, photoUrl: true },
      orderBy: { createdAt: "asc" },
    }),
    db.location.findMany({
      where: { studioId: studio.id, isActive: true },
      select: { id: true, name: true, address: true },
      orderBy: { createdAt: "asc" },
    }),
    db.workingHours.findMany({ where: { studioId: studio.id }, select: { staffId: true, locationId: true }, distinct: ["staffId", "locationId"] }),
  ]);
  // Where each professional works, so the flow offers only who is there.
  const staffLocations: Record<string, (string | null)[]> = {};
  for (const shift of shifts) (staffLocations[shift.staffId] ??= []).push(shift.locationId);

  const staffIds = new Set(staff.map((s) => s.id));
  const flowServices: FlowService[] = services
    .map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    category: s.category?.name ?? null,
    durationMin: s.durationMin,
    priceCents: s.priceCents,
    depositType: s.depositType,
    depositValue: s.depositValue,
    staffIds: (s.staff.length ? s.staff.map((x) => x.staffId) : [...staffIds]).filter((id) => staffIds.has(id)),
    // Her own pace or price, shown once she has picked who.
    staffOverrides: Object.fromEntries(
      s.staff
        .filter((x) => x.durationMin != null || x.priceCents != null)
        .map((x) => [x.staffId, { durationMin: x.durationMin, priceCents: x.priceCents }]),
    ),
    addOns: addOns
      // Extras for anything are offered on the first step, with the services.
      .filter((a) => a.serviceId === s.id)
      .map((a) => ({ id: a.id, name: a.name, durationMin: a.durationMin, priceCents: a.priceCents })),
    }))
    // Nobody with hours does it: listing it would only lead to "no times".
    .filter((s) => s.staffIds.length > 0);

  const { mp: canMp, transfer: canTransfer } = depositMethods(studio);
  const contact = waLink(studio.whatsappNumber, t("hello", { studio: studio.name }));

  const today = dateKeyInZone(new Date(), studio.timezone);
  const pick = flowServices[0];
  const todayTimes =
    pick && sectionsFor("APPOINTMENTS", asStyle(studio.pageStyle), studio.pageSections).includes("today") ? await freeToday(studio, pick.id, today, locale) : null;

  // Courses with sign-ups open, when the business has the extra.
  const courses = (await isOn(studio, "courses")) ? await openCourses(studio.id) : [];
  const tc = await getTranslations("coursePublic");
  const courseDay = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: studio.timezone });
  const coursesSection = courses.length > 0 && (
    <section id="cursos">
      <h2 className="mb-3 text-lg font-bold text-ink">{tc("section")}</h2>
      <ul className="space-y-3">
        {courses.map((c) => (
          <li key={c.id}>
            <Link
              href={`/b/${studio.slug}/curso/${c.id}`}
              className="pressable block rounded-[var(--radius-lg)] border border-line bg-surface p-4 shadow-[var(--shadow-soft)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{c.name}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {tc("by", { name: c.staff.name })} · {tc("sessions", { count: c.sessions.length })} ·{" "}
                    {tc("from", { date: courseDay.format(c.sessions[0].startsAt).replace(".", "") })}
                  </p>
                </div>
                <p className="shrink-0 whitespace-nowrap font-display text-base font-semibold tabular-nums text-ink">
                  {formatMoney(c.priceCents, studio.currency, locale)}
                </p>
              </div>
              <p className="mt-2 flex items-center justify-between gap-3 text-xs">
                <span className={c.placesLeft > 0 ? "text-ink-soft" : "text-critical"}>
                  {c.placesLeft > 0 ? tc("placesLeft", { count: c.placesLeft }) : tc("fullShort")}
                </span>
                <span className="whitespace-nowrap font-medium text-accent">{tc("seeCourse")} →</span>
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <BusinessPage
      studio={studio}
      vertical="APPOINTMENTS"
      locale={locale}
      contact={contact}
      address={locations.length === 1 ? locations[0].address : null}
      offers={flowServices.map((s) => ({
        name: s.name,
        detail: durationLabel(s.durationMin),
        price: formatMoney(s.priceCents, studio.currency, locale),
        href: `#reservar:s=${s.id}`,
      }))}
      staff={staff}
      today={pick && todayTimes ? { service: pick.name, times: todayTimes } : null}
      footer={<BrandFooter />}
      // Courses always go last: the page is for booking first.
      bottom={coursesSection || null}
      classicHeader={
        <header className="mb-6 text-center">
          {studio.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={studio.logoUrl} alt={studio.name} className="mx-auto mb-3 h-16 object-contain" />
          ) : null}
          <h1 className="text-[32px] font-extrabold leading-tight">{studio.name}</h1>
          <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
          {/* Where it is, when there is one place: a tap opens the map. */}
          {locations.length === 1 && locations[0].address && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locations[0].address)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-sm text-ink-soft underline-offset-4 hover:underline"
            >
              📍 {locations[0].address}
            </a>
          )}
          {contact && (
            <a href={contact} className="mt-2 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline">
              {t("askOnWhatsapp")}
            </a>
          )}
        </header>
      }
    >
      {flowServices.length === 0 || staff.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] bg-surface p-6 text-center text-sm text-muted shadow-[var(--shadow-soft)]">
          {t("notReady")}
        </p>
      ) : (
        <BookingFlow
          slug={studio.slug}
          services={flowServices}
          extras={addOns
            .filter((a) => a.serviceId === null)
            .map((a) => ({ id: a.id, name: a.name, durationMin: a.durationMin, priceCents: a.priceCents }))}
          staff={staff}
          currency={studio.currency}
          timeZone={studio.timezone}
          today={today}
          cancellationCutoffHours={studio.cancellationCutoffHours}
          depositRefundable={studio.depositRefundable}
          methods={{ mp: canMp, transfer: canTransfer }}
          whatsappAuto={studio.waMode === "CLOUD"}
          mpFee={{ mpFeePassedOn: studio.mpFeePassedOn, mpFeeBps: studio.mpFeeBps }}
          locations={locations}
          staffLocations={staffLocations}
        />
      )}
    </BusinessPage>
  );
}


/** Up to six start times still free today for one service, with whoever is free. */
async function freeToday(
  studio: Parameters<typeof availabilityQuery>[0],
  serviceId: string,
  today: string,
  locale: string,
) {
  const found = await availabilityQuery(studio, { serviceId, fromDate: today, days: 1 }).catch(() => null);
  if (!found) return null;
  const day = findSlots(found.query).find((d) => d.date === today);
  const fmt = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-UY", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: studio.timezone });
  return (day?.slots ?? []).slice(0, 6).map((slot) => ({
    label: fmt.format(slot.start),
    href: `#reservar:s=${serviceId}&t=${encodeURIComponent(slot.start.toISOString())}`,
  }));
}
