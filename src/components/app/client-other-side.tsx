import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { isMixedNow, offersNow } from "@/lib/verticals-server";
import type { Studio } from "@/generated/prisma/client";

/*
  One person, one file. In a business with turnos and clases (flag on), the
  client's file shows the side it is not about: on her appointment file, her
  packs and next classes; on her class file, her next appointments. Each with
  the way to the full detail.
*/
export async function ClientOtherSide({
  studio,
  clientId,
  side,
  locale,
}: {
  studio: Studio;
  clientId: string;
  /** Which side to show. */
  side: "CLASSES" | "APPOINTMENTS";
  locale: string;
}) {
  if (!(await isMixedNow(studio)) || !(await offersNow(studio, side))) return null;
  const t = await getTranslations("clientSides");
  const now = new Date();

  if (side === "CLASSES") {
    const [packs, bookings] = await Promise.all([
      db.studentPack.findMany({
        where: { studentId: clientId, studioId: studio.id, status: "ACTIVE", expiresAt: { gt: now } },
        include: { pack: { select: { name: true } } },
      }),
      db.booking.findMany({
        where: { studentId: clientId, studioId: studio.id, status: "BOOKED", classInstance: { startsAt: { gt: now } } },
        include: { classInstance: { select: { name: true, startsAt: true } } },
        orderBy: { classInstance: { startsAt: "asc" } },
        take: 3,
      }),
    ]);
    return (
      <Card className="mb-5">
        <CardHeader title={t("classes")} />
        <CardBody className="space-y-2 text-sm">
          {packs.length === 0 && bookings.length === 0 && <p className="text-muted">{t("noClasses")}</p>}
          {packs.map((p) => (
            <p key={p.id} className="text-ink">
              {p.pack.name} ·{" "}
              <span className="text-muted">
                {p.isUnlimited ? t("unlimited") : t("left", { count: p.creditsTotal - p.creditsUsed })}
              </span>
            </p>
          ))}
          {bookings.map((b) => (
            <p key={b.id} className="text-ink-soft">
              {b.classInstance.name} · {formatDateTime(b.classInstance.startsAt, studio.timezone, locale)}
            </p>
          ))}
          <Link href={`/students/${clientId}`} className="inline-block font-medium text-accent">
            {t("seeClasses")}
          </Link>
        </CardBody>
      </Card>
    );
  }

  const appointments = await db.appointment.findMany({
    where: { clientId, studioId: studio.id, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] }, startsAt: { gt: now } },
    include: { staff: { select: { name: true } } },
    orderBy: { startsAt: "asc" },
    take: 3,
  });
  return (
    <Card className="mb-4">
      <CardHeader title={t("appointments")} />
      <CardBody className="space-y-2 text-sm">
        {appointments.length === 0 && <p className="text-muted">{t("noAppointments")}</p>}
        {appointments.map((a) => (
          <p key={a.id} className="text-ink-soft">
            {a.serviceName} · {formatDateTime(a.startsAt, studio.timezone, locale)} · {a.staff.name}
          </p>
        ))}
        <Link href={`/clients/${clientId}`} className="inline-block font-medium text-accent">
          {t("seeAppointments")}
        </Link>
      </CardBody>
    </Card>
  );
}
