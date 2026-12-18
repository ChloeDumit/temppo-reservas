import { setRequestLocale } from "next-intl/server";
import { getBrand } from "@/lib/brand/server";
import { HubLanding } from "@/components/landing/hub";
import { TurnosLanding } from "@/components/landing/turnos";

/*
  Prices are read rather than written in the landings, so changing one in
  the platform console changes the page too. Hourly is far more often than a
  price moves and keeps the most-visited page off the database on every hit.
*/
export const revalidate = 3600;

/**
 * Temppo's front door. On reservas.temppo.uy, the hub with its three ways
 * in; on beauty.temppo.uy (until it redirects), straight to the turnos page
 * its visitors came for.
 */
export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const brand = await getBrand();
  return brand.key === "beauty" ? <TurnosLanding /> : <HubLanding />;
}
