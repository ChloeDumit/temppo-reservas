import { getTranslations } from "next-intl/server";
import { hoursLines, seoJsonLd, type SeoProfile } from "@/lib/seo/business";
import { Icon } from "./icon";

/**
 * The bottom of a business's public page with the "seo" extra: who they are,
 * where, when, and their Instagram, in plain sight, plus the same facts as
 * schema.org data for search engines.
 */
export async function BusinessAbout({
  profile,
  locale,
  jsonLd = true,
  className,
}: {
  profile: SeoProfile;
  locale: string;
  /** The schema.org data goes only with the Google extra. */
  jsonLd?: boolean;
  className?: string;
}) {
  const t = await getTranslations("seoPage");
  const { studio } = profile;
  const hours = hoursLines(profile, locale);
  const json = JSON.stringify(seoJsonLd(profile)).replace(/</g, "\\u003c");
  const maps = profile.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${profile.address}${studio.seoArea ? `, ${studio.seoArea}` : ""}`)}`
    : null;

  return (
    <section className={className ?? "mx-auto w-full max-w-xl px-4 pb-10"}>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />}
      <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-[var(--shadow-soft)]">
        <h2 className="font-display text-xl font-extrabold tracking-tight text-ink">{t("about", { name: studio.name })}</h2>
        {studio.about && <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink-soft">{studio.about}</p>}

        <dl className="mt-4 space-y-3 text-sm">
          {(profile.address || studio.seoArea) && (
            <div className="flex gap-3">
              <dt className="sr-only">{t("where")}</dt>
              <Icon name="pin" className="mt-0.5 size-4 shrink-0 text-accent" />
              <dd className="min-w-0 text-ink">
                {maps ? (
                  <a href={maps} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                    {[profile.address, studio.seoArea].filter(Boolean).join(", ")}
                  </a>
                ) : (
                  studio.seoArea
                )}
              </dd>
            </div>
          )}
          {hours.length > 0 && (
            <div className="flex gap-3">
              <dt className="sr-only">{t("hours")}</dt>
              <Icon name="clock" className="mt-0.5 size-4 shrink-0 text-accent" />
              <dd className="min-w-0 flex-1">
                <ul className="space-y-0.5">
                  {hours.map((h) => (
                    <li key={h.day} className="flex justify-between gap-3 tabular-nums">
                      <span className="text-ink-soft">{h.day}</span>
                      <span className="text-ink">{h.time}</span>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
          {profile.instagramUrl && (
            <div className="flex gap-3">
              <dt className="sr-only">Instagram</dt>
              <Icon name="instagram" className="mt-0.5 size-4 shrink-0 text-accent" />
              <dd>
                <a href={profile.instagramUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline-offset-4 hover:underline">
                  @{profile.instagramUrl.split("/").pop()}
                </a>
              </dd>
            </div>
          )}
        </dl>
      </div>
    </section>
  );
}
