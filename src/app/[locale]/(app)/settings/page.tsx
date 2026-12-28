import { getTranslations, setRequestLocale } from "next-intl/server";
import { inSupportVisit, requireAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatStartTimes } from "@/lib/appointments/fixed-times";
import { formatMoney } from "@/lib/money";
import { CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import {
  LocationRow,
  InviteForm,
  LocationForm,
  RemoveMemberButton,
  RulesForm,
  StudioForm,
} from "./settings-forms";
import { PushToggle } from "@/components/app/push-toggle";
import { MercadoPagoCard } from "./mercadopago-card";
import { WhatsAppCard } from "./whatsapp-card";
import { TransferForm } from "./transfer-form";
import { LoyaltyForm } from "./loyalty-form";
import { SeoCard } from "./seo-card";
import { CoursesCard } from "./courses-card";
import { SettingsPanel } from "@/components/app/settings-panel";
import { SectionLabel } from "@/components/ui/page-header";
import { coursesIncluded, PAID_EXTRAS } from "@/lib/brand/pricing";
import { PageCard } from "./page-card";
import { elegant } from "@/components/business-page/fonts";
import { pageImageUrl } from "@/lib/logo/store";
import {
  asFont,
  asStyle,
  sectionsAvailable,
  sectionsFor,
} from "@/lib/page-style";
import { hasSeo, publicUrl } from "@/lib/seo/business";
import { flagModes, isOn } from "@/lib/flags";
import { StampCard } from "@/components/app/stamp-card";
import { rewardLabel } from "@/lib/loyalty";
import { RUBRO_ACCENT } from "@/lib/brand/registry";
import { isMercadoPagoOAuthConfigured } from "@/lib/payments/mercadopago-oauth";

export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mp?: string }>;
}) {
  const { locale } = await params;
  const { mp: mpOutcome } = await searchParams;
  setRequestLocale(locale);

  const user = await requireAdmin();
  const studio = user.studio;
  // An appointment business has no classes, fixed spots or teachers on pay.
  const beauty = studio.vertical === "APPOINTMENTS";
  const venues = studio.vertical === "VENUES";
  const t = await getTranslations("settings");
  const tc = await getTranslations("common");
  const tpush = await getTranslations("push");

  const tl = await getTranslations("loyalty");
  const loyaltyKinds = (
    {
      CLASSES: ["CREDIT", "DISCOUNT", "GIFT"],
      APPOINTMENTS: ["DISCOUNT", "GIFT"],
      VENUES: ["GIFT"],
    } as const
  )[studio.vertical];
  const loyaltyOn = await isOn(studio, "loyalty");
  const pageOn = await isOn(studio, "page_styles");
  const pageImages = pageOn
    ? await db.studioImage.findMany({
        where: { studioId: studio.id },
        select: { id: true, kind: true },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      })
    : [];
  // Hers in her order, then the rest switched off; before any choice, the style's own.
  const shown = sectionsFor(
    studio.vertical,
    asStyle(studio.pageStyle),
    studio.pageSections,
  );
  const pageSections = [
    ...shown.map((key) => ({ key, on: true })),
    ...sectionsAvailable(studio.vertical)
      .filter((key) => !shown.includes(key))
      .map((key) => ({ key, on: false })),
  ];
  const program = await db.loyaltyProgram.findUnique({
    where: { studioId: studio.id },
  });
  // Before the first save: a sensible rule for the rubro, switched off.
  const loyaltyValues = program ?? {
    isActive: false,
    stampsNeeded: studio.vertical === "APPOINTMENTS" ? 6 : 10,
    rewardKind: loyaltyKinds[0],
    percentOff: studio.vertical === "APPOINTMENTS" ? 20 : null,
    giftText: null,
  };

  const modes = await flagModes();
  const seoOn = await hasSeo(studio);
  const coursesOn = await isOn(studio, "courses");

  const [locations, team] = await Promise.all([
    // Archived ones are gone from use, and from here.
    db.location.findMany({
      where: { studioId: studio.id, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    db.user.findMany({
      // Whoever was taken off the team is gone from here; re-inviting brings her back.
      where: {
        studioId: studio.id,
        isActive: true,
        role: { in: ["OWNER", "ADMIN", "INSTRUCTOR"] },
      },
      include: { instructorProfile: true },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    }),
  ]);

  return (
    <>
      <PageHeader title={t("title")} />

      <div className="space-y-8">
        {/* Tu negocio: who it is, where, and who works there. */}
        <section className="space-y-3">
          <SectionLabel>{t("groupBusiness")}</SectionLabel>
          <SettingsPanel
            id="studio"
            title={t(beauty || venues ? "studioBeauty" : "studio")}
            hint={t("studioHint")}
          >
            <CardBody>
              <StudioForm
                beauty={beauty || venues}
                rubroAccent={venues ? { color: RUBRO_ACCENT.VENUES, label: t("useVenueColor") } : undefined}
                values={{
                  name: studio.name,
                  timezone: studio.timezone,
                  currency: studio.currency,
                  locale: studio.locale,
                  accentColor: studio.accentColor,
                  logoUrl: studio.logoUrl ?? "",
                  whatsappNumber: studio.whatsappNumber ?? "",
                }}
              />
            </CardBody>
          </SettingsPanel>
          <SettingsPanel
            id="locations"
            title={t("locations")}
            hint={t("locationsHint", { count: locations.length })}
          >
            <CardBody className="space-y-4">
              <ul className="divide-y divide-line">
                {locations.map((location) => (
                  <li key={location.id}>
                    <LocationRow
                      id={location.id}
                      name={location.name}
                      address={location.address}
                    />
                  </li>
                ))}
              </ul>
              <div className="border-t border-line pt-4">
                <LocationForm />
              </div>
            </CardBody>
          </SettingsPanel>
          <SettingsPanel
            id="team"
            title={t("team")}
            hint={t("teamHint", { count: team.length })}
          >
            <CardBody className="space-y-4">
              <ul className="divide-y divide-line">
                {team.map((member) => (
                  <li
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {member.name}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {member.email}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {!beauty && member.instructorProfile?.payPerClassCents ? (
                        <span className="text-xs tabular-nums text-muted">
                          {formatMoney(
                            member.instructorProfile.payPerClassCents,
                            studio.currency,
                            locale,
                          )}
                        </span>
                      ) : null}
                      <Badge
                        tone={member.role === "OWNER" ? "accent" : "neutral"}
                      >
                        {beauty && member.role === "INSTRUCTOR"
                          ? t("roleProfessional")
                          : t(`role${member.role}`)}
                      </Badge>
                      {member.role !== "OWNER" && member.id !== user.id && (
                        <RemoveMemberButton id={member.id} name={member.name} />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="border-t border-line pt-4">
                <InviteForm currency={studio.currency} beauty={beauty} />
              </div>
            </CardBody>
          </SettingsPanel>
          {!beauty && (
            <SettingsPanel id="rules" title={t("rules")} hint={t(venues ? "rulesHintVenues" : "rulesHint")}>
              <CardBody>
                <RulesForm
                  venues={venues}
                  values={{
                    cancellationCutoffHours: studio.cancellationCutoffHours,
                    reminderHoursBefore: studio.reminderHoursBefore,
                    waitlistClaimWindowMins: studio.waitlistClaimWindowMins,
                    noShowLimit: studio.noShowLimit,
                    monthlyChangesAllowed: studio.monthlyChangesAllowed,
                    bookingOpensDaysAhead: studio.bookingOpensDaysAhead,
                    slotStepMinutes: studio.slotStepMinutes,
                    fixedStartTimes: formatStartTimes(studio.fixedStartTimes),
                  }}
                />
              </CardBody>
            </SettingsPanel>
          )}
        </section>

        {/* Cobros y avisos: how money comes in and how people hear from her. */}
        <section className="space-y-3">
          <SectionLabel>{t("groupMoney")}</SectionLabel>
          {(studio.vertical === "APPOINTMENTS" || studio.vertical === "VENUES") &&
            isMercadoPagoOAuthConfigured() && (
              <MercadoPagoCard
                studioId={studio.id}
                outcome={mpOutcome}
                support={await inSupportVisit()}
              />
            )}
          {venues && (
            <SettingsPanel
              id="transfer"
              title={t("transferPanel")}
              hint={t("transferPanelHint")}
              status={
                studio.acceptTransfer && !studio.transferInstructions ? (
                  <Badge tone="caution">{t("transferMissing")}</Badge>
                ) : undefined
              }
            >
              <CardBody>
                <TransferForm
                  accept={studio.acceptTransfer}
                  details={studio.transferInstructions ?? ""}
                  hasWhatsapp={Boolean(studio.whatsappNumber)}
                />
              </CardBody>
            </SettingsPanel>
          )}
          {beauty && <WhatsAppCard studio={studio} />}
          <SettingsPanel id="push" title={tpush("title")} hint={t("pushHint")}>
            <CardBody className="space-y-2">
              <p className="text-xs text-muted">
                {tpush(beauty ? "hintBeauty" : venues ? "hintVenues" : "hint")}
              </p>
              <PushToggle
                publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
              />
            </CardBody>
          </SettingsPanel>
        </section>

        {/* Tu página y clientes: what people see, and what brings them back. */}
        {(pageOn || loyaltyOn) && (
          <section className="space-y-3">
            <SectionLabel>{t("groupPage")}</SectionLabel>
            {pageOn && (
              <SettingsPanel
                id="page"
                title={(await getTranslations("pageSettings"))("title")}
                hint={t("pageHint")}
              >
                <CardBody className={elegant.variable}>
                  <PageCard
                    url={publicUrl(studio)}
                    cover={
                      pageImages.find((i) => i.kind === "COVER")
                        ? pageImageUrl(
                            pageImages.find((i) => i.kind === "COVER")!.id,
                          )
                        : null
                    }
                    defaults={{
                      CLASSIC: sectionsFor(studio.vertical, "CLASSIC", []),
                      COVER: sectionsFor(studio.vertical, "COVER", []),
                      BOLD: sectionsFor(studio.vertical, "BOLD", []),
                      SHOWCASE: sectionsFor(studio.vertical, "SHOWCASE", []),
                    }}
                    gallery={pageImages
                      .filter((i) => i.kind === "GALLERY")
                      .map((i) => pageImageUrl(i.id))}
                    values={{
                      pageStyle: asStyle(studio.pageStyle),
                      pageFont: asFont(studio.pageFont),
                      pageTagline: studio.pageTagline ?? "",
                      pageNotice: studio.pageNotice ?? "",
                      pageChips: studio.pageChips,
                      pageQuote: studio.pageQuote ?? "",
                      pageQuoteBy: studio.pageQuoteBy ?? "",
                      instagram: studio.instagram ? `@${studio.instagram}` : "",
                      sections: pageSections,
                    }}
                  />
                </CardBody>
              </SettingsPanel>
            )}
            {loyaltyOn && (
              <SettingsPanel
                id="loyalty"
                title={tl("title")}
                hint={t("loyaltyHint")}
              >
                <CardBody className="space-y-4">
                  <p className="text-sm text-ink-soft">
                    {tl(`intro${studio.vertical}`)}
                  </p>
                  <StampCard
                    stamps={Math.min(3, loyaltyValues.stampsNeeded - 1)}
                    needed={loyaltyValues.stampsNeeded}
                    reward={rewardLabel(
                      loyaltyValues,
                      studio.vertical,
                      studio.locale,
                    )}
                    title={tl("previewTitle")}
                    caption={tl("previewCaption")}
                  />
                  <LoyaltyForm
                    kinds={[...loyaltyKinds]}
                    values={loyaltyValues}
                  />
                </CardBody>
              </SettingsPanel>
            )}
          </section>
        )}

        {/* Extras: paid apart from the plan. Each hides while off for everyone. */}
        {(modes.seo !== "OFF" || (beauty && modes.courses !== "OFF")) && (
          <section className="space-y-3">
            <SectionLabel>{t("groupExtras")}</SectionLabel>
            {modes.seo !== "OFF" && (
              <SettingsPanel
                id="google"
                title={(await getTranslations("seoPage"))("title")}
                hint={t("googleHint")}
                status={
                  seoOn ? (
                    <Badge tone="positive">{t("statusOn")}</Badge>
                  ) : (
                    <Badge tone="accent">{t("statusExtra")}</Badge>
                  )
                }
              >
                <CardBody>
                  <SeoCard
                    on={seoOn}
                    url={publicUrl(studio)}
                    values={{
                      about: studio.about ?? "",
                      seoArea: studio.seoArea ?? "",
                      instagram: studio.instagram ? `@${studio.instagram}` : "",
                    }}
                  />
                </CardBody>
              </SettingsPanel>
            )}
            {beauty && modes.courses !== "OFF" && (
              <SettingsPanel
                id="cursos"
                title={(await getTranslations("coursesExtra"))("title")}
                hint={t("coursesHint")}
                status={
                  coursesOn ? (
                    <Badge tone="positive">{t("statusOn")}</Badge>
                  ) : (
                    <Badge tone="accent">{t("statusExtra")}</Badge>
                  )
                }
              >
                <CardBody>
                  <CoursesCard
                    on={coursesOn}
                    price={formatMoney(
                      PAID_EXTRAS.courses.priceUyu * 100,
                      "UYU",
                      locale,
                    )}
                    canBuy={
                      studio.brand === "beauty" && modes.courses === "SOME" && coursesIncluded(studio.plan) === 0
                    }
                    included={studio.brand === "beauty" ? coursesIncluded(studio.plan) : 0}
                  />
                </CardBody>
              </SettingsPanel>
            )}
          </section>
        )}
      </div>
    </>
  );
}
