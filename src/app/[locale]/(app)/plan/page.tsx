import { redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { requireRole } from "@/lib/auth/guards";
import { localePath } from "@/i18n/routing";
import { formatDate } from "@/lib/dates";
import { isSubscriptionBillingConfigured } from "@/lib/billing";
import { BEAUTY_PLAN_ORDER, beautyPlan, beautyPriceCents, planLimitProblem, WA_PACK_CENTS, withMpFee } from "@/lib/billing/beauty";
import { billingSummary, keepTeamText, receiptLink, transferDetails, trialRecap } from "@/lib/billing/beauty-server";
import { coursesIncluded, PAID_EXTRAS, WA_PACK } from "@/lib/brand/pricing";
import { paymentProvider } from "@/lib/payments";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { autoDebitAction, choosePlanAction, payAction } from "./actions";
import { ActionForm } from "./action-form";

const pesos = (cents: number) => `$${(cents / 100).toLocaleString("es-UY")}`;

export default async function MyPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ m?: string; pago?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireRole(["OWNER"]);
  if (user.studio.brand !== "beauty") redirect(localePath(locale, "/billing"));
  const { m, pago } = await searchParams;

  const [s, transfer] = await Promise.all([billingSummary(user.studioId), transferDetails()]);
  // Ending on Independiente: what the trial gave her that it does not.
  const recap = s.billPlan.plan === "ESSENTIAL" ? await trialRecap(s.studio) : null;
  const day = (d: Date) => formatDate(d, user.studio.timezone, locale);
  const trial = s.studio.plan === "TRIAL";
  const overdue = s.daysLeft !== null && s.daysLeft <= 0;
  const canPayOnline = paymentProvider().isConfigured();
  const receipt = receiptLink(transfer, s.studio.name);

  const flash =
    m ??
    (pago === "ok"
      ? "¡Gracias! Recibimos tu pago: en unos minutos se ve acá."
      : pago === "error"
        ? "El pago no se completó. Podés probar de nuevo o pagar por transferencia."
        : null);

  const waTotal = s.wa.quota;
  const waPct = waTotal > 0 ? Math.min(100, Math.round((s.wa.sent / waTotal) * 100)) : 100;

  return (
    <>
      <PageHeader title="Mi plan" description="Tu plan, tus pagos y tus mensajes de WhatsApp." />
      {flash && <p className="mb-4 rounded-[var(--radius-md)] bg-accent-soft px-4 py-3 text-sm text-accent-ink">{flash}</p>}

      <div className="space-y-4">
        {/* ── Your plan ─────────────────────────────── */}
        <Card>
          <CardHeader
            title={trial ? "Prueba gratis" : `Plan ${s.current?.name}`}
            description={
              trial
                ? `Estás probando todo con el plan Equipo.`
                : `${pesos(beautyPriceCents(s.current!.plan, s.launch))} por mes${s.launch ? " · precio de lanzamiento" : ""}`
            }
            action={
              s.autoDebit ? (
                <Badge tone="positive">Débito automático</Badge>
              ) : overdue ? (
                <Badge tone="critical">Vencido</Badge>
              ) : trial ? (
                <Badge tone="accent">{s.daysLeft !== null ? `Quedan ${s.daysLeft} días` : "Prueba"}</Badge>
              ) : (
                <Badge tone="positive">Al día</Badge>
              )
            }
          />
          <CardBody>
            <div className="space-y-3 text-sm text-ink">
              {s.dueAt && (
                <p>
                  {trial
                    ? overdue
                      ? `Tu prueba terminó el ${day(s.dueAt)}.`
                      : `Tu prueba termina el ${day(s.dueAt)}.`
                    : overdue
                      ? `Tu pago venció el ${day(s.dueAt)}.`
                      : `Pagado hasta el ${day(s.dueAt)}.`}{" "}
                  {!s.autoDebit && (
                    <>
                      Tu próximo pago es de <strong className="whitespace-nowrap">{pesos(s.amountCents)}</strong> por el plan {s.billPlan.name}
                      {s.extras.length > 0 &&
                        ` (${pesos(s.planCents)}) más ${s.extras.map((e) => `${e.name} (${pesos(e.cents)})`).join(" y ")}`}
                      .
                    </>
                  )}
                </p>
              )}
              {s.autoDebitUnconfirmed && (
                <p className="rounded-[var(--radius-md)] bg-caution-soft px-3 py-2 text-caution">
                  Tu débito automático no quedó activo: Mercado Pago no llegó a confirmar tu tarjeta, así que no se te está cobrando solo. Podés
                  pagar abajo o volver a activarlo.
                </p>
              )}
              {s.autoDebitLate && (
                <p className="rounded-[var(--radius-md)] bg-caution-soft px-3 py-2 text-caution">
                  El débito automático no se pudo cobrar este mes. Revisá tu tarjeta en Mercado Pago o pagá abajo.
                </p>
              )}
              {s.studio.nextPlan && s.studio.nextPlan !== "TRIAL" && (
                <p className="text-muted">
                  {trial ? "Elegiste el" : "Pasás al"} plan {beautyPlan(s.studio.nextPlan).name} {trial ? "para cuando termine la prueba" : "desde tu próximo pago"}.
                  {s.billPlan.plan !== s.studio.nextPlan && (
                    <> Como ahora tenés {s.usage.professionals} profesionales, te corresponde el plan {s.billPlan.name}.</>
                  )}
                </p>
              )}
              {trial && !s.studio.nextPlan && (
                <p className="text-muted">
                  Si no elegís un plan, seguís con el plan {s.billPlan.name}, que es el que corresponde a {s.usage.professionals > 1 ? "tu equipo" : "quien trabaja por su cuenta"}.
                </p>
              )}
              {recap && (
                <p className="rounded-[var(--radius-md)] bg-accent-soft px-3 py-2 text-accent-ink">
                  {keepTeamText(recap, beautyPriceCents("STUDIO", s.launch))}
                </p>
              )}

              {!s.autoDebit && (
                <div className="space-y-3 rounded-[var(--radius-md)] bg-sunken p-3">
                  <p className="font-medium">Cómo pagar</p>
                  {canPayOnline && (
                    <ActionForm action={payAction}>
                      <input type="hidden" name="purpose" value="PLAN" />
                      <SubmitButton pendingLabel="Abriendo Mercado Pago…">Pagar {pesos(s.amountCents)} con Mercado Pago</SubmitButton>
                      {/* The price stays the one we quote; the fee is the small print. */}
                      <p className="mt-1 text-xs text-muted">
                        Mercado Pago suma su comisión de {pesos(withMpFee(s.amountCents) - s.amountCents)}. Por transferencia, sin recargo.
                      </p>
                    </ActionForm>
                  )}
                  {transfer ? (
                    <div className="space-y-1">
                      <p className="text-ink-soft">O por transferencia, sin recargo:</p>
                      <p className="whitespace-pre-line rounded-[var(--radius-md)] bg-surface px-3 py-2 font-medium">
                        {[`${transfer.bank}${transfer.accountType ? ` · ${transfer.accountType}` : ""}`, `Cuenta: ${transfer.accountNumber}`, transfer.holder && `A nombre de: ${transfer.holder}`, transfer.note]
                          .filter(Boolean)
                          .join("\n")}
                      </p>
                      {receipt && (
                        <a href={receipt} target="_blank" rel="noreferrer" className="inline-block text-accent underline underline-offset-4">
                          Mandar el comprobante por WhatsApp
                        </a>
                      )}
                    </div>
                  ) : (
                    !canPayOnline && <p className="text-muted">Escribinos y te pasamos los datos para pagar.</p>
                  )}
                  {canPayOnline && isSubscriptionBillingConfigured() && (
                    <ActionForm action={autoDebitAction} className="border-t border-line pt-3">
                      <p className="mb-2 text-xs text-muted">¿No querés acordarte cada mes? Con el débito automático se cobra solo con tu tarjeta.</p>
                      <label htmlFor="mp-email" className="mb-1 block text-xs font-medium text-ink-soft">
                        Email de tu cuenta de Mercado Pago
                      </label>
                      <input
                        id="mp-email"
                        name="mpEmail"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        required
                        defaultValue={user.email ?? ""}
                        className="mb-1 w-full min-w-0 rounded-[var(--radius-md)] border border-line-strong bg-surface px-3 py-2 text-sm text-ink"
                      />
                      <p className="mb-3 text-xs text-muted">Tiene que ser el mismo con el que entrás a Mercado Pago, si no te va a dar error.</p>
                      <SubmitButton variant="secondary" size="sm" pendingLabel="Abriendo Mercado Pago…">
                        Activar débito automático
                      </SubmitButton>
                    </ActionForm>
                  )}
                </div>
              )}
            </div>
          </CardBody>
        </Card>

        {/* ── WhatsApp ──────────────────────────────── */}
        <Card>
          <CardHeader
            title="WhatsApp este mes"
            description={s.wa.renewsAt ? `Tus mensajes se renuevan el ${day(s.wa.renewsAt)}.` : "Los avisos automáticos a tus clientes."}
          />
          <CardBody>
            <div className="space-y-3 text-sm">
              {waTotal > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-ink">
                      <strong className="text-lg tabular-nums">{s.wa.sent}</strong> de {waTotal} mensajes
                    </span>
                    <span className="text-xs text-muted tabular-nums">{waPct}%</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={s.wa.sent} aria-valuemax={waTotal}>
                    <div
                      className={`h-full rounded-full ${waPct >= 100 ? "bg-critical" : waPct >= 80 ? "bg-caution" : "bg-accent"}`}
                      style={{ width: `${waPct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="text-ink-soft">
                  {trial
                    ? "Tu prueba no tiene avisos automáticos por WhatsApp: podés sumar mensajes cuando quieras."
                    : "Tu plan no incluye avisos automáticos por WhatsApp: podés sumar mensajes cuando quieras."}
                </p>
              )}
              {s.wa.extra > 0 && <p className="text-ink-soft">Además tenés {s.wa.extra} mensajes extra, que se usan cuando se terminan los del mes.</p>}
              {waTotal > 0 && waPct >= 80 && s.wa.extra === 0 && (
                <p className="text-caution">Te estás quedando sin mensajes: cuando se terminan, los avisos dejan de salir hasta el mes que viene.</p>
              )}
              {canPayOnline && (
                <ActionForm action={payAction}>
                  <input type="hidden" name="purpose" value="WA_PACK" />
                  <SubmitButton variant="secondary" size="sm" pendingLabel="Abriendo Mercado Pago…">
                    Sumar {WA_PACK.messages} mensajes por {pesos(WA_PACK_CENTS)}
                  </SubmitButton>
                  <p className="mt-1 text-xs text-muted">Mercado Pago suma su comisión de {pesos(withMpFee(WA_PACK_CENTS) - WA_PACK_CENTS)}.</p>
                </ActionForm>
              )}
              {!s.wa.on && (waTotal > 0 || s.wa.extra > 0) && (
                <p className="text-xs text-muted">Los avisos automáticos están apagados: los prendés en Ajustes → WhatsApp.</p>
              )}
            </div>
          </CardBody>
        </Card>

        {/* ── Plans ─────────────────────────────────── */}
        <Card>
          <CardHeader title="Cambiar de plan" description="Si subís, vale desde ya. Si bajás, desde tu próximo pago." />
          <CardBody>
            <div className="grid gap-3 sm:grid-cols-3">
              {BEAUTY_PLAN_ORDER.map((plan) => {
                const p = beautyPlan(plan);
                const current = !trial && s.studio.plan === plan;
                const chosen = s.studio.nextPlan === plan;
                const problem = planLimitProblem(plan, s.usage);
                return (
                  <div
                    key={plan}
                    className={`flex flex-col gap-2 rounded-[var(--radius-md)] border p-3 ${current ? "border-accent bg-accent-soft/40" : "border-line"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-ink">{p.name}</p>
                      {current && <Badge tone="accent">Tu plan</Badge>}
                      {chosen && !current && <Badge tone="caution">Elegido</Badge>}
                    </div>
                    <p className="text-ink">
                      <strong className="text-xl">{pesos(beautyPriceCents(plan, s.launch))}</strong>
                      <span className="text-sm text-muted"> /mes</span>
                      {s.launch && <span className="ml-1.5 text-xs text-muted line-through">{pesos(p.priceUyu * 100)}</span>}
                    </p>
                    <ul className="flex-1 space-y-1 text-xs text-ink-soft">
                      <li>{p.professionals === null ? "Profesionales ilimitadas" : p.professionals === 1 ? "1 profesional" : `Hasta ${p.professionals} profesionales`}</li>
                      <li>{p.locations === null ? "Sucursales ilimitadas" : `${p.locations} sucursal`}</li>
                      <li>{p.waQuota ? `${p.waQuota} mensajes de WhatsApp por mes` : "WhatsApp automático: lo sumás aparte"}</li>
                      <li>
                        {coursesIncluded(plan) === null
                          ? "Cursos sin límite"
                          : coursesIncluded(plan)
                            ? "Cursos: 1 a la vez"
                            : `Cursos: aparte, ${pesos(PAID_EXTRAS.courses.priceUyu * 100)}/mes`}
                      </li>
                      <li>Agenda, señas y recordatorios por email</li>
                    </ul>
                    {problem ? (
                      <p className="text-xs text-muted">{problem}</p>
                    ) : current || chosen ? null : (
                      <ActionForm action={choosePlanAction}>
                        <input type="hidden" name="plan" value={plan} />
                        <SubmitButton variant="secondary" size="sm" className="w-full" pendingLabel="Guardando…">
                          Elegir {p.name}
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                );
              })}
            </div>
          </CardBody>
        </Card>

        {/* ── History ───────────────────────────────── */}
        {s.charges.length > 0 && (
          <Card>
            <CardHeader title="Tus pagos" />
            <CardBody>
              <ul className="divide-y divide-line text-sm">
                {s.charges.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="text-ink">
                      {c.paidAt ? day(c.paidAt) : ""} · {c.purpose === "WA_PACK" ? `${WA_PACK.messages} mensajes de WhatsApp` : `${c.months} ${c.months === 1 ? "mes" : "meses"} de plan`}
                    </span>
                    <span className="text-muted">
                      {pesos(c.amountCents)} · {c.method === "MERCADO_PAGO" ? "Mercado Pago" : "Transferencia"}
                    </span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        )}
      </div>
    </>
  );
}
