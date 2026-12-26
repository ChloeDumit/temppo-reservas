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
import { depositMethods } from "@/lib/appointments/methods";
import { BrandFooter } from "@/components/brand-footer";
import { RentalFlow, type FlowSpace } from "./rental-flow";
import { clubAppMetadata, shortClubName } from "@/lib/venues/club-app";
import { nounFor } from "@/lib/venues/noun";
import { defaultPlayers, openMatches, shareCents, spotsLeft } from "@/lib/venues/matches";
import { OpenMatches, type PublicMatch } from "./open-matches";
import { MatchAlerts } from "./match-alerts";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio) return {};
  // Saved to a phone, it is the club's own icon and page.
  const app = clubAppMetadata(studio, locale);
  // With the Google extra: a title, description and card made to be found.
  if (await hasSeo(studio)) return { ...(await seoMetadata(await seoProfile(studio))), ...app };
  return {
    ...app,
    title: `${studio.name} — reservá tu cancha`,
    description: `Reservá online en ${studio.name}: elegí día, horario y duración.`,
  };
}

export default async function RentPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ partido?: string }>;
}) {
  const { locale, slug } = await params;
  const { partido } = await searchParams;
  setRequestLocale(locale);

  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio || studio.vertical !== "VENUES" || studio.suspendedAt) notFound();

  const t = await getTranslations("rentPublic");

  const [spaces, locations, matches] = await Promise.all([
    db.space.findMany({
      where: { studioId: studio.id, isActive: true },
      include: { hours: true, bands: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    }),
    db.location.findMany({
      where: { studioId: studio.id, isActive: true },
      select: { address: true },
      orderBy: { createdAt: "asc" },
    }),
    openMatches(studio.id),
  ]);
  // Where to go, when there is one place: players need it more than anyone.
  const address = locations.length === 1 ? locations[0].address : null;

  // Nothing is asked up front when there is no way to pay it.
  const methods = depositMethods(studio);
  const canPayDeposit = methods.mp || methods.transfer;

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
      depositHintCents: canPayDeposit ? depositFor(s.depositType, s.depositValue, priceRange(s).minCents) : 0,
      players: defaultPlayers(s.kind || s.name, s.capacity),
    }));

  const noun = nounFor(spaces.map((s) => s.kind || s.name));

  const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
  const matchWhen = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: studio.timezone,
  });
  const publicMatches: PublicMatch[] = matches.map((m) => ({
    id: m.id,
    when: matchWhen.format(m.startsAt),
    spaceName: m.space.kind && !m.spaceName.toLowerCase().includes(m.space.kind.toLowerCase())
      ? `${m.spaceName} · ${m.space.kind}`
      : m.spaceName,
    level: m.level ? t(`level_${m.level}`) : null,
    organizer: first(m.contactName),
    players: [first(m.contactName), ...m.players.map((p) => first(p.name))],
    spotsLeft: spotsLeft(m),
    playersTotal: m.playersTotal!,
    shareCents: shareCents(m.priceCents, m.playersTotal!),
  }));
  const matchCopy = {
    title: t("matchesTitle"),
    subtitle: t("matchesSubtitle"),
    oneLeft: t("matchOneLeft"),
    full: t("matchComplete"),
    manyLeft: t.raw("matchManyLeft"),
    organizedBy: t.raw("matchOrganizedBy"),
    share: t.raw("matchShare"),
    join: t("matchJoin"),
    confirmJoin: t("matchConfirmJoin"),
    joining: t("matchJoining"),
    cancel: t("matchCancel"),
    name: t("name"),
    phone: t("phone"),
    phoneShared: t("matchPhoneShared"),
    joinedTitle: t("matchJoinedTitle"),
    joinedLink: t("matchJoinedLink"),
    joinedSaved: t.raw("matchJoinedSaved"),
    saveLink: t("saveLink"),
    error_full: t("matchFull"),
    error_gone: t("matchGone"),
    error_already: t("matchAlready"),
    error_generic: t("generic"),
  };
  const ta = await getTranslations("matchAlerts");
  const club = shortClubName(studio.name);
  const weekdayName = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const alertCopy = {
    ...Object.fromEntries(
      ([
        "title", "body", "open", "name", "phone", "email", "level", "any", "days", "times", "morning", "afternoon",
        "evening", "optional", "activate", "byEmail", "byPush", "saveEmail", "saving", "close", "iosTitle", "iosStep1",
        "iosStep2", "inApp", "blocked", "savedTitle", "savedPush", "change", "stop", "error_email", "error_generic",
      ] as const).map((key) => [key, ta(key)]),
    ),
    privacy: ta("privacy", { club: studio.name }),
    iosBody: ta("iosBody", { club }),
    iosStep3: ta("iosStep3", { club }),
    install: ta("install", { club }),
    // Filled in the browser, where the address is typed.
    savedEmail: ta.raw("savedEmail") as string,
    level_beginner: t("level_beginner"),
    level_intermediate: t("level_intermediate"),
    level_advanced: t("level_advanced"),
  };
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
    pickCourt: t("pickCourt", { noun }),
    // The name is filled in the browser: the placeholder goes through as text.
    courtChosen: t("courtChosen", { noun, name: "{name}" }),
    anySpace: t("anySpace"),
    summaryWhen: t("summaryWhen"),
    summaryWhat: t("summaryWhat"),
    summaryTotal: t("summaryTotal"),
    depositWarning: t("depositWarning", { noun }),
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
    heldTitle: t("heldTitle", { noun }),
    /*
      Raw on purpose: the amount is only known once the booking comes back, so
      the flow fills {amount} in the browser. Asking t() for it here would be
      asking next-intl to format a placeholder nothing can supply yet.
    */
    payToHold: t.raw("payToHold"),
    payNow: t("payNow"),
    manageLink: t("manageLink"),
    email: t("email"),
    emailHint: t("emailHint"),
    saveLink: t("saveLink"),
    savedText: t("savedText", { studio: studio.name }),
    howPlay: t("howPlay"),
    playPrivate: t("playPrivate"),
    playPrivateHint: t("playPrivateHint"),
    playOpen: t("playOpen"),
    playOpenHint: t("playOpenHint"),
    weAre: t("weAre"),
    playersTotal: t("playersTotal"),
    level: t("level"),
    levelAny: t("levelAny"),
    level_beginner: t("level_beginner"),
    level_intermediate: t("level_intermediate"),
    level_advanced: t("level_advanced"),
    missing: t.raw("missing"),
    openListed: t("openListed"),
    openAfterDeposit: t("openAfterDeposit"),
    invite: t("invite"),
    inviteText: t("inviteText", { studio: studio.name }),
  };

  // One line per kind of space, from its cheapest hour.
  const kinds = [...new Set(bookable.map((s) => s.kind))].map((kind) => ({
    name: kind ?? bookable.find((s) => s.kind === kind)!.name,
    detail: null,
    price: t("from") + " " + formatMoney(Math.min(...bookable.filter((s) => s.kind === kind).map((s) => s.fromCents)), studio.currency, locale),
  }));

  return (
    <BusinessPage
      studio={studio}
      vertical="VENUES"
      locale={locale}
      contact={contact}
      address={address}
      offers={kinds}
      footer={<BrandFooter />}
      classicHeader={
      <header className="mb-6 text-center">
        {studio.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={studio.logoUrl} alt={studio.name} className="mx-auto mb-3 h-16 object-contain" />
        ) : null}
        <h1 className="text-[28px] leading-tight">{studio.name}</h1>
        <p className="mt-1 text-sm text-muted">{t("subtitle", { noun })}</p>
        {address && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-block text-sm text-ink-soft underline-offset-4 hover:underline"
          >
            📍 {address}
          </a>
        )}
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
      {bookable.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] bg-surface p-6 text-center text-sm text-muted shadow-[var(--shadow-soft)]">
          {t("notReady", { noun })}
        </p>
      ) : (
        <>
        {/* A notice or a shared link can outlive the place it was about. */}
        {partido && !matches.some((m) => m.id === partido) && (
          <p className="mb-4 rounded-[var(--radius-md)] bg-sunken px-4 py-3 text-sm text-ink-soft">{ta("matchTaken")}</p>
        )}
        <OpenMatches
          slug={studio.slug}
          matches={publicMatches}
          highlight={partido ?? null}
          currency={studio.currency}
          locale={locale}
          copy={matchCopy}
        />
        {noun === "court" && (
          <MatchAlerts
            slug={studio.slug}
            publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
            // Monday first; 4 January 1970 was a Sunday.
            weekdays={[1, 2, 3, 4, 5, 6, 0].map((day) => ({
              value: day,
              label: weekdayName.format(new Date(Date.UTC(1970, 0, 4 + day))).replace(".", ""),
            }))}
            copy={alertCopy}
          />
        )}
        <RentalFlow
          slug={studio.slug}
          spaces={bookable}
          currency={studio.currency}
          locale={locale}
          copy={copy}
        />
        </>
      )}
    </BusinessPage>
  );
}
