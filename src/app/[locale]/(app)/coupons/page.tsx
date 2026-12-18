import { setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { dateKeyInZone, formatDate } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { toggleCouponAction } from "./actions";
import { CouponForm } from "./coupon-form";
import { ConfirmDelete } from "./confirm-delete";
import { offersNow } from "@/lib/verticals-server";
import { NO_TARGET } from "@/lib/coupons";

/**
 * Discount codes the business hands its clients: typed when booking a
 * service (Temppo Beauty) or buying a pack (TEMPPO Reservas).
 */
export default async function CouponsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ m?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireAdmin();
  const { m } = await searchParams;
  const studio = user.studio;
  const beauty = studio.vertical === "APPOINTMENTS";
  // A business with turnos and clases: one coupon can be for services, packs or both.
  const both = (await offersNow(studio, "APPOINTMENTS")) && (await offersNow(studio, "CLASSES"));
  const what = both ? "servicios y packs" : beauty ? "servicios" : "packs";

  const [coupons, services, packs] = await Promise.all([
    db.coupon.findMany({ where: { studioId: studio.id, singleUse: false }, orderBy: { createdAt: "desc" } }),
    beauty || both
      ? db.service.findMany({ where: { studioId: studio.id, isActive: true }, select: { id: true, name: true }, orderBy: { position: "asc" } })
      : [],
    !beauty || both
      ? db.classPack.findMany({ where: { studioId: studio.id, isActive: true }, select: { id: true, name: true }, orderBy: { priceCents: "asc" } })
      : [],
  ]);
  const targets = [...services, ...packs];
  const codes = coupons.map((c) => c.code);
  const [apptUses, payUses] = await Promise.all([
    db.appointment.groupBy({ by: ["couponCode"], where: { studioId: studio.id, couponCode: { in: codes } }, _count: true }),
    db.payment.groupBy({ by: ["couponCode"], where: { studioId: studio.id, couponCode: { in: codes }, status: { not: "REJECTED" } }, _count: true }),
  ]);
  const uses = (code: string) =>
    (apptUses.find((u) => u.couponCode === code)?._count ?? 0) + (payUses.find((u) => u.couponCode === code)?._count ?? 0);

  const now = new Date();
  const day = (d: Date) => formatDate(d, studio.timezone, locale);
  const names = (ids: string[]) =>
    ids.length ? ids.map((id) => targets.find((t) => t.id === id)?.name).filter(Boolean).join(", ") || `${what} que ya no están` : `Todos los ${what}`;
  // NO_TARGET marks the side a coupon is not for, in a business with both.
  const couponFor = (c: { serviceIds: string[]; packIds: string[] }) =>
    both
      ? names([...c.serviceIds, ...c.packIds].filter((id) => id !== NO_TARGET))
      : names(beauty ? c.serviceIds : c.packIds);
  const today = dateKeyInZone(now, studio.timezone);

  return (
    <>
      <PageHeader
        title="Cupones"
        description={`Códigos de descuento para tus clientes: los escriben al ${both ? "reservar un servicio o comprar un pack" : beauty ? "reservar un servicio" : "comprar un pack"}.`}
      />
      {m && <p className="mb-4 rounded-[var(--radius-md)] bg-accent-soft px-4 py-3 text-sm text-accent-ink">{m}</p>}

      <div className="space-y-4">
        <Card>
          <CardHeader title="Nuevo cupón" />
          <CardBody>
            <CouponForm targets={targets} what={what} today={today} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Tus cupones" />
          <CardBody>
            {coupons.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">Todavía no creaste ninguno.</p>
            ) : (
              <ul className="divide-y divide-line">
                {coupons.map((c) => {
                  const state = !c.isActive
                    ? { label: "Pausado", tone: "neutral" as const }
                    : c.validUntil && now > c.validUntil
                      ? { label: "Vencido", tone: "neutral" as const }
                      : c.validFrom && now < c.validFrom
                        ? { label: "Todavía no", tone: "caution" as const }
                        : { label: "Activo", tone: "positive" as const };
                  const used = uses(c.code);
                  return (
                    <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="flex items-center gap-2">
                          <span className="font-mono text-base font-semibold tracking-wide text-ink">{c.code}</span>
                          <span className="text-sm font-medium text-accent">−{c.percentOff} %</span>
                          <Badge tone={state.tone}>{state.label}</Badge>
                        </p>
                        <p className="text-xs text-muted">{couponFor(c)}</p>
                        <p className="text-xs text-muted">
                          {c.validFrom || c.validUntil
                            ? `${c.validFrom ? `Desde el ${day(c.validFrom)}` : "Desde ya"}${c.validUntil ? ` hasta el ${day(c.validUntil)}` : ", sin fecha de fin"}`
                            : "Sin fechas"}
                          {` · usado ${used} ${used === 1 ? "vez" : "veces"}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <form action={toggleCouponAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <button className="text-xs font-medium text-accent underline-offset-4 hover:underline">{c.isActive ? "Pausar" : "Activar"}</button>
                        </form>
                        <ConfirmDelete id={c.id} code={c.code} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
