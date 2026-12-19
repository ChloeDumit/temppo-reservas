import { getTranslations } from "next-intl/server";
import { accentVars } from "@/lib/color";
import { mascotVars } from "@/components/brand";
import { formatMoney } from "@/lib/money";
import { waLink } from "@/lib/appointments/whatsapp-text";
import { Badge } from "@/components/ui/badge";
import { BrandFooter } from "@/components/brand-footer";
import { localePath } from "@/i18n/routing";
import { shareCents, type findPlayerByToken } from "@/lib/venues/matches";
import { LeaveMatchForm } from "./rental-forms";

type Player = NonNullable<Awaited<ReturnType<typeof findPlayerByToken>>>;

/**
 * What someone who joined an open match sees behind their link: when and
 * where, who else is in, what their share is, and the way out.
 */
export async function MatchManage({ player, token, locale }: { player: Player; token: string; locale: string }) {
  const { rental } = player;
  const { studio } = rental;
  const t = await getTranslations("manageMatch");
  const now = new Date();

  const status = player.leftAt
    ? "LEFT"
    : rental.status === "CANCELLED"
      ? "CANCELLED"
      : rental.startsAt <= now
        ? "PAST"
        : "IN";

  const when = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: studio.timezone,
  }).format(rental.startsAt);

  const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
  const total = rental.playersTotal ?? 0;
  const contact = waLink(studio.whatsappNumber, t("hello", { studio: studio.name, when }));
  const page = localePath(studio.locale, `/r/${studio.slug}`);

  return (
    <div className="accent-scope flex min-h-dvh flex-col" style={{ ...accentVars(studio.accentColor), ...mascotVars("VENUES") }}>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-16 pt-8 sm:px-5">
        <header className="mb-6 text-center">
          <h1 className="text-[28px] leading-tight">{studio.name}</h1>
          <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
        </header>

        <section className="rounded-[var(--radius-lg)] bg-surface p-5 shadow-[var(--shadow-soft)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-xl text-ink first-letter:uppercase">{when}</p>
              <p className="mt-1 text-sm text-ink-soft">
                {rental.spaceName}
                {rental.space.kind ? ` · ${rental.space.kind}` : ""}
              </p>
            </div>
            <Badge tone={status === "IN" ? "positive" : undefined}>{t(`status.${status}`)}</Badge>
          </div>

          <div className="mt-4 border-t border-line pt-4">
            <p className="text-xs uppercase tracking-widest text-muted">
              {t("players", { count: rental.playersBooked + rental.players.length, total })}
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              <li className="rounded-[var(--radius-pill)] bg-sunken px-2.5 py-1 text-sm text-ink">
                {first(rental.contactName)}
                {rental.playersBooked > 1 ? ` +${rental.playersBooked - 1}` : ""} · {t("organizer")}
              </li>
              {rental.players.map((p) => (
                <li
                  key={p.id}
                  className="rounded-[var(--radius-pill)] bg-sunken px-2.5 py-1 text-sm text-ink"
                >
                  {first(p.name)}
                  {p.id === player.id ? ` · ${t("you")}` : ""}
                </li>
              ))}
            </ul>
          </div>

          {total > 0 && (
            <p className="mt-4 text-sm text-ink-soft">
              {t("share", { amount: formatMoney(shareCents(rental.priceCents, total), studio.currency, locale) })}
            </p>
          )}
        </section>

        {status === "CANCELLED" && (
          <p className="mt-4 rounded-[var(--radius-md)] bg-caution-soft px-4 py-3 text-sm text-caution">
            {t("cancelled")}{" "}
            <a href={page} className="font-medium underline underline-offset-4">
              {t("findAnother")}
            </a>
          </p>
        )}

        {status === "IN" && (
          <section className="mt-4">
            <LeaveMatchForm
              token={token}
              copy={{ leave: t("leave"), confirmLeave: t("confirmLeave"), back: t("back"), generic: t("generic") }}
            />
          </section>
        )}

        {contact && (
          <p className="mt-6 text-center">
            <a href={contact} className="text-sm font-medium text-accent underline-offset-4 hover:underline">
              {t("askOnWhatsapp")}
            </a>
          </p>
        )}
      </main>
      <BrandFooter />
    </div>
  );
}
