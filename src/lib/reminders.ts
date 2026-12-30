import "server-only";
import { ensureInstances } from "@/lib/classes";
import { db } from "@/lib/db";
import { notifyPreferred, notifyOwners } from "@/lib/notifications";
import { sweepExpiredOffers } from "@/lib/waitlist";
import { closePastAppointments, expireHolds, sendAppointmentReminders, sendRebookNudges } from "@/lib/appointments/cron";
import { expireRentalHolds } from "@/lib/venues/payments";
import { sendRentalReminders } from "@/lib/venues/notify";
import { extendSeries } from "@/lib/venues/series";
import { sendDueMatchAlerts } from "@/lib/venues/alerts";
import { expireCourseHolds } from "@/lib/courses";
import { isBirthdayToday, startOfDayInZone, ageFrom } from "@/lib/dates";
import { renewExpiringMercadoPagoTokens } from "@/lib/payments/mercadopago-oauth";
import { publishDueContent } from "@/lib/content/instagram";
import { remindManualContent, watchInstagramToken } from "@/lib/content/reminders";
import { sendBillingReminders } from "@/lib/billing/beauty-server";
import { nextFullSweep, reminderWindowEnd, wakeSweepAt } from "@/lib/sweep";

/**
 * Sends the pre-class reminder for every studio whose window has arrived.
 *
 * A class is reminded once — `remindersSentAt` is the guard, so running this
 * more often than needed is harmless.
 */
export async function sendDueReminders(now = new Date()) {
  const studios = await db.studio.findMany({
    where: { users: { some: {} } },
  });

  let sent = 0;
  let classes = 0;
  let birthdays = 0;
  const appointments = { expired: 0, reminded: 0, nudged: 0, completed: 0 };
  const rentals = { expired: 0, reminded: 0, standing: 0, matchAlerts: 0 };
  const courses = { expired: 0 };

  for (const studio of studios) {
    // Appointment businesses have no classes, waitlists or birthdays to keep.
    if (studio.vertical === "APPOINTMENTS") {
      appointments.expired += await expireHolds(studio, now);
      appointments.completed += await closePastAppointments(studio, now);
      appointments.reminded += await sendAppointmentReminders(studio, now);
      appointments.nudged += await sendRebookNudges(studio, now);
      // Course places held for a seña nobody paid go back to the course.
      courses.expired += await expireCourseHolds(studio.id, now);
      continue;
    }

    /*
      A club has no classes or waitlists either. What it does have is courts
      held for a seña nobody paid — those come back here, so the slot is free
      and the club is not shown a booking that is not one — and players to
      remind before they play.
    */
    if (studio.vertical === "VENUES") {
      rentals.expired += await expireRentalHolds(studio.id, now);
      rentals.reminded += await sendRentalReminders(studio, now);
      rentals.standing += await extendSeries(studio, now);
      rentals.matchAlerts += await sendDueMatchAlerts(studio.id, now);
      continue;
    }

    /*
      Keep every studio calendar current here rather than on page views. This
      runs hourly, a little more often than the generation TTL, so by the time
      anyone opens the app the work is already done and the screen just reads.
    */
    await ensureInstances(studio, now, { force: true });

    // Offers that ran out get passed along on the same schedule.
    await sweepExpiredOffers(studio, now);

    birthdays += await sendBirthdayNotices(studio, now);

    const windowEnd = reminderWindowEnd(now, studio.reminderHoursBefore);

    const due = await db.classInstance.findMany({
      where: {
        studioId: studio.id,
        status: "SCHEDULED",
        remindersSentAt: null,
        startsAt: { gt: now, lte: windowEnd },
      },
      include: {
        instructor: { include: { user: true } },
        location: true,
        bookings: {
          where: { status: "BOOKED" },
          include: { student: { include: { user: true } } },
        },
      },
    });

    for (const klass of due) {
      const when = new Intl.DateTimeFormat(studio.locale, {
        weekday: "long",
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: studio.timezone,
      }).format(klass.startsAt);

      for (const booking of klass.bookings) {
        const student = booking.student.user;
        const body =
          studio.locale === "en"
            ? `Hi ${student.name}, reminder: ${klass.name} on ${when}${klass.location ? ` at ${klass.location.name}` : ""}. See you there!`
            : `Hola ${student.name}, te recordamos tu clase de ${klass.name} el ${when}${klass.location ? ` en ${klass.location.name}` : ""}. ¡Te esperamos!`;

        await notifyPreferred({
          studioId: studio.id,
          to: student.email,
          userId: student.id,
          url: "/my",
          template: "class_reminder",
          subject: `${studio.name} — ${klass.name}`,
          body,
          relatedType: "Booking",
          relatedId: booking.id,
        });
        sent++;
      }

      // Marked even with zero attendees, so an empty class isn't rechecked.
      await db.classInstance.update({
        where: { id: klass.id },
        data: { remindersSentAt: now },
      });
      classes++;
    }
  }

  // Studios' own Mercado Pago connections, renewed well before they lapse.
  const mpRenewed = await renewExpiringMercadoPagoTokens(now).catch((error) => {
    console.error("[reminders] Mercado Pago renewal failed", error);
    return 0;
  });

  // The platform's own Instagram posts whose time has come.
  const content = await publishDueContent(now).catch((error) => {
    console.error("[reminders] content publishing failed", error);
    return { published: 0, processing: 0, failed: 0 };
  });

  // And a heads-up for the ones that go up by hand.
  /*
    Once a day, near noon: the number only moves by a day at a time, and
    debug_token spends somebody else's rate limit.
  */
  const tokenWarnings =
    now.getUTCHours() === 15
      ? await watchInstagramToken(now).catch((error) => {
          console.error("[reminders] instagram token watch failed", error);
          return 0;
        })
      : 0;

  const contentReminders = await remindManualContent(now).catch((error) => {
    console.error("[reminders] content reminders failed", error);
    return 0;
  });

  // Temppo Beauty studios whose trial or month is about to end, or has.
  const billingReminders = await sendBillingReminders(now).catch((error) => {
    console.error("[reminders] billing reminders failed", error);
    return 0;
  });

  await planWakeups(now).catch((error) => console.error("[reminders] planning wakeups failed", error));

  return { studios: studios.length, classes, sent, birthdays, appointments, rentals, courses, mpRenewed, content, contentReminders, tokenWarnings, billingReminders };

}

/**
 * What cannot wait for the next full round, asked for by its own hour. Most
 * of it was already asked for when it was created; this catches whatever was
 * not, so a lost mark costs an hour at most.
 */
async function planWakeups(now: Date) {
  const before = nextFullSweep(now);
  const [posts, offers] = await Promise.all([
    db.contentPost.findMany({
      where: { channel: "INSTAGRAM", status: "SCHEDULED", scheduledAt: { gt: now, lt: before } },
      select: { scheduledAt: true },
    }),
    db.waitlistEntry.findMany({
      where: { status: "OFFERED", offerExpiresAt: { gt: now, lt: before } },
      select: { offerExpiresAt: true },
    }),
  ]);
  const times = new Set([...posts.map((p) => p.scheduledAt!.getTime()), ...offers.map((o) => o.offerExpiresAt!.getTime())]);
  for (const time of times) await wakeSweepAt(new Date(time));
}

/**
 * The short round, for the quarter hours something asked for: waitlist offers
 * that ran out pass to the next in line, and posts go up at their time.
 * Everything else waits for the full round, reminders included, so nobody
 * gets one at three in the morning because a post was scheduled.
 */
export async function runWakeup(now = new Date()) {
  const studios = await db.studio.findMany({
    where: { waitlistEntries: { some: { status: "OFFERED", offerExpiresAt: { lte: now } } } },
  });
  let offers = 0;
  for (const studio of studios) offers += await sweepExpiredOffers(studio, now);
  const content = await publishDueContent(now);
  return { offers, content };
}

type BirthdayStudio = { id: string; name: string; timezone: string; locale: string };

/**
 * Tells the studio whose birthday it is, so someone can offer them a class on
 * the house before the day is over.
 *
 * The guard is the notification log rather than a column: one notice per
 * student per day, which is what "already told them" actually means, and it
 * survives the job running every hour.
 */
async function sendBirthdayNotices(studio: BirthdayStudio, now: Date): Promise<number> {
  const students = await db.studentProfile.findMany({
    where: { user: { studioId: studio.id, isActive: true }, birthDate: { not: null } },
    include: { user: true },
  });

  const todays = students.filter(
    (student) => student.birthDate && isBirthdayToday(student.birthDate, studio.timezone, now),
  );
  if (todays.length === 0) return 0;

  const since = startOfDayInZone(now, studio.timezone);
  const alreadyTold = await db.notificationLog.findMany({
    where: {
      studioId: studio.id,
      template: "student_birthday",
      relatedId: { in: todays.map((student) => student.id) },
      createdAt: { gte: since },
    },
    select: { relatedId: true },
  });
  const told = new Set(alreadyTold.map((row) => row.relatedId));

  let count = 0;
  for (const student of todays) {
    if (told.has(student.id)) continue;

    const age = ageFrom(student.birthDate!, now);

    await notifyOwners(studio.id, {
      url: "/students",
      template: "student_birthday",
      subject: `${studio.name} — cumpleaños`,
      body:
        studio.locale === "en"
          ? `${student.user.name} turns ${age} today. Add them to a class without using a credit — tick "don't use a credit" when you add them.`
          : `${student.user.name} cumple ${age} hoy. Podés sumarla a una clase sin gastarle crédito — marcá "sin gastar crédito" al agregarla.`,
      relatedType: "StudentProfile",
      relatedId: student.id,
    });
    count++;
  }

  return count;
}
