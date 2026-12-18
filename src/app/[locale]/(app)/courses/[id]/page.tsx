import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { dateKeyInZone, formatDate, formatTime, formatWeekdayShort, toDateInputValue } from "@/lib/dates";
import { requireCoursesAdmin } from "@/lib/courses/guards";
import { takenPlaceFilter } from "@/lib/courses";
import { listLocations } from "@/lib/locations";
import { appUrlFor } from "@/lib/brand/url";
import { localePath } from "@/i18n/routing";
import { waLink } from "@/lib/appointments/whatsapp-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { SheetForm } from "@/components/app/sheet-form";
import { CopyButton } from "@/components/app/copy-button";
import { CourseForm } from "../course-form";
import { approveCourseTransferAction, toggleCourseOpenAction } from "../actions";
import { CancelEnrollment, DeleteCourse } from "./controls";

/** One course: its dates, its link, and who is in. */
export default async function CoursePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireCoursesAdmin();
  const studio = user.studio;
  const now = new Date();

  const course = await db.course.findFirst({
    where: { id, studioId: studio.id },
    include: {
      sessions: { orderBy: { startsAt: "asc" } },
      staff: { select: { name: true } },
      location: { select: { name: true } },
      enrollments: {
        orderBy: { createdAt: "asc" },
        include: {
          client: { include: { user: { select: { name: true, phone: true } } } },
          payments: { where: { status: { in: ["PENDING", "APPROVED"] } }, orderBy: { createdAt: "desc" } },
        },
      },
    },
  });
  if (!course) notFound();

  const [staff, locations, taken] = await Promise.all([
    db.user.findMany({
      where: { studioId: studio.id, isActive: true, role: { in: ["OWNER", "ADMIN", "INSTRUCTOR"] } },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    }),
    listLocations(studio.id),
    db.courseEnrollment.count({ where: { courseId: course.id, ...takenPlaceFilter(now) } }),
  ]);

  const money = (cents: number) => formatMoney(cents, studio.currency, locale);
  const tz = studio.timezone;
  const live = course.enrollments.filter((e) => e.status !== "CANCELLED");
  const cancelled = course.enrollments.filter((e) => e.status === "CANCELLED");
  const locked = live.length > 0;
  const publicUrl = `${appUrlFor(studio)}${localePath(studio.locale, `/b/${studio.slug}/curso/${course.id}`)}`;

  const status = (e: (typeof course.enrollments)[number]) => {
    const transfer = e.payments.find((p) => p.method === "BANK_TRANSFER" && p.status === "PENDING");
    if (e.status === "CONFIRMED") return { label: e.depositStatus === "PAID" ? "Seña paga" : "Confirmada", tone: "positive" as const, transfer: null };
    if (transfer) return { label: "Transferencia por revisar", tone: "caution" as const, transfer };
    if (e.status === "PENDING_PAYMENT" && e.holdExpiresAt && e.holdExpiresAt > now) {
      return { label: `Esperando seña hasta las ${formatTime(e.holdExpiresAt, tz, locale)}`, tone: "caution" as const, transfer: null };
    }
    if (e.status === "PENDING_PAYMENT") return { label: "No pagó a tiempo", tone: "neutral" as const, transfer: null };
    return { label: e.cancelReason === "hold_expired" ? "No pagó a tiempo" : "Cancelada", tone: "neutral" as const, transfer: null };
  };

  return (
    <>
      <Link href="/courses" className="mb-3 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline">
        ← Cursos
      </Link>
      <PageHeader
        title={course.name}
        description={`Lo da ${course.staff.name}${course.location ? ` · ${course.location.name}` : ""}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <form action={toggleCourseOpenAction}>
              <input type="hidden" name="id" value={course.id} />
              <Button variant="secondary" size="sm">
                {course.isOpen ? "Cerrar inscripción" : "Abrir inscripción"}
              </Button>
            </form>
            <SheetForm label="Editar" title="Editar curso" variant="secondary" icon={null}>
              <CourseForm
                values={{
                  id: course.id,
                  name: course.name,
                  description: course.description ?? "",
                  staffId: course.staffId,
                  locationId: course.locationId ?? "",
                  capacity: String(course.capacity),
                  price: String(course.priceCents / 100),
                  deposit: course.depositCents ? String(course.depositCents / 100) : "",
                  sessions: course.sessions.map((s) => ({
                    date: toDateInputValue(s.startsAt, tz),
                    start: formatTime(s.startsAt, tz, "es"),
                    end: formatTime(s.endsAt, tz, "es"),
                  })),
                }}
                staff={staff}
                locations={locations}
                currency={studio.currency}
                today={dateKeyInZone(now, tz)}
                locked={locked}
              />
            </SheetForm>
          </div>
        }
      />

      <div className="space-y-4">
        <Card>
          <CardBody className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <dt className="text-xs text-muted">Precio</dt>
                <dd className="whitespace-nowrap font-display text-lg font-semibold tabular-nums">{money(course.priceCents)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Seña</dt>
                <dd className="whitespace-nowrap font-display text-lg font-semibold tabular-nums">
                  {course.depositCents ? money(course.depositCents) : "Sin seña"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Lugares</dt>
                <dd className="whitespace-nowrap font-display text-lg font-semibold tabular-nums">
                  {taken}/{course.capacity}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Inscripción</dt>
                <dd className="pt-1">
                  <Badge tone={course.isOpen ? "positive" : "neutral"}>{course.isOpen ? "Abierta" : "Cerrada"}</Badge>
                </dd>
              </div>
            </dl>
            {course.description && <p className="whitespace-pre-line text-sm text-ink-soft">{course.description}</p>}
            <div>
              <p className="mb-1 text-sm font-medium text-ink-soft">Encuentros</p>
              <ul className="space-y-1 text-sm text-ink">
                {course.sessions.map((s, i) => (
                  <li key={s.id} className={s.endsAt < now ? "text-muted" : undefined}>
                    <span className="tabular-nums">
                      {i + 1}. {formatWeekdayShort(s.startsAt, tz, locale)} {formatDate(s.startsAt, tz, locale)} · {formatTime(s.startsAt, tz, locale)}–
                      {formatTime(s.endsAt, tz, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-[var(--radius-md)] bg-sunken p-3">
              <p className="text-sm font-medium text-ink-soft">Link para anotarse</p>
              <p className="mt-1 break-all text-xs text-muted">{publicUrl}</p>
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <CopyButton value={publicUrl} label="Copiar link" copiedLabel="¡Copiado!" />
                <Link href={`/b/${studio.slug}/curso/${course.id}`} className="text-sm font-medium text-accent underline-offset-4 hover:underline">
                  Ver cómo se ve
                </Link>
              </div>
              <p className="mt-2 text-xs text-muted">También aparece en tu página de reservas mientras la inscripción esté abierta.</p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={`Anotados (${live.length})`} />
          <CardBody>
            {live.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">Todavía no se anotó nadie. Compartí el link.</p>
            ) : (
              <ul className="divide-y divide-line">
                {live.map((e) => {
                  const s = status(e);
                  const name = e.client.user.name;
                  const wa = waLink(e.client.user.phone, `Hola ${name.split(" ")[0]}! Te escribo por el curso ${course.name}.`);
                  return (
                    <li key={e.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="flex flex-wrap items-center gap-2">
                          <Link href={`/clients/${e.clientId}`} className="font-medium text-ink underline-offset-4 hover:underline">
                            {name}
                          </Link>
                          <Badge tone={s.tone}>{s.label}</Badge>
                        </p>
                        <p className="text-xs text-muted">
                          {e.client.user.phone ?? "Sin teléfono"}
                          {e.depositCents > 0 && ` · seña ${money(e.depositCents)}`}
                          {s.transfer?.shortCode && ` · código ${s.transfer.shortCode}`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        {s.transfer && (
                          <form action={approveCourseTransferAction}>
                            <input type="hidden" name="paymentId" value={s.transfer.id} />
                            <Button size="sm">Aprobar transferencia</Button>
                          </form>
                        )}
                        {wa && (
                          <a href={wa} target="_blank" rel="noreferrer" className="text-xs font-medium text-accent underline-offset-4 hover:underline">
                            WhatsApp
                          </a>
                        )}
                        <CancelEnrollment id={e.id} name={name} paid={e.depositStatus === "PAID"} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {cancelled.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-muted">Bajas y lugares que vencieron ({cancelled.length})</summary>
                <ul className="mt-2 space-y-1 text-xs text-muted">
                  {cancelled.map((e) => (
                    <li key={e.id}>
                      {e.client.user.name} · {status(e).label}
                      {e.depositStatus === "REFUNDED" ? " · pagó tarde, hay que devolverle la seña" : ""}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </CardBody>
        </Card>

        {course.enrollments.length === 0 && (
          <div className="px-1">
            <DeleteCourse id={course.id} name={course.name} />
          </div>
        )}
      </div>
    </>
  );
}
