import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { TurnosLanding } from "@/components/landing/turnos";

export const revalidate = 3600;

export const metadata: Metadata = { title: "Agenda online para negocios con turnos" };

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <TurnosLanding />;
}
