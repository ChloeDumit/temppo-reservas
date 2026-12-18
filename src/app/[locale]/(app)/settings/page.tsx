import { getTranslations, setRequestLocale } from "next-intl/server";
import { inSupportVisit, requireAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { LocationRow, InviteForm, LocationForm, RemoveMemberButton, RulesForm, StudioForm } from "./settings-forms";
import { PushToggle } from "@/components/app/push-toggle";
import { MercadoPagoCard } from "./mercadopago-card";
import { WhatsAppCard } from "./whatsapp-card";
import { LoyaltyForm } from "./loyalty-form";
import { SeoCard } from "./seo-card";
import { VerticalsForm } from "./verticals-card";
import { offersNow, isMixedNow } from "@/lib/verticals-server";
import { studioVerticals } from "@/lib/verticals";
import { PageCard } from "./page-card";
import { elegant } from "@/components/business-page/fonts";
import { pageImageUrl } from "@/lib/logo/store";
import { asFont, asStyle, sectionsAvailable, sectionsFor } from "@/lib/page-style";
import { hasSeo, publicUrl } from "@/lib/seo/business";
import { flagModes, isOn } from "@/lib/flags";
import { StampCard } from "@/components/app/stamp-card";
import { rewardLabel } from "@/lib/loyalty";
import { isMercadoPagoOAuthConfigured } from "@/lib/payments/mercadopago-oauth";
import { planPrices } from "@/lib/billing";
import { BEAUTY_PLANS } from "@/lib/brand/pricing";

/*
  What each product costs from, for «Qué ofrecés». Prices stay separate: a
  business pays each product's own plan. Turnos at its launch price, as the
  landing shows it; clases and canchas from the console's price list.
*/
async function fromPrices(locale: string) {
  const classes = (await planPrices()).ESSENTIAL;
  const money = (cents: number) => formatMoney(cents, "UYU", locale);
  return {
    APPOINTMENTS: money(BEAUTY_PLANS[0].launchPriceUyu * 100),
    CLASSES: money(classes),
    VENUES: money(classes),
  };
}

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
  // A business with turnos and clases sets up both.
  const hasAppointments = await offersNow(studio, "APPOINTMENTS");
  const hasClasses = await offersNow(studio, "CLASSES");
  const mixed = await isMixedNow(studio);
  // Turnos and clases combine; a canchas business stays a product of its own.
  const canCombine = user.role === "OWNER" && studio.vertical !== "VENUES" && (await isOn(studio, "mixed"));
  const tv = await getTranslations("verticals");
  const t = await getTranslations("settings");
  const tc = await getTranslations("common");
  const tpush = await getTranslations("push");

  const tl = await getTranslations("loyalty");
  const loyaltyKinds = (["CREDIT", "DISCOUNT", "GIFT"] as const).filter((k) =>
    (mixed ? studioVerticals(studio) : [studio.vertical]).some((v) =>
      ({ CLASSES: ["CREDIT", "DISCOUNT", "GIFT"], APPOINTMENTS: ["DISCOUNT", "GIFT"], VENUES: ["GIFT"] })[v].includes(k),
    ),
  );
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
  const shown = sectionsFor(studio.vertical, asStyle(studio.pageStyle), studio.pageSections);
  const pageSections = [
    ...shown.map((key) => ({ key, on: true })),
    ...sectionsAvailable(studio.vertical)
      .filter((key) => !shown.includes(key))
      .map((key) => ({ key, on: false })),
  ];
  const program = await db.loyaltyProgram.findUnique({ where: { studioId: studio.id } });
  // Before the first save: a sensible rule for the rubro, switched off.
  const loyaltyValues = program ?? {
    isActive: false,
    stampsNeeded: studio.vertical === "APPOINTMENTS" ? 6 : 10,
    rewardKind: loyaltyKinds[0],
    percentOff: studio.vertical === "APPOINTMENTS" ? 20 : null,
    giftText: null,
  };

  const [locations, team] = await Promise.all([
    // Archived ones are gone from use, and from here.
    db.location.findMany({ where: { studioId: studio.id, isActive: true }, orderBy: { createdAt: "asc" } }),
    db.user.findMany({
      // Whoever was taken off the team is gone from here; re-inviting brings her back.
      where: { studioId: studio.id, isActive: true, role: { in: ["OWNER", "ADMIN", "INSTRUCTOR"] } },
      include: { instructorProfile: true },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    }),
  ]);

  return (
    <>
      <PageHeader title={t("title")} />

      <div className="space-y-4">
        <Card id="studio">
          <CardHeader title={t(beauty ? "studioBeauty" : "studio")} />
          <CardBody>
            <StudioForm
              beauty={beauty}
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
        </Card>

        {canCombine && (
          <Card id="offer">
            <CardHeader title={tv("title")} />
            <CardBody className="space-y-4">
              <p className="text-sm text-ink-soft">{tv("intro")}</p>
              <VerticalsForm main={studio.vertical} offered={studioVerticals(studio)} prices={await fromPrices(locale)} />
            </CardBody>
          </Card>
        )}

        {hasAppointments && isMercadoPagoOAuthConfigured() && (
          <MercadoPagoCard studioId={studio.id} outcome={mpOutcome} support={await inSupportVisit()} />
        )}

        {hasAppointments && <WhatsAppCard studio={studio} />}

        <Card>
          <CardHeader title={tpush("title")} />
          <CardBody className="space-y-2">
            <p className="text-xs text-muted">{tpush(beauty ? "hintBeauty" : "hint")}</p>
            <PushToggle publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
          </CardBody>
        </Card>

        {loyaltyOn && (
          <Card id="loyalty">
            <CardHeader title={tl("title")} />
            <CardBody className="space-y-4">
              <p className="text-sm text-ink-soft">{tl(`intro${studio.vertical}`)}</p>
              <StampCard
                stamps={Math.min(3, loyaltyValues.stampsNeeded - 1)}
                needed={loyaltyValues.stampsNeeded}
                reward={rewardLabel(loyaltyValues, studio.vertical, studio.locale)}
                title={tl("previewTitle")}
                caption={tl("previewCaption")}
              />
              <LoyaltyForm kinds={[...loyaltyKinds]} values={loyaltyValues} />
            </CardBody>
          </Card>
        )}

        {pageOn && (
          <Card id="page">
            <CardHeader title={(await getTranslations("pageSettings"))("title")} />
            <CardBody className={elegant.variable}>
              <PageCard
                url={publicUrl(studio)}
                cover={pageImages.find((i) => i.kind === "COVER") ? pageImageUrl(pageImages.find((i) => i.kind === "COVER")!.id) : null}
                defaults={{
                  CLASSIC: sectionsFor(studio.vertical, "CLASSIC", []),
                  COVER: sectionsFor(studio.vertical, "COVER", []),
                  BOLD: sectionsFor(studio.vertical, "BOLD", []),
                  SHOWCASE: sectionsFor(studio.vertical, "SHOWCASE", []),
                }}
                gallery={pageImages.filter((i) => i.kind === "GALLERY").map((i) => pageImageUrl(i.id))}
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
          </Card>
        )}

        {/* With the flag off for everyone, not even the offer shows. */}
        {(await flagModes()).seo !== "OFF" && (
          <Card id="google">
            <CardHeader title={(await getTranslations("seoPage"))("title")} />
            <CardBody>
              <SeoCard
                on={await hasSeo(studio)}
                url={publicUrl(studio)}
                values={{ about: studio.about ?? "", seoArea: studio.seoArea ?? "", instagram: studio.instagram ? `@${studio.instagram}` : "" }}
              />
            </CardBody>
          </Card>
        )}

        {/* Class rules — waitlist, fixed-spot changes, no-show limits. An
            appointment business sets its booking rules in Horarios instead. */}
        {hasClasses && (
          <Card id="rules">
            <CardHeader title={t("rules")} />
            <CardBody>
              <RulesForm
                values={{
                  cancellationCutoffHours: studio.cancellationCutoffHours,
                  reminderHoursBefore: studio.reminderHoursBefore,
                  waitlistClaimWindowMins: studio.waitlistClaimWindowMins,
                  noShowLimit: studio.noShowLimit,
                  monthlyChangesAllowed: studio.monthlyChangesAllowed,
                  bookingOpensDaysAhead: studio.bookingOpensDaysAhead,
                }}
              />
            </CardBody>
          </Card>
        )}

        <Card id="locations">
          <CardHeader title={t("locations")} />
          <CardBody className="space-y-4">
            <ul className="divide-y divide-line">
              {locations.map((location) => (
                <li key={location.id}>
                  <LocationRow id={location.id} name={location.name} address={location.address} />
                </li>
              ))}
            </ul>
            <div className="border-t border-line pt-4">
              <LocationForm />
            </div>
          </CardBody>
        </Card>

        <Card id="team">
          <CardHeader title={t("team")} />
          <CardBody className="space-y-4">
            <ul className="divide-y divide-line">
              {team.map((member) => (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{member.name}</p>
                    <p className="truncate text-xs text-muted">{member.email}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {hasClasses && member.instructorProfile?.payPerClassCents ? (
                      <span className="text-xs tabular-nums text-muted">
                        {formatMoney(
                          member.instructorProfile.payPerClassCents,
                          studio.currency,
                          locale,
                        )}
                      </span>
                    ) : null}
                    <Badge tone={member.role === "OWNER" ? "accent" : "neutral"}>
                      {beauty && member.role === "INSTRUCTOR" ? t("roleProfessional") : t(`role${member.role}`)}
                    </Badge>
                    {member.role !== "OWNER" && member.id !== user.id && <RemoveMemberButton id={member.id} name={member.name} />}
                  </div>
                </li>
              ))}
            </ul>
            <div className="border-t border-line pt-4">
              <InviteForm currency={studio.currency} beauty={beauty} mixed={mixed && hasAppointments && hasClasses} />
            </div>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
