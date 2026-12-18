/**
 * Seeds a business that offers turnos and clases under one roof, for trying
 * the mixed setup locally.
 *
 *   npm run seed:mixed
 *
 * Independent of the other seeds — re-running only resets Espacio Mar. Sofía
 * both does massages (appointments) and teaches pilates (classes) at 10:00 on
 * weekdays, so her appointment slots must skip that hour.
 */
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const PASSWORD = "mixto1234";
const SLUG = "espacio-mar";
const TZ = "America/Montevideo";

const WEEK = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startMin: 9 * 60, endMin: 18 * 60 }));

/** 10:00 in Montevideo (UTC-3, no DST) on the day `offset` days from today. */
function tenAm(offset: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 13, 0));
}

async function main() {
  console.log("Resetting Espacio Mar…");
  await db.studio.deleteMany({ where: { slug: SLUG } });

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const studio = await db.studio.create({
    data: {
      name: "Espacio Mar",
      slug: SLUG,
      brand: "temppo",
      vertical: "APPOINTMENTS",
      verticals: ["APPOINTMENTS", "CLASSES"],
      timezone: TZ,
      plan: "TRIAL",
      trialEndsAt: new Date(Date.now() + 30 * 86_400_000),
      whatsappNumber: "+59899123456",
      accentColor: "#2F6F6A",
      locations: { create: { name: "Espacio Mar" } },
    },
    include: { locations: true },
  });

  const owner = await db.user.create({
    data: { studioId: studio.id, email: "mar@espaciomar.uy", name: "Mariana", role: "OWNER", passwordHash },
  });
  const sofi = await db.user.create({
    data: {
      studioId: studio.id,
      email: "sofi@espaciomar.uy",
      name: "Sofía",
      role: "INSTRUCTOR",
      passwordHash,
      instructorProfile: { create: {} },
    },
    include: { instructorProfile: true },
  });

  for (const staff of [owner, sofi]) {
    await db.workingHours.createMany({ data: WEEK.map((h) => ({ studioId: studio.id, staffId: staff.id, ...h })) });
  }

  const service = await db.service.create({
    data: { studioId: studio.id, name: "Masaje descontracturante", durationMin: 60, priceCents: 120_000 },
  });
  await db.serviceStaff.createMany({ data: [owner, sofi].map((s) => ({ serviceId: service.id, staffId: s.id })) });

  const template = await db.classTemplate.create({
    data: {
      studioId: studio.id,
      locationId: studio.locations[0].id,
      instructorId: sofi.instructorProfile!.id,
      name: "Pilates mat",
      capacity: 8,
      durationMins: 60,
      weekdays: [1, 2, 3, 4, 5],
      startTime: "10:00",
      startDate: new Date(),
    },
  });
  // The next two weeks of classes, so the calendar has something before the cron runs.
  for (let offset = 1; offset <= 14; offset++) {
    const startsAt = tenAm(offset);
    const weekday = new Date(startsAt.getTime() - 3 * 3_600_000).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    await db.classInstance.create({
      data: {
        studioId: studio.id,
        templateId: template.id,
        locationId: studio.locations[0].id,
        instructorId: sofi.instructorProfile!.id,
        name: template.name,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 60 * 60_000),
        capacity: template.capacity,
      },
    });
  }

  await db.classPack.create({
    data: { studioId: studio.id, name: "8 clases", credits: 8, priceCents: 240_000, validityDays: 30 },
  });

  for (const [name, phone] of [
    ["Ana Pérez", "099111222"],
    ["Bruno Silva", "098333444"],
  ]) {
    await db.user.create({ data: { studioId: studio.id, name, phone, role: "STUDENT", studentProfile: { create: {} } } });
  }

  console.log("\nEspacio Mar is ready (turnos + clases).");
  console.log(`  Owner          mar@espaciomar.uy / ${PASSWORD}`);
  console.log(`  Professional   sofi@espaciomar.uy / ${PASSWORD} (masajes y pilates)`);
  console.log("  Log in         http://localhost:3000/es/login");
  console.log(`  Booking page   http://localhost:3000/es/b/${SLUG}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
