import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { dateKeyInZone, formatDate } from "@/lib/dates";
import { requireCoursesAdmin } from "@/lib/courses/guards";
import { takenPlaceFilter } from "@/lib/courses";
import { listLocations } from "@/lib/locations";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { SheetForm } from "@/components/app/sheet-form";
import { CourseForm } from "./course-form";

/** Courses: a few sessions on fixed dates, a number of places, one price. */
export default async function CoursesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireCoursesAdmin();
  const studio = user.studio;
  const now = new Date();

  const [courses, staff, locations] = await Promise.all([
    db.course.findMany({
      where: { studioId: studio.id },
      include: {
        sessions: { orderBy: { startsAt: "asc" }, select: { startsAt: true } },
        staff: { select: { name: true } },
        _count: { select: { enrollments: { where: takenPlaceFilter(now) } } },
      },
    }),
    db.user.findMany({
      where: { studioId: studio.id, isActive: true, role: { in: ["OWNER", "ADMIN", "INSTRUCTOR"] } },
      select: { id: true, name: true },
      orderBy: { createdAt: "asc" },
    }),
    listLocations(studio.id),
  ]);

  const money = (cents: number) => formatMoney(cents, studio.currency, locale);
  const day = (d: Date) => formatDate(d, studio.timezone, locale);
  const today = dateKeyInZone(now, studio.timezone);

  // Coming up first, then the ones already over.
  const last = (c: (typeof courses)[number]) => c.sessions[c.sessions.length - 1]?.startsAt ?? c.createdAt;
  const upcoming = courses.filter((c) => last(c) >= now).sort((a, b) => (a.sessions[0]?.startsAt.getTime() ?? 0) - (b.sessions[0]?.startsAt.getTime() ?? 0));
  const past = courses.filter((c) => last(c) < now).sort((a, b) => last(b).getTime() - last(a).getTime());

  const newCourse = (
    <SheetForm label="Nuevo curso" title="Nuevo curso">
      <CourseForm
        values={{ name: "", description: "", staffId: staff.length === 1 ? staff[0].id : "", locationId: "", capacity: "", price: "", deposit: "", sessions: [] }}
        staff={staff}
        locations={locations}
        currency={studio.currency}
        today={today}
        locked={false}
      />
    </SheetForm>
  );

  const row = (c: (typeof courses)[number]) => {
    const first = c.sessions[0]?.startsAt;
    const state = last(c) < now
      ? { label: "Terminó", tone: "neutral" as const }
      : c._count.enrollments >= c.capacity
        ? { label: "Completo", tone: "caution" as const }
        : c.isOpen
          ? { label: "Inscripción abierta", tone: "positive" as const }
          : { label: "Inscripción cerrada", tone: "neutral" as const };
    return (
      <li key={c.id}>
        <Link href={`/courses/${c.id}`} className="pressable flex flex-wrap items-start justify-between gap-3 py-3">
          <div className="min-w-0 space-y-0.5">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-ink">{c.name}</span>
              <Badge tone={state.tone}>{state.label}</Badge>
            </p>
            <p className="text-xs text-muted">
              {c.staff.name} · {c.sessions.length} {c.sessions.length === 1 ? "encuentro" : "encuentros"}
              {first ? ` · desde el ${day(first)}` : ""}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="whitespace-nowrap font-display text-lg font-semibold tabular-nums">{money(c.priceCents)}</p>
            <p className="whitespace-nowrap text-xs text-muted tabular-nums">
              {c._count.enrollments}/{c.capacity} lugares
            </p>
          </div>
        </Link>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title="Cursos"
        description="Talleres y cursos con fechas fijas y cupo. La gente se anota desde tu link y paga la seña."
        action={courses.length > 0 ? newCourse : undefined}
      />
      {courses.length === 0 ? (
        <EmptyState
          title="Todavía no tenés cursos"
          message="Armá el primero: nombre, quién lo da, las fechas y el cupo. Aparece en tu página para que se anoten."
          action={newCourse}
        />
      ) : (
        <div className="space-y-4">
          {upcoming.length > 0 && (
            <Card>
              <CardBody>
                <ul className="divide-y divide-line">{upcoming.map(row)}</ul>
              </CardBody>
            </Card>
          )}
          {past.length > 0 && (
            <Card>
              <CardBody>
                <p className="pt-2 text-sm font-medium text-ink-soft">Terminados</p>
                <ul className="divide-y divide-line">{past.map(row)}</ul>
              </CardBody>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
