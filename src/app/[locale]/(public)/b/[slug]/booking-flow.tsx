"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { depositFor, onlineSurchargeFor } from "@/lib/appointments/deposit";
import { shiftDateKey } from "@/lib/appointments/slots";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Spinner } from "@/components/ui/spinner";
import { bookPublicAction, checkCouponAction, getSlotsAction, type BookState, type DayOption } from "./actions";
import { discountFor } from "@/lib/coupon-math";
import { initials } from "@/lib/initials";

/*
  Her details, remembered on this phone after she books, so next time she
  only confirms them. Per device and per browser: no account, nothing on our
  side. Storage can be missing or blocked (private mode), so every access is
  guarded and the form simply asks again.
*/
type SavedClient = { name: string; phone: string; email: string };
const CLIENT_KEY = "temppo.client";

function loadClient(): SavedClient | null {
  try {
    const raw = window.localStorage.getItem(CLIENT_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<SavedClient>) : null;
    return v && typeof v.name === "string" && typeof v.phone === "string" && v.name.trim().length >= 2 && v.phone.trim()
      ? { name: v.name, phone: v.phone, email: typeof v.email === "string" ? v.email : "" }
      : null;
  } catch {
    return null;
  }
}

function saveClient(v: SavedClient | null) {
  try {
    if (v) window.localStorage.setItem(CLIENT_KEY, JSON.stringify(v));
    else window.localStorage.removeItem(CLIENT_KEY);
  } catch {
    // Nowhere to keep it: she types them next time.
  }
}

export type FlowService = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  durationMin: number;
  priceCents: number;
  depositType: "NONE" | "PERCENT" | "FIXED";
  depositValue: number;
  staffIds: string[];
  /** A professional's own duration or price for it, when it differs. */
  staffOverrides?: Record<string, { durationMin: number | null; priceCents: number | null }>;
  addOns: { id: string; name: string; durationMin: number; priceCents: number }[];
};

type Step = "location" | "service" | "extras" | "staff" | "time" | "details";

export type FlowStaff = { id: string; name: string; photoUrl: string | null };

/** A professional's face, or her initials on the studio's colour. */
function Avatar({ person, size }: { person: FlowStaff; size: "sm" | "lg" }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft font-semibold text-accent-ink",
        size === "lg" ? "size-20 text-2xl ring-4 ring-surface shadow-[var(--shadow-soft)]" : "size-7 text-[11px]",
      )}
    >
      {person.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={person.photoUrl} alt="" className="size-full object-cover" />
      ) : (
        initials(person.name)
      )}
    </span>
  );
}

export type FlowLocation = { id: string; name: string; address: string | null };

const WINDOW_DAYS = 14;

function duration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

/** Her duration and price for a service: the professional's own, if she has one. */
function forStaff(s: FlowService, staffId: string | null) {
  const o = staffId ? s.staffOverrides?.[staffId] : undefined;
  return { durationMin: o?.durationMin ?? s.durationMin, priceCents: o?.priceCents ?? s.priceCents };
}

/**
 * The client's side of booking, one decision per screen: who (when there is a
 * choice), what, extras, when, then her details. Thumb-sized choices, nothing to type until the end,
 * and every earlier choice one tap away in the summary.
 */
export function BookingFlow({
  slug,
  services,
  staff,
  currency,
  timeZone,
  today,
  cancellationCutoffHours,
  depositRefundable,
  methods,
  whatsappAuto = false,
  mpFee,
  locations = [],
  staffLocations = {},
  extras = [],
}: {
  slug: string;
  services: FlowService[];
  staff: FlowStaff[];
  currency: string;
  timeZone: string;
  today: string;
  cancellationCutoffHours: number;
  /** In time, the deposit is returned; otherwise it stays as credit. */
  depositRefundable: boolean;
  methods: { mp: boolean; transfer: boolean };
  /** The studio sends automatic WhatsApp: she is told before she gives her number. */
  whatsappAuto?: boolean;
  /** Whether a Mercado Pago payer also pays its fee, and at what rate. */
  mpFee: { mpFeePassedOn: boolean; mpFeeBps: number };
  /** Two or more: she picks one first. */
  locations?: FlowLocation[];
  /** Where each professional works: location ids, null for «any of them». */
  staffLocations?: Record<string, (string | null)[]>;
  /** Extras for any service, offered with the services on the first step. */
  extras?: FlowService["addOns"];
}) {
  const t = useTranslations("bookPublic");
  const locale = useLocale();
  const money = (cents: number) => formatMoney(cents, currency, locale);

  const multi = locations.length > 1;
  // Who works at the chosen sucursal: a shift there, or one for any of them.
  const worksAt = (id: string, at: string | null) =>
    !multi || !at || (staffLocations[id] ?? []).some((l) => l === null || l === at);
  // The professionals she can pick from there: someone who does at least one service.
  const prosAt = (at: string | null) => staff.filter((x) => worksAt(x.id, at) && services.some((s) => s.staffIds.includes(x.id)));
  /*
    With several professionals, who comes first: clients follow their
    professional, and the services and times are then hers. The chips above
    the times still let her switch, or pick «Cualquiera», in one tap.
  */
  const firstStep = (at: string | null): Step => (prosAt(at).length > 1 ? "staff" : "service");
  const [step, setStep] = useState<Step>(multi ? "location" : firstStep(null));
  // Past the first screen she is booking: the page around the flow steps aside.
  const booking = step !== (multi ? "location" : firstStep(null));
  useEffect(() => {
    const root = document.documentElement;
    if (!booking) return root.removeAttribute("data-booking");
    root.setAttribute("data-booking", "");
    document.getElementById("reservar")?.scrollIntoView({ block: "start" });
    return () => root.removeAttribute("data-booking");
  }, [booking]);
  const [locationId, setLocationId] = useState<string | null>(null);
  const location = locations.find((l) => l.id === locationId) ?? null;
  const worksHere = (id: string) => worksAt(id, locationId);
  const pros = prosAt(locationId);
  // With several, who comes first: the services and times are then hers.
  const staffFirst = pros.length > 1;
  const [serviceId, setServiceId] = useState<string | null>(null);
  // With extras on the first step, a tap marks the service and «Continuar» moves on.
  const [picked, setPicked] = useState<string | null>(null);
  // Today's open times for the chosen service with anyone, shown above «¿Con quién?».
  const [todaySlots, setTodaySlots] = useState<DayOption["slots"] | null>(null);
  const [addOnIds, setAddOnIds] = useState<string[]>([]);
  const [staffId, setStaffId] = useState<string | null>(null);
  // She already said «Cualquiera» up front: not asked «¿Con quién?» again.
  const [choseAnyone, setChoseAnyone] = useState(false);
  const [fromDate, setFromDate] = useState(today);
  const [days, setDays] = useState<DayOption[] | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [pay, setPay] = useState<"mp" | "transfer">(methods.mp ? "mp" : "transfer");
  const [state, submit] = useActionState<BookState, FormData>(bookPublicAction, null);
  // Read after mount: the server render cannot see this phone's storage.
  const [savedClient, setSavedClient] = useState<SavedClient | null>(null);
  const [editingClient, setEditingClient] = useState(false);
  useEffect(() => setSavedClient(loadClient()), []);

  const service = services.find((s) => s.id === serviceId) ?? null;
  const priced = service ? forStaff(service, staffId) : null;
  const chosenAddOns = service ? [...extras, ...service.addOns].filter((a) => addOnIds.includes(a.id)) : [];
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; percentOff: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, startCheckingCoupon] = useTransition();
  const listTotal = (priced?.priceCents ?? 0) + chosenAddOns.reduce((s, a) => s + a.priceCents, 0);
  const discount = coupon ? discountFor(listTotal, coupon.percentOff) : 0;
  // What she pays, after the coupon: the deposit is a share of this.
  const total = listTotal - discount;
  const applyCoupon = () => {
    if (!service || !couponInput.trim()) return;
    startCheckingCoupon(async () => {
      const result = await checkCouponAction({ slug, code: couponInput, serviceId: service.id });
      if (result.ok) {
        setCoupon({ code: result.code, percentOff: result.percentOff });
        setCouponError(null);
      } else {
        setCoupon(null);
        setCouponError(result.error);
      }
    });
  };
  const length = (priced?.durationMin ?? 0) + chosenAddOns.reduce((s, a) => s + a.durationMin, 0);
  const deposit = service && (methods.mp || methods.transfer) ? depositFor(service.depositType, service.depositValue, total) : 0;
  const surcharge = pay === "mp" ? onlineSurchargeFor(deposit, mpFee) : 0;
  const offeredStaff = service ? staff.filter((s) => service.staffIds.includes(s.id) && worksHere(s.id)) : [];

  const timeFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }),
    [locale, timeZone],
  );
  const dayFmt = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }), [locale]);
  const longFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone }),
    [locale, timeZone],
  );
  const keyDate = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12));
  };

  // Fetch open times whenever what is being booked, or the fortnight, changes.
  useEffect(() => {
    if (step !== "time" || !serviceId) return;
    startLoading(async () => {
      const result = await getSlotsAction({ slug, serviceId, addOnIds, staffId, locationId, fromDate, days: WINDOW_DAYS });
      setDays(result);
      // A time tapped higher up the page ("Libre hoy"): straight to her details if it is still free.
      const wanted = pendingStart.current;
      pendingStart.current = null;
      const held = wanted ? result.find((d) => d.slots.some((x) => x.start === wanted)) : undefined;
      if (wanted && held) {
        setDate(held.date);
        setStart(wanted);
        setStep("details");
        return;
      }
      const first = result.find((d) => d.slots.length);
      setDate((current) => (current && result.some((d) => d.date === current && d.slots.length) ? current : (first?.date ?? null)));
    });
  }, [step, slug, serviceId, addOnIds, staffId, locationId, fromDate]);

  useEffect(() => {
    if (step !== "staff" || !serviceId) return;
    let live = true;
    setTodaySlots(null);
    void getSlotsAction({ slug, serviceId, addOnIds, staffId: null, locationId, fromDate: today, days: 1 }).then((result) => {
      if (live) setTodaySlots(result.find((d) => d.date === today)?.slots ?? []);
    });
    return () => {
      live = false;
    };
  }, [step, slug, serviceId, addOnIds, locationId, today]);

  /*
    The page's own shortcuts ("Lo más pedido", "Libre hoy") link to
    #reservar:s=<service> or #reservar:s=<service>&t=<start>: the flow starts
    there with that service, and that time if it is still open, and comes into view.
  */
  const pendingStart = useRef<string | null>(null);
  useEffect(() => {
    const apply = () => {
      const match = /^#reservar:(.+)$/.exec(window.location.hash);
      if (!match) return;
      const params = new URLSearchParams(match[1]);
      // Cleared at once, so tapping the same shortcut again works again.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      const picked = services.find((x) => x.id === params.get("s"));
      document.getElementById("reservar")?.scrollIntoView({ behavior: "smooth", block: "start" });
      // With several sucursales she still says where first.
      if (!picked || (multi && !locationId)) return;
      const eligible = staff.filter((x) => picked.staffIds.includes(x.id) && worksAt(x.id, locationId));
      setServiceId(picked.id);
      setAddOnIds([]);
      setCoupon(null);
      setCouponError(null);
      setStart(null);
      setDays(null);
      setFromDate(today);
      setStaffId(eligible.length === 1 ? eligible[0].id : null);
      setChoseAnyone(false);
      pendingStart.current = params.get("t");
      if (pendingStart.current) return setStep("time");
      // A service tapped higher up: the same steps as picking it here.
      setPicked(picked.id);
      setStep(extras.length ? "service" : picked.addOns.length ? "extras" : eligible.length > 1 ? "staff" : "time");
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
    // Only the page's data matters here; the handlers read the latest state when called.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [services, staff, today]);

  const pickService = (id: string) => {
    const s = services.find((x) => x.id === id)!;
    setServiceId(id);
    // The extras for any service she ticked stay; ones for another service go.
    setAddOnIds((ids) => ids.filter((x) => extras.some((e) => e.id === x)));
    // A coupon can be for some services only: checked again for the new one.
    setCoupon(null);
    setCouponError(null);
    setStart(null);
    setDays(null);
    // Who she picked first stays; otherwise the only one who does it, if so.
    const eligible = staff.filter((x) => s.staffIds.includes(x.id) && worksHere(x.id));
    const keeps = staffId && s.staffIds.includes(staffId);
    if (!keeps) setStaffId(eligible.length === 1 ? eligible[0].id : null);
    setStep(s.addOns.length ? "extras" : !keeps && !choseAnyone && eligible.length > 1 ? "staff" : "time");
  };

  const pickStaff = (id: string | null) => {
    setStaffId(id);
    setChoseAnyone(id === null);
    setStart(null);
    setDays(null);
    // A service she does not do is let go; one she does is kept.
    if (id && service && !service.staffIds.includes(id)) {
      setServiceId(null);
      setAddOnIds([]);
      setCoupon(null);
      setCouponError(null);
    }
    setStep(service && (!id || service.staffIds.includes(id)) ? "time" : "service");
  };

  const afterExtras = () => setStep(!staffId && !choseAnyone && offeredStaff.length > 1 ? "staff" : "time");

  // Only what the chosen professional, or someone at the chosen sucursal, does.
  const servicesHere = services.filter((s) =>
    staffId ? s.staffIds.includes(staffId) : !multi || staff.some((x) => s.staffIds.includes(x.id) && worksHere(x.id)),
  );
  const byCategory = servicesHere.reduce<Record<string, FlowService[]>>((acc, s) => {
    const key = s.category ?? "";
    (acc[key] ??= []).push(s);
    return acc;
  }, {});

  const day = days?.find((d) => d.date === date);
  const chosenSlot = day?.slots.find((s) => s.start === start);
  const staffName = (id: string | null) => staff.find((s) => s.id === id)?.name;
  const chosenPro = staff.find((s) => s.id === staffId) ?? null;

  const errorText = state?.error
    ? ({
        SLOT_TAKEN: t("errSlotTaken"),
        UNAVAILABLE: t("errSlotTaken"),
        IN_PAST: t("errSlotTaken"),
        NOT_FOUND: t("errSlotTaken"),
        BLOCKED: t("errBlocked"),
        phone: t("errPhone"),
        email: t("errEmail"),
        name: t("errName"),
        emailForMp: t("errEmailForMp"),
        tooManyHolds: t("errTooManyHolds"),
        location: t("errLocation"),
        coupon: t("errCoupon"),
      } as Record<string, string>)[state.error] ?? t("errGeneric")
    : null;

  // Back to the times when the one chosen was taken meanwhile — saying so
  // there, since the details step with its message is no longer on screen.
  const [timeNote, setTimeNote] = useState<string | null>(null);
  const [handled, setHandled] = useState<typeof state>(null);
  useEffect(() => {
    if (state && state !== handled && ["SLOT_TAKEN", "UNAVAILABLE", "IN_PAST", "NOT_FOUND"].includes(state.error ?? "")) {
      setHandled(state);
      setTimeNote(t("errSlotTaken"));
      setStart(null);
      setDays(null);
      setStep("time");
    }
  }, [state, handled, t]);
  // An error already acted on is not shown again on the next attempt.
  const detailsError = state === handled ? null : errorText;

  const back = (to: Step) => (
    <button type="button" onClick={() => setStep(to)} className="text-sm font-medium text-accent">
      ← {t("back")}
    </button>
  );

  const card = "rounded-[var(--radius-lg)] border border-line bg-surface shadow-[var(--shadow-soft)]";
  const choice =
    "pressable flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-sunken";

  return (
    <div className="space-y-4">
      {location && step !== "location" && (
        <button type="button" onClick={() => setStep("location")} className={cn(card, "flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm")}>
          <span>
            <span className="font-medium text-ink">📍 {location.name}</span>
            {location.address && <span className="text-muted"> · {location.address}</span>}
          </span>
          <span className="shrink-0 text-accent">{t("change")}</span>
        </button>
      )}

      {step === "location" && (
        <div className="space-y-3">
          <h2 className="px-1 text-lg">{t("whereLocation")}</h2>
          <ul className={cn(card, "divide-y divide-line overflow-hidden")}>
            {locations.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  className={choice}
                  onClick={() => {
                    setLocationId(l.id);
                    // A new place can mean other professionals and other times.
                    setServiceId(null);
                    setStaffId(null);
                    setChoseAnyone(false);
                    setStart(null);
                    setDays(null);
                    setStep(firstStep(l.id));
                  }}
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-ink">{l.name}</span>
                    {l.address && <span className="block text-sm text-muted">{l.address}</span>}
                  </span>
                  <span className="text-accent">→</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* What has been chosen so far, each part a way back. */}
      {service && step !== "service" && (
        <div className={cn(card, "space-y-1 px-4 py-3 text-sm")}>
          <button type="button" onClick={() => setStep("service")} className="flex w-full justify-between gap-3 text-left">
            <span className="font-medium text-ink">
              {service.name}
              {chosenAddOns.length > 0 && <span className="font-normal text-muted"> + {chosenAddOns.map((a) => a.name).join(", ")}</span>}
            </span>
            <span className="shrink-0 tabular-nums text-ink-soft">
              {discount > 0 && <span className="mr-1.5 text-muted line-through">{money(listTotal)}</span>}
              {money(total)}
            </span>
          </button>
          <p className="text-muted">
            {duration(length)}
            {(step === "time" || step === "details" || step === "extras") && (staffFirst || offeredStaff.length > 1) && (
              <>
                {" · "}
                <button type="button" onClick={() => setStep("staff")} className="underline-offset-4 hover:underline">
                  {staffId ? staffName(staffId) : t("anyone")}
                </button>
              </>
            )}
            {step === "details" && chosenSlot && (
              <>
                {" · "}
                <button type="button" onClick={() => setStep("time")} className="underline-offset-4 hover:underline">
                  {longFmt.format(new Date(chosenSlot.start))}, {timeFmt.format(new Date(chosenSlot.start))}
                </button>
              </>
            )}
          </p>
        </div>
      )}

      {step === "service" && (
        <div className="space-y-5">
          {staffFirst ? back("staff") : multi && back("location")}
          {staffFirst && (chosenPro || choseAnyone) && (
            <button type="button" onClick={() => setStep("staff")} className={cn(card, "flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm")}>
              <span className="flex min-w-0 items-center gap-2.5">
                {chosenPro && <Avatar person={chosenPro} size="sm" />}
                <span className="font-medium text-ink">{chosenPro ? t("withPro", { name: chosenPro.name }) : t("withAnyone")}</span>
              </span>
              <span className="shrink-0 text-accent">{t("change")}</span>
            </button>
          )}
          <h2 className="px-1 text-lg">{t("whatService")}</h2>
          {Object.entries(byCategory).map(([category, items]) => (
            <section key={category || "none"}>
              {category && <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted">{category}</h3>}
              <ul className={cn(card, "divide-y divide-line overflow-hidden")}>
                {items.map((s) => {
                  const p = forStaff(s, staffId);
                  return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={cn(choice, extras.length > 0 && picked === s.id && "bg-accent-soft hover:bg-accent-soft")}
                      aria-pressed={extras.length > 0 ? picked === s.id : undefined}
                      onClick={() => (extras.length ? setPicked(s.id) : pickService(s.id))}
                    >
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{s.name}</span>
                        <span className="block text-sm text-muted">
                          {duration(p.durationMin)}
                          {s.depositType !== "NONE" && (methods.mp || methods.transfer) && (
                            <> · {t("depositOf", { amount: money(depositFor(s.depositType, s.depositValue, p.priceCents)) })}</>
                          )}
                        </span>
                        {s.description && <span className="mt-0.5 block text-sm text-ink-soft">{s.description}</span>}
                      </span>
                      <span className="shrink-0 font-medium tabular-nums text-ink">{money(p.priceCents)}</span>
                    </button>
                  </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {extras.length > 0 && (
            <section>
              <h3 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted">{t("addExtras")}</h3>
              <ul className={cn(card, "divide-y divide-line overflow-hidden")}>
                {extras.map((a) => {
                  const on = addOnIds.includes(a.id);
                  return (
                    <li key={a.id}>
                      <label className={cn(choice, "cursor-pointer")}>
                        <span className="flex min-w-0 items-center gap-3">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => setAddOnIds((ids) => (on ? ids.filter((x) => x !== a.id) : [...ids, a.id]))}
                            className="size-5 shrink-0 accent-[var(--color-accent)]"
                          />
                          <span className="min-w-0">
                            <span className="block font-medium text-ink">{a.name}</span>
                            {a.durationMin > 0 && <span className="block text-sm text-muted">+{duration(a.durationMin)}</span>}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums text-ink-soft">+{money(a.priceCents)}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {extras.length > 0 && (
            <button
              type="button"
              disabled={!picked}
              onClick={() => picked && pickService(picked)}
              className="pressable w-full rounded-full bg-accent px-5 py-3 font-medium text-white shadow-[var(--shadow-soft)] disabled:opacity-50"
            >
              {picked ? t("continue") : t("pickServiceFirst")}
            </button>
          )}
        </div>
      )}

      {step === "extras" && service && (
        <div className="space-y-3">
          {back("service")}
          <h2 className="px-1 text-lg">{t("addExtras")}</h2>
          <ul className={cn(card, "divide-y divide-line overflow-hidden")}>
            {service.addOns.map((a) => {
              const on = addOnIds.includes(a.id);
              return (
                <li key={a.id}>
                  <label className={cn(choice, "cursor-pointer")}>
                    <span className="flex min-w-0 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => setAddOnIds((ids) => (on ? ids.filter((x) => x !== a.id) : [...ids, a.id]))}
                        className="size-5 accent-[var(--color-accent)]"
                      />
                      <span>
                        <span className="block font-medium text-ink">{a.name}</span>
                        {a.durationMin > 0 && <span className="block text-sm text-muted">+{duration(a.durationMin)}</span>}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-soft">+{money(a.priceCents)}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={afterExtras}
            className="pressable w-full rounded-full bg-accent px-5 py-3 font-medium text-white shadow-[var(--shadow-soft)]"
          >
            {addOnIds.length ? t("continue") : t("noExtras")}
          </button>
        </div>
      )}

      {step === "staff" && (
        <div className="space-y-3">
          {service ? back(service.addOns.length ? "extras" : "service") : multi && back("location")}
          {service && todaySlots && todaySlots.length > 0 && (
            <section className={cn(card, "space-y-2 p-4")}>
              <h2 className="text-lg">{t("freeToday")}</h2>
              <p className="text-sm text-muted">{t("freeTodayHint")}</p>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {todaySlots.slice(0, 8).map((x) => (
                  <button
                    key={x.start}
                    type="button"
                    onClick={() => {
                      setStaffId(null);
                      setDays([{ date: today, slots: todaySlots }]);
                      setDate(today);
                      setStart(x.start);
                      setTimeNote(null);
                      setStep("details");
                    }}
                    className="pressable rounded-[var(--radius-md)] border-2 border-ink bg-surface py-2.5 text-sm font-semibold tabular-nums text-ink hover:bg-accent-soft"
                  >
                    {timeFmt.format(new Date(x.start))}
                  </button>
                ))}
              </div>
            </section>
          )}
          <h2 className="px-1 text-lg">{t("withWhom")}</h2>
          <ul className="grid grid-cols-2 gap-3">
            {pros.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => pickStaff(s.id)}
                  className={cn(
                    card,
                    "pressable flex w-full flex-col items-center gap-3 px-3 pb-4 pt-5 text-center transition-colors hover:border-accent",
                    s.id === staffId && "border-accent ring-1 ring-accent",
                  )}
                >
                  <Avatar person={s} size="lg" />
                  <span className="line-clamp-2 font-medium leading-snug text-ink">{s.name}</span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => pickStaff(null)}
            className={cn(card, choice, "rounded-[var(--radius-lg)]", step === "staff" && staffId === null && service && "border-accent")}
          >
            <span className="flex items-center gap-3">
              {/* The first few faces, overlapping: «any of them». */}
              <span className="flex -space-x-2">
                {pros.slice(0, 3).map((p) => (
                  <span key={p.id} className="rounded-full ring-2 ring-surface">
                    <Avatar person={p} size="sm" />
                  </span>
                ))}
              </span>
              <span>
                <span className="block font-medium text-ink">{t("anyone")}</span>
                <span className="block text-sm text-muted">{t("anyoneHint")}</span>
              </span>
            </span>
            <span className="text-accent">→</span>
          </button>
        </div>
      )}

      {step === "time" && service && (
        <div className="space-y-3">
          {/* Who was picked up front: the chips below switch, so back goes to the service. */}
          {back(!staffFirst && offeredStaff.length > 1 ? "staff" : service.addOns.length ? "extras" : "service")}
          <div className="flex items-center justify-between px-1">
            <h2 className="text-lg">{t("when")}</h2>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={fromDate <= today || loading}
                onClick={() => setFromDate(shiftDateKey(fromDate, -WINDOW_DAYS))}
                className="rounded-full px-3 py-1 text-sm text-accent disabled:text-muted"
                aria-label={t("earlier")}
              >
                ‹
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => setFromDate(shiftDateKey(fromDate, WINDOW_DAYS))}
                className="rounded-full px-3 py-1 text-sm text-accent disabled:text-muted"
                aria-label={t("later")}
              >
                ›
              </button>
            </div>
          </div>

          {offeredStaff.length > 1 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="radiogroup" aria-label={t("withWhom")}>
              {[null, ...offeredStaff].map((p) => {
                const on = (p?.id ?? null) === staffId;
                return (
                  <button
                    key={p?.id ?? "any"}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => pickStaff(p?.id ?? null)}
                    className={cn(
                      "pressable flex shrink-0 items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3.5 text-sm font-medium transition-colors",
                      on ? "border-accent bg-accent-soft text-ink" : "border-line bg-surface text-ink-soft",
                    )}
                  >
                    {p ? (
                      <Avatar person={p} size="sm" />
                    ) : (
                      <span className="flex -space-x-2">
                        {offeredStaff.slice(0, 2).map((x) => (
                          <span key={x.id} className="rounded-full ring-2 ring-surface">
                            <Avatar person={x} size="sm" />
                          </span>
                        ))}
                      </span>
                    )}
                    {p ? p.name.split(" ")[0] : t("anyone")}
                  </button>
                );
              })}
            </div>
          )}
          {timeNote && <p className="rounded-[var(--radius-md)] bg-critical-soft px-3 py-2 text-sm text-critical">{timeNote}</p>}
          {days === null || loading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : days.every((d) => d.slots.length === 0) ? (
            <p className={cn(card, "p-6 text-center text-sm text-muted")}>{t("noTimes")}</p>
          ) : (
            <>
              {/* Days as a strip the thumb can swipe; empty days stay visible but quiet. */}
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                {days.map((d) => {
                  const dt = keyDate(d.date);
                  const empty = d.slots.length === 0;
                  const on = d.date === date;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      disabled={empty}
                      onClick={() => {
                        setDate(d.date);
                        setStart(null);
                      }}
                      className={cn(
                        "flex w-14 shrink-0 flex-col items-center rounded-[var(--radius-md)] border py-2 text-sm transition-colors",
                        on
                          ? "border-accent bg-accent text-white"
                          : empty
                            ? "border-transparent text-muted/60"
                            : "border-line bg-surface text-ink",
                      )}
                    >
                      <span className="text-[11px] uppercase">{dayFmt.format(dt).replace(".", "")}</span>
                      <span className="text-lg font-semibold tabular-nums">{dt.getUTCDate()}</span>
                    </button>
                  );
                })}
              </div>

              {day && (
                <div>
                  <p className="mb-2 px-1 text-sm text-muted">{longFmt.format(keyDate(day.date))}</p>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                    {day.slots.map((s) => (
                      <button
                        key={s.start}
                        type="button"
                        onClick={() => {
                          setStart(s.start);
                          setTimeNote(null);
                          setStep("details");
                        }}
                        className={cn(
                          "pressable rounded-[var(--radius-md)] border py-2.5 text-sm font-medium tabular-nums",
                          s.start === start ? "border-accent bg-accent text-white" : "border-line bg-surface text-ink hover:border-accent",
                        )}
                      >
                        {timeFmt.format(new Date(s.start))}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {step === "details" && service && chosenSlot && (
        <form
          action={submit}
          // Kept for next time on this phone; a failed booking leaves them to correct.
          onSubmit={(e) => {
            const f = new FormData(e.currentTarget);
            const next = { name: String(f.get("name") ?? "").trim(), phone: String(f.get("phone") ?? "").trim(), email: String(f.get("email") ?? "").trim() };
            if (next.name.length >= 2 && next.phone) saveClient(next);
          }}
          className="space-y-4"
        >
          {back("time")}
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="serviceId" value={service.id} />
          {addOnIds.map((id) => (
            <input key={id} type="hidden" name="addOnIds" value={id} />
          ))}
          {staffId && <input type="hidden" name="staffId" value={staffId} />}
          {locationId && <input type="hidden" name="locationId" value={locationId} />}
          {coupon && <input type="hidden" name="coupon" value={coupon.code} />}
          <input type="hidden" name="startsAt" value={chosenSlot.start} />
          {/* Honeypot, hidden from people. */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

          <h2 className="px-1 text-lg">{t("yourDetails")}</h2>
          <div className={cn(card, "space-y-4 p-4")}>
            {savedClient && !editingClient && !(deposit > 0 && pay === "mp" && !savedClient.email) ? (
              <div className="flex items-start justify-between gap-3">
                <input type="hidden" name="name" value={savedClient.name} />
                <input type="hidden" name="phone" value={savedClient.phone} />
                <input type="hidden" name="email" value={savedClient.email} />
                <span className="min-w-0 text-sm">
                  <span className="block font-medium text-ink">{t("bookingAs", { name: savedClient.name })}</span>
                  <span className="block break-words text-muted">
                    {[savedClient.phone, savedClient.email].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <button type="button" onClick={() => setEditingClient(true)} className="shrink-0 text-sm font-medium text-accent">
                  {t("change")}
                </button>
              </div>
            ) : (
              <>
                <Field label={t("name")}>
                  <Input name="name" required minLength={2} maxLength={80} autoComplete="name" defaultValue={savedClient?.name} />
                </Field>
                <Field label={t("phone")} hint={t(whatsappAuto ? "phoneHintWhatsApp" : "phoneHint")}>
                  <Input name="phone" required type="tel" inputMode="tel" autoComplete="tel" placeholder="099 123 456" defaultValue={savedClient?.phone} />
                </Field>
                <Field label={deposit > 0 && pay === "mp" ? t("email") : t("emailOptional")} hint={t("emailHint")}>
                  <Input name="email" type="email" autoComplete="email" required={deposit > 0 && pay === "mp"} defaultValue={savedClient?.email} />
                </Field>
                {savedClient && (
                  <button
                    type="button"
                    onClick={() => {
                      saveClient(null);
                      setSavedClient(null);
                      setEditingClient(false);
                    }}
                    className="text-xs font-medium text-muted underline-offset-4 hover:underline"
                  >
                    {t("forgetMe")}
                  </button>
                )}
              </>
            )}
            <Field label={t("notes")}>
              <Textarea name="notes" maxLength={300} placeholder={t("notesPlaceholder")} />
            </Field>
          </div>

          <div className={cn(card, "space-y-2 p-4")}>
            {coupon ? (
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-ink">
                  🎟️ {t("couponApplied", { code: coupon.code, percent: coupon.percentOff })}
                  <span className="block text-muted">{t("couponNewTotal", { amount: money(total), saved: money(discount) })}</span>
                </span>
                <button type="button" onClick={() => setCoupon(null)} className="shrink-0 text-sm text-accent">
                  {t("couponRemove")}
                </button>
              </div>
            ) : (
              <>
                <label htmlFor="coupon-code" className="text-sm font-medium text-ink-soft">
                  {t("couponLabel")}
                </label>
                <div className="flex gap-2">
                  <Input
                    id="coupon-code"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        applyCoupon();
                      }
                    }}
                    autoCapitalize="characters"
                    autoComplete="off"
                    className="min-w-0 flex-1 uppercase"
                  />
                  <button
                    type="button"
                    onClick={applyCoupon}
                    disabled={!couponInput.trim() || checkingCoupon}
                    className="shrink-0 rounded-full border border-line-strong px-4 text-sm font-medium text-ink disabled:opacity-50"
                  >
                    {checkingCoupon ? "…" : t("couponApply")}
                  </button>
                </div>
                {couponError && <p className="text-sm text-critical">{couponError}</p>}
              </>
            )}
          </div>

          {deposit > 0 && (
            <div className={cn(card, "space-y-3 p-4")}>
              <p className="text-sm text-ink">
                {t(depositRefundable ? "depositExplain" : "depositExplainCredit", { amount: money(deposit), hours: cancellationCutoffHours })}
              </p>
              {methods.mp && methods.transfer && (
                <div className="grid grid-cols-2 gap-2">
                  {(["mp", "transfer"] as const).map((m) => (
                    <label
                      key={m}
                      className={cn(
                        "flex cursor-pointer items-center justify-center rounded-[var(--radius-md)] border px-3 py-2.5 text-sm font-medium",
                        pay === m ? "border-accent bg-accent-soft text-accent-ink" : "border-line text-ink-soft",
                      )}
                    >
                      <input type="radio" name="pay" value={m} checked={pay === m} onChange={() => setPay(m)} className="sr-only" />
                      {m === "mp" ? t("payMp") : t("payTransfer")}
                    </label>
                  ))}
                </div>
              )}
              {!(methods.mp && methods.transfer) && <input type="hidden" name="pay" value={pay} />}
              {surcharge > 0 && (
                <p className="text-xs text-muted">{t("mpSurcharge", { fee: money(surcharge), total: money(deposit + surcharge) })}</p>
              )}
            </div>
          )}

          {detailsError && <p className="text-sm text-critical">{detailsError}</p>}

          <SubmitButton pendingLabel={t("booking")} className="w-full">
            {deposit > 0 ? (pay === "mp" ? t("bookAndPay", { amount: money(deposit + surcharge) }) : t("bookTransfer")) : t("book")}
          </SubmitButton>
          <p className="px-1 text-center text-xs text-muted">
            {staffId ? t("withPro", { name: staffName(staffId) ?? "" }) : chosenSlot.staffIds.length > 1 ? t("withAnyone") : t("withPro", { name: staffName(chosenSlot.staffIds[0]) ?? "" })}
          </p>
        </form>
      )}
    </div>
  );
}
