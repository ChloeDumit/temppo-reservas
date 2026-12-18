import type { Role, Vertical } from "@/generated/prisma/enums";
import { BILLING_UI_ENABLED } from "@/lib/billing/plans";

export type NavItem = {
  href: string;
  /** key under the `nav` message namespace */
  label: string;
  icon: string;
  /**
    Set on the sections a business with more than one product gets from its
    other products: listed after its own, under a heading per product.
  */
  group?: Vertical;
};

const STAFF_NAV: NavItem[] = [
  { href: "/dashboard", label: "dashboard", icon: "grid" },
  { href: "/schedule", label: "schedule", icon: "calendar" },
  { href: "/checkin", label: "checkin", icon: "scan" },
  { href: "/availability", label: "availability", icon: "repeat" },
  { href: "/students", label: "students", icon: "users" },
  { href: "/classes", label: "classes", icon: "repeat" },
  { href: "/leads", label: "leads", icon: "spark" },
  { href: "/packs", label: "packs", icon: "ticket" },
  { href: "/coupons", label: "coupons", icon: "tag" },
  { href: "/payments", label: "payments", icon: "wallet" },
  { href: "/reports", label: "reports", icon: "chart" },
  { href: "/settings", label: "settings", icon: "settings" },
  { href: "/billing", label: "billing", icon: "card" },
];

// Instructors don't handle money or studio configuration.
const INSTRUCTOR_ALLOWED = ["/dashboard", "/schedule", "/availability", "/checkin", "/students"];

/*
  What the studio owes TEMPPO is the owner's business, not the studio's. An
  ADMIN runs the day to day — students, money coming in, the schedule — but the
  subscription is a contract with the person who signed it.
*/
const OWNER_ONLY = ["/billing", "/plan"];

const STUDENT_NAV: NavItem[] = [
  { href: "/my", label: "myClasses", icon: "calendar" },
  { href: "/book", label: "book", icon: "plus" },
  { href: "/buy", label: "buy", icon: "ticket" },
];

/*
  An appointment business starts from its home panel and works from its
  agenda: who is in the chair and when. Nothing about classes, packs or
  check-in applies.
*/
const BEAUTY_STAFF_NAV: NavItem[] = [
  { href: "/dashboard", label: "home", icon: "grid" },
  { href: "/agenda", label: "agenda", icon: "calendar" },
  { href: "/clients", label: "clients", icon: "users" },
  { href: "/services", label: "services", icon: "spark" },
  { href: "/coupons", label: "coupons", icon: "tag" },
  { href: "/payments", label: "payments", icon: "wallet" },
  { href: "/hours", label: "hours", icon: "clock" },
  { href: "/reports", label: "reports", icon: "chart" },
  { href: "/earnings", label: "earnings", icon: "wallet" },
  { href: "/settings", label: "settings", icon: "settings" },
  { href: "/plan", label: "myPlan", icon: "card" },
];

// Her earnings are on her home page, with the detail one tap away.
const BEAUTY_INSTRUCTOR_ALLOWED = ["/dashboard", "/agenda", "/clients", "/hours"];

/*
  A club works from the day's grid: which court is free at eight. Its
  equivalents of a timetable and a service list are the courts themselves, so
  Canchas carries both what exists and what it costs.
*/
const VENUE_STAFF_NAV: NavItem[] = [
  { href: "/dashboard", label: "home", icon: "grid" },
  { href: "/rentals", label: "rentals", icon: "calendar" },
  { href: "/spaces", label: "spaces", icon: "court" },
  { href: "/payments", label: "payments", icon: "wallet" },
  { href: "/reports", label: "reports", icon: "chart" },
  { href: "/settings", label: "settings", icon: "settings" },
  { href: "/billing", label: "billing", icon: "card" },
];

// Whoever is on the counter takes bookings; they do not set the prices.
const VENUE_INSTRUCTOR_ALLOWED = ["/dashboard", "/rentals"];

const BEAUTY_CLIENT_NAV: NavItem[] = [{ href: "/appointments", label: "myAppointments", icon: "calendar" }];

/*
  Withheld from everyone, regardless of role, while billing is not yet live.
  See BILLING_UI_ENABLED: the route still answers, it is only unadvertised.
*/
const HIDDEN = BILLING_UI_ENABLED ? [] : ["/billing"];

function staffNavFor(role: Role, vertical: Vertical): NavItem[] {
  const beauty = vertical === "APPOINTMENTS";
  const venues = vertical === "VENUES";
  const byVertical = venues ? VENUE_STAFF_NAV : beauty ? BEAUTY_STAFF_NAV : STAFF_NAV;
  const staff = byVertical.filter((i) => !HIDDEN.includes(i.href));

  if (role === "INSTRUCTOR") {
    const allowed = venues
      ? VENUE_INSTRUCTOR_ALLOWED
      : beauty
        ? BEAUTY_INSTRUCTOR_ALLOWED
        : INSTRUCTOR_ALLOWED;
    return staff.filter((i) => allowed.includes(i.href));
  }
  if (role === "ADMIN") return staff.filter((i) => !OWNER_ONLY.includes(i.href));
  return staff;
}

function clientNavFor(vertical: Vertical): NavItem[] {
  // A club has no client-facing app yet: people book from the public page.
  return vertical === "APPOINTMENTS" ? BEAUTY_CLIENT_NAV : vertical === "VENUES" ? [] : STUDENT_NAV;
}

/*
  The sections every product shares: a business with more than one keeps one
  home, one place for money, reports, coupons, settings and plan.
*/
const SHARED = ["/dashboard", "/payments", "/reports", "/coupons", "/settings", "/billing", "/plan"];

/*
  Where two products name a section alike ("Agenda" is the class timetable,
  the appointment book and the court grid), the extra product's one gets a
  name of its own.
*/
const EXTRA_LABEL: Record<string, string> = {
  "/schedule": "classSchedule",
  "/rentals": "courtRentals",
  "/agenda": "appointmentsAgenda",
};

/**
 * The menu for a role. `extra` lists the business's other products, when it
 * offers more than one (and the "mixed" flag is on for it): their sections
 * follow its own, grouped by product. Left empty, it is exactly the menu of
 * its one product.
 */
export function navFor(role: Role, vertical: Vertical = "CLASSES", extra: Vertical[] = []): NavItem[] {
  const own = role === "STUDENT" ? clientNavFor(vertical) : staffNavFor(role, vertical);
  const seen = new Set(own.map((i) => i.href));
  const more: NavItem[] = [];
  for (const v of extra) {
    if (v === vertical) continue;
    const items = role === "STUDENT" ? clientNavFor(v) : staffNavFor(role, v);
    for (const item of items) {
      if (seen.has(item.href) || SHARED.includes(item.href)) continue;
      // One list of people: Clientes and Alumnos are the same people, so only the main one shows.
      if ((item.href === "/students" && seen.has("/clients")) || (item.href === "/clients" && seen.has("/students"))) continue;
      seen.add(item.href);
      more.push({ ...item, label: EXTRA_LABEL[item.href] ?? item.label, group: role === "STUDENT" ? undefined : v });
    }
  }
  /*
    With more than one product, the day of all of them in one view comes
    right after home: who is busy with what, and every court.
  */
  if (more.length && role !== "STUDENT") {
    const home = own.findIndex((i) => i.href === "/dashboard");
    own.splice(home + 1, 0, { href: "/day", label: "day", icon: "calendar" });
  }
  return [...own, ...more];
}

/**
 * The phone tab bar holds four destinations plus a "More" button. Splitting
 * here — rather than truncating — is what keeps every section reachable by
 * thumb instead of stranding half the app off-screen.
 */
export const TAB_SLOTS = 4;

export function splitNav(role: Role, vertical: Vertical = "CLASSES", extra: Vertical[] = []) {
  const items = navFor(role, vertical, extra);
  return {
    primary: items.slice(0, TAB_SLOTS),
    overflow: items.slice(TAB_SLOTS),
  };
}
