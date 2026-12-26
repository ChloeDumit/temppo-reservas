/**
 * Sets up a club (canchas) from a JSON file, so a prospect can try Temppo with
 * their own courts already loaded.
 *
 *   npm run setup:club -- club.json                                  shows what it would create
 *   npm run setup:club -- club.json --owner=mail --name=Ana --apply  creates it
 *
 * Run it again with another --owner to hand the club over: that person becomes
 * the owner and gets a temporary password, printed once. It never touches the
 * courts, prices or bookings of a club that already exists, and sends no email.
 *
 * Mercado Pago starts off. Until a club connects its own account, an online
 * seña would land in the platform's, and somebody trying the page would be
 * paying us real money. Transfers show the seña step without moving any.
 */
import "dotenv/config";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { slugify } from "../src/lib/slug";
import { PAGE_STYLES } from "../src/lib/page-style";

// temp-password and password are marked server-only; outside Next that throws.
const req = createRequire(import.meta.url);
const so = req.resolve("server-only");
req.cache[so] = { id: so, filename: so, loaded: true, exports: {} } as never;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const forwards = (r: { from: string; to: string }) => minutes(r.to) > minutes(r.from);
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

const clubSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().transform(slugify).pipe(z.string().min(2)),
  whatsapp: z.string().regex(/^\+\d{8,15}$/).optional(),
  address: z.string().optional(),
  instagram: z.string().optional(),
  accentColor: z.string().regex(/^#[0-9a-f]{6}$/i).default("#2F7F6A"),
  pageStyle: z.enum(PAGE_STYLES).default("CLASSIC"),
  tagline: z.string().optional(),
  transferInstructions: z.string().optional(),
  cancellationCutoffHours: z.number().int().min(0).default(6),
  minNoticeMinutes: z.number().int().min(0).default(60),
  bookingOpensDaysAhead: z.number().int().min(1).default(21),
  reminderHoursBefore: z.number().int().min(0).default(3),
  courts: z.array(z.string().min(1)).min(1),
  kind: z.string().default("Pádel"),
  /** Weekdays follow JS getDay(): 0 = Sunday … 6 = Saturday. */
  open: z.object({ from: time, to: time }).refine(forwards, "closes before it opens"),
  durations: z.array(z.number().int().min(15).max(720)).min(1),
  pricePerHour: z.number().positive(),
  bands: z
    .array(
      z
        .object({
          label: z.string(),
          days: z.array(z.number().int().min(0).max(6)).min(1),
          from: time,
          to: time,
          pricePerHour: z.number().positive(),
        })
        .refine(forwards, "ends before it starts"),
    )
    .default([]),
  depositPercent: z.number().int().min(0).max(100).default(0),
})
  .strict()
  // A transfer's receipt goes to the club's WhatsApp: without one the seña would be asked and never payable.
  .refine((c) => c.depositPercent === 0 || c.whatsapp, "a seña needs the club's whatsapp (+598…)");

const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3).trim();

async function main() {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!file) throw new Error("Usage: npm run setup:club -- club.json [--owner=mail --name=Ana --apply]");

  const club = clubSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  const apply = process.argv.includes("--apply");
  const owner = z.string().toLowerCase().email().optional().parse(arg("owner"));
  const ownerName = arg("name") || club.name;
  if (apply && !owner) throw new Error("--apply needs --owner=mail");

  const url = new URL(process.env.DATABASE_URL!);
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });

  try {
    const existing = await db.studio.findUnique({
      where: { slug: club.slug },
      include: { users: { where: { role: "OWNER" } } },
    });
    if (existing && existing.vertical !== "VENUES") {
      throw new Error(`/r/${club.slug} belongs to ${existing.name}, which is not a club.`);
    }
    if (existing && existing.name !== club.name) {
      throw new Error(`/r/${club.slug} is already taken by ${existing.name}.`);
    }

    console.log(`\n  Database  ${url.hostname}`);
    if (existing) {
      console.log(`  ${existing.name} exists: only its owner would change.`);
      console.log(`  Owner     ${existing.users.map((u) => u.email).join(", ")} -> ${owner ?? "(pass --owner)"}`);
    } else {
      const at = (r: { from: string; to: string }) => `${r.from}–${r.to}`;
      console.log(`  Club      ${club.name}  (/r/${club.slug})`);
      console.log(`  Owner     ${owner ?? "(pass --owner)"}`);
      console.log(`  Courts    ${club.courts.join(", ")} · ${club.kind} · ${club.durations.join("/")} min`);
      console.log(`  Open      every day ${at(club.open)}`);
      console.log(`  Price     $${club.pricePerHour}/h`);
      for (const b of club.bands) console.log(`            $${b.pricePerHour}/h ${b.label}, days ${b.days.join(",")}, ${at(b)}`);
      console.log(`  Seña      ${club.depositPercent}% by transfer (Mercado Pago off until they connect theirs)`);
      console.log("  Trial     30 days");
    }
    if (!apply) return console.log("\n  Nothing was written. Add --apply to do it.\n");

    const { generateTempPassword } = await import("../src/lib/auth/temp-password");
    const { hashPassword } = await import("../src/lib/auth/password");
    const password = generateTempPassword();
    const credentials = {
      email: owner!,
      name: ownerName,
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
    };

    if (existing) {
      if (existing.users.length !== 1) throw new Error("Expected exactly one owner; change it by hand.");
      const [current] = existing.users;
      await db.$transaction([
        // Whoever held it before is signed out, links included.
        db.session.deleteMany({ where: { userId: current.id } }),
        db.verificationToken.deleteMany({ where: { userId: current.id } }),
        db.user.update({ where: { id: current.id }, data: credentials }),
      ]);
    } else {
      await db.studio.create({
        data: {
          name: club.name,
          slug: club.slug,
          vertical: "VENUES",
          plan: "TRIAL",
          trialEndsAt: new Date(Date.now() + 30 * 86_400_000),
          signupSource: JSON.stringify({ source: "propuesta" }),
          whatsappNumber: club.whatsapp,
          instagram: club.instagram,
          accentColor: club.accentColor,
          pageStyle: club.pageStyle,
          pageTagline: club.tagline,
          cancellationCutoffHours: club.cancellationCutoffHours,
          minNoticeMinutes: club.minNoticeMinutes,
          bookingOpensDaysAhead: club.bookingOpensDaysAhead,
          reminderHoursBefore: club.reminderHoursBefore,
          slotStepMinutes: 30,
          acceptMercadoPago: false,
          transferInstructions: club.transferInstructions,
          locations: { create: { name: club.name, address: club.address } },
          users: { create: { ...credentials, role: "OWNER" } },
          spaces: {
            create: club.courts.map((name, position) => ({
              name,
              kind: club.kind,
              position,
              priceCentsPerHour: Math.round(club.pricePerHour * 100),
              durationsMin: club.durations,
              depositType: club.depositPercent ? ("PERCENT" as const) : ("NONE" as const),
              depositValue: club.depositPercent,
              hours: {
                create: EVERY_DAY.map((weekday) => ({
                  weekday,
                  startMin: minutes(club.open.from),
                  endMin: minutes(club.open.to),
                })),
              },
              bands: {
                create: club.bands.map((b) => ({
                  label: b.label,
                  weekdays: b.days,
                  startMin: minutes(b.from),
                  endMin: minutes(b.to),
                  priceCentsPerHour: Math.round(b.pricePerHour * 100),
                })),
              },
            })),
          },
        },
      });
    }

    console.log(`\n  Done. ${owner} signs in with ${password} and picks a new password.\n`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof z.ZodError ? z.prettifyError(e) : e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
