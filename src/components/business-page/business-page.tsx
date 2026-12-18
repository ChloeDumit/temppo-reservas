import type { CSSProperties, ReactNode } from "react";
import type { Studio, Vertical } from "@/generated/prisma/client";
import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { cn } from "@/lib/cn";
import { accentVars } from "@/lib/color";
import { mascotVars } from "@/components/brand";
import { initials } from "@/lib/initials";
import { isOn } from "@/lib/flags";
import { rewardLabel } from "@/lib/loyalty";
import { pageImageUrl } from "@/lib/logo/store";
import { asFont, asStyle, sectionsFor, type PageStyle, type SectionKey } from "@/lib/page-style";
import { hasSeo, seoProfile } from "@/lib/seo/business";
import { BusinessAbout } from "@/components/app/business-about";
import { Icon } from "@/components/app/icon";
import { elegant } from "./fonts";

export type PageOffer = { name: string; detail: string | null; price: string; /** Where tapping it leads: the flow, with it already chosen. */ href?: string };
export type PageStaff = { id: string; name: string; photoUrl: string | null };

/**
 * A business's public page around its booking flow: the header of the style
 * she chose, her notice, the flow itself, then her sections in her order.
 * CLASSIC (the default, and the only look with the flag off) is the page as
 * it always was: the page's own header and nothing added.
 */
export async function BusinessPage({
  studio,
  vertical,
  locale,
  classicHeader,
  contact,
  address,
  offers = [],
  staff = [],
  today = null,
  width = "lg",
  flowTitle,
  footer,
  bottom,
  children,
}: {
  studio: Studio;
  vertical: Vertical;
  locale: string;
  /** The page's own header, for the CLASSIC look. */
  classicHeader: ReactNode;
  contact: string | null;
  address: string | null;
  offers?: PageOffer[];
  staff?: PageStaff[];
  /** The next free times today, for one service. */
  today?: { service: string; times: { label: string; href: string }[] } | null;
  width?: "md" | "lg";
  /** A heading over the flow when the style's header replaces the page's own. */
  flowTitle?: { title: string; subtitle?: string };
  footer: ReactNode;
  /** Last on the page, after every section: courses, for one. Hidden while she books. */
  bottom?: ReactNode;
  children: ReactNode;
}) {
  const t = await getTranslations("publicPage");
  const on = await isOn(studio, "page_styles");
  const style: PageStyle = on ? asStyle(studio.pageStyle) : "CLASSIC";
  const font = on ? asFont(studio.pageFont) : "MODERN";
  const sections = style === "CLASSIC" ? [] : sectionsFor(vertical, style, studio.pageSections);
  const seo = await hasSeo(studio);

  const wantsImages = style === "COVER" || sections.includes("gallery");
  const [images, program, loyaltyOn] = await Promise.all([
    wantsImages
      ? db.studioImage.findMany({ where: { studioId: studio.id }, select: { id: true, kind: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] })
      : Promise.resolve([]),
    sections.includes("loyalty") ? db.loyaltyProgram.findUnique({ where: { studioId: studio.id } }) : Promise.resolve(null),
    sections.includes("loyalty") ? isOn(studio, "loyalty") : Promise.resolve(false),
  ]);
  const profile = seo || sections.includes("about") ? await seoProfile(studio) : null;
  const cover = images.find((i) => i.kind === "COVER");
  const gallery = images.filter((i) => i.kind === "GALLERY");
  const instagram = studio.instagram ? `https://www.instagram.com/${studio.instagram}` : null;
  const maps = address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : null;
  const chips = studio.pageChips.filter(Boolean);

  const fontStyle: CSSProperties =
    font === "ELEGANT"
      ? ({ "--page-heading": "var(--font-elegant), Georgia, serif" } as CSSProperties)
      : font === "SOFT"
        ? ({ "--page-heading": "var(--font-brand-face), ui-rounded, sans-serif" } as CSSProperties)
        : {};

  const logo = (size: string, rounded: string, extra?: string) =>
    studio.logoUrl ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={studio.logoUrl} alt={studio.name} className={cn(size, rounded, "bg-surface object-contain p-1.5", extra)} />
    ) : (
      <span className={cn(size, rounded, "flex items-center justify-center bg-accent font-display text-2xl font-extrabold text-white", extra)}>
        {initials(studio.name)}
      </span>
    );

  const chipRow = (tone: "plain" | "sticker") =>
    chips.length > 0 && (
      <ul className="flex flex-wrap gap-2">
        {chips.map((chip, i) => (
          <li
            key={chip}
            className={cn(
              "rounded-full px-3 py-1.5 text-[13px] font-medium",
              tone === "plain" && "border border-line bg-surface text-ink",
              tone === "sticker" && cn("rounded-xl font-semibold text-ink", i % 2 ? "rotate-[1.5deg] bg-[#cfe0a0]" : "-rotate-2 bg-white"),
            )}
          >
            {chip}
          </li>
        ))}
      </ul>
    );

  const quickLinks = (contact || instagram || maps) && (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(0,1fr))] gap-2">
      {contact && <QuickLink href={contact} icon="whatsapp" label={t("whatsapp")} />}
      {instagram && <QuickLink href={instagram} icon="instagram" label={t("instagram")} />}
      {maps && <QuickLink href={maps} icon="pin" label={t("directions")} />}
    </div>
  );

  const tagline = studio.pageTagline;
  const main = width === "md" ? "max-w-md" : "max-w-lg";

  let hero: ReactNode;
  if (style === "COVER") {
    hero = (
      <header>
        <div className={cn("relative bg-accent-soft", cover ? "h-56 sm:h-72" : "h-28 sm:h-36")}>
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pageImageUrl(cover.id)} alt="" className="absolute inset-0 size-full object-cover" />
          )}
          <div className={cn("absolute -bottom-9 left-1/2 w-full -translate-x-1/2 px-4 sm:px-5", main)}>
            {logo("size-20", "rounded-3xl", "border-4 border-paper shadow-[var(--shadow-soft)]")}
          </div>
        </div>
        <div className={cn("mx-auto w-full space-y-3 px-4 pt-12 sm:px-5", main)}>
          <h1 className="text-[36px] font-extrabold leading-none">{studio.name}</h1>
          {tagline && <p className="text-[15px] leading-relaxed text-ink-soft">{tagline}</p>}
          {chipRow("plain")}
          {quickLinks}
        </div>
      </header>
    );
  } else if (style === "BOLD") {
    hero = (
      <header className="rounded-b-[2.25rem] bg-accent text-white">
        <div className={cn("mx-auto w-full space-y-4 px-5 pb-8 pt-6", main)}>
          {logo("size-12", "rounded-2xl", studio.logoUrl ? "" : "!bg-white !text-accent text-lg")}
          <h1 className="text-[clamp(2.75rem,14vw,4rem)] font-extrabold leading-[0.95] tracking-tight [overflow-wrap:anywhere]">{studio.name}</h1>
          {tagline && <p className="text-base leading-snug text-white/90">{tagline}</p>}
          {chipRow("sticker")}
          {contact && (
            <a href={contact} className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-sm font-semibold hover:bg-white/25">
              <Icon name="whatsapp" className="size-4" /> {t("whatsapp")}
            </a>
          )}
        </div>
      </header>
    );
  } else if (style === "SHOWCASE") {
    hero = (
      <header className={cn("mx-auto w-full space-y-3 px-4 pt-8 text-center sm:px-5", main)}>
        <div className="flex justify-center">{logo("size-24", "rounded-full", "border-4 border-surface ring-2 ring-accent")}</div>
        <h1 className="text-[38px] font-bold leading-tight">{studio.name}</h1>
        {tagline && <p className="text-[15px] text-ink-soft">{tagline}</p>}
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <a href="#reservar" className="inline-flex h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-hover">
            {t("bookNow")}
          </a>
          {contact && (
            <a href={contact} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold">
              <Icon name="whatsapp" className="size-4 text-accent" /> {t("whatsapp")}
            </a>
          )}
        </div>
        {chips.length > 0 && <div className="flex justify-center">{chipRow("plain")}</div>}
      </header>
    );
  }

  const render = (key: SectionKey) => {
    switch (key) {
      case "highlights":
        return offers.length ? (
          <Section title={t(`highlights${vertical}`)}>
            <ul className="space-y-2">
              {offers.slice(0, 4).map((o) => (
                <li key={o.name}>
                  <a href={o.href ?? "#reservar"} className="flex items-center gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-3 hover:border-line-strong">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft font-display text-lg font-bold text-accent" aria-hidden>
                      {o.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{o.name}</span>
                      {o.detail && <span className="block text-[13px] text-muted">{o.detail}</span>}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block whitespace-nowrap font-bold tabular-nums text-ink">{o.price}</span>
                      <span className="block text-xs font-semibold text-accent">{t("book")}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        ) : null;
      case "today":
        return today && today.times.length ? (
          <Section title={t("today")}>
            <p className="-mt-1 mb-3 text-[13px] text-muted">{t("todayFor", { service: today.service })}</p>
            <ul className="grid grid-cols-3 gap-2">
              {today.times.map((time) => (
                <li key={time.href}>
                  <a href={time.href} className="flex h-12 items-center justify-center rounded-2xl border-2 border-ink bg-surface text-[17px] font-bold tabular-nums hover:bg-accent-soft">
                    {time.label}
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        ) : null;
      case "team":
        return staff.length ? (
          <Section title={t("team")}>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {staff.map((s) => (
                <li key={s.id} className="rounded-[var(--radius-lg)] border border-line bg-surface p-3 text-center">
                  {s.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.photoUrl} alt="" className="mx-auto size-16 rounded-full object-cover" />
                  ) : (
                    <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-accent-soft text-lg font-semibold text-accent-ink">
                      {initials(s.name)}
                    </span>
                  )}
                  <span className="mt-2 block truncate font-semibold">{s.name}</span>
                </li>
              ))}
            </ul>
          </Section>
        ) : null;
      case "gallery":
        return gallery.length ? (
          <Section
            title={t("gallery")}
            aside={
              instagram && (
                <a href={instagram} target="_blank" rel="noopener noreferrer" className="truncate text-sm font-semibold text-accent">
                  @{studio.instagram}
                </a>
              )
            }
          >
            <ul className="grid grid-cols-3 gap-1">
              {gallery.map((img) => (
                <li key={img.id} className="aspect-square overflow-hidden rounded-xl bg-sunken">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pageImageUrl(img.id)} alt="" loading="lazy" className="size-full object-cover" />
                </li>
              ))}
            </ul>
          </Section>
        ) : null;
      case "quote":
        return studio.pageQuote ? (
          <figure className="rounded-[var(--radius-lg)] border border-line bg-surface p-5">
            <blockquote className="font-[family-name:var(--page-heading,var(--font-display))] text-xl leading-snug text-ink">
              “{studio.pageQuote}”
            </blockquote>
            {studio.pageQuoteBy && <figcaption className="mt-2 text-sm text-muted">{studio.pageQuoteBy}</figcaption>}
          </figure>
        ) : null;
      case "loyalty":
        return program?.isActive && loyaltyOn ? (
          <div className="rounded-[var(--radius-lg)] bg-ink p-5 text-white">
            <p className="font-display text-xl font-extrabold leading-tight">
              {t("loyaltyTitle", { n: program.stampsNeeded, reward: rewardLabel(program, vertical, locale) })}
            </p>
            <p className="mt-1 text-sm text-white/75">{t("loyaltyHint")}</p>
            <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden>
              {Array.from({ length: Math.min(program.stampsNeeded, 12) }, (_, i) => (
                <span key={i} className={cn("size-7 rounded-full border-2 border-white/35", i < 2 && "bg-accent")} />
              ))}
            </div>
          </div>
        ) : null;
      case "about":
        return profile ? <BusinessAbout profile={profile} locale={locale} jsonLd={seo} className="" /> : null;
    }
  };

  const before = sections.filter((k) => k === "today");
  const after = sections.filter((k) => k !== "today");

  return (
    <div className={cn("accent-scope page-font flex min-h-dvh flex-col", elegant.variable)} style={{ ...accentVars(studio.accentColor), ...mascotVars(vertical), ...fontStyle }}>
      {hero && (
        <>
          <div data-page-extra>{hero}</div>
          {/* While she books: just who she is booking with. */}
          <header data-page-booking className={cn("mx-auto w-full items-center gap-3 px-4 pt-6 sm:px-5", main)}>
            {logo("size-10", "rounded-xl", "shrink-0 !text-sm")}
            <span className="min-w-0 truncate text-lg font-bold">{studio.name}</span>
          </header>
        </>
      )}
      <main className={cn("mx-auto w-full flex-1 px-4 pb-16 sm:px-5", main, style === "CLASSIC" ? "pt-8" : "pt-6")}>
        {style === "CLASSIC" && classicHeader}
        {style !== "CLASSIC" && studio.pageNotice && (
          <p data-page-extra className="mb-5 flex items-center gap-3 rounded-[var(--radius-lg)] bg-accent-soft p-4 text-[15px] font-semibold text-accent-ink">
            <Icon name="spark" className="size-5 shrink-0 text-accent" />
            <span className="min-w-0">{studio.pageNotice}</span>
          </p>
        )}
        {before.length > 0 && <div data-page-extra className="mb-6 space-y-6">{before.map((k) => <div key={k}>{render(k)}</div>)}</div>}
        <div id="reservar" className="scroll-mt-4">
          {style !== "CLASSIC" && flowTitle && (
            <div data-page-extra className="mb-4">
              <h2 className="text-2xl font-bold leading-tight">{flowTitle.title}</h2>
              {flowTitle.subtitle && <p className="mt-1 text-sm text-muted">{flowTitle.subtitle}</p>}
            </div>
          )}
          {children}
        </div>
        {after.length > 0 && (
          <div data-page-extra className="mt-10 space-y-8">
            {after.map((k) => (
              <div key={k}>{render(k)}</div>
            ))}
          </div>
        )}
        {bottom && (
          <div data-page-extra className="mt-10">
            {bottom}
          </div>
        )}
      </main>
      {/* With the Google extra and no "about" section of her own: as before. */}
      {seo && profile && !sections.includes("about") && (
        <div data-page-extra>
          <BusinessAbout profile={profile} locale={locale} />
        </div>
      )}
      {footer}
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-[22px] font-bold leading-tight">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function QuickLink({ href, icon, label }: { href: string; icon: "whatsapp" | "instagram" | "pin"; label: string }) {
  return (
    <a
      href={href}
      target={icon === "whatsapp" ? undefined : "_blank"}
      rel="noopener noreferrer"
      className="flex h-12 min-w-0 items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface px-2 text-[13px] font-semibold text-ink hover:border-line-strong"
    >
      <Icon name={icon} className="size-4 shrink-0 text-accent" />
      <span className="truncate">{label}</span>
    </a>
  );
}
