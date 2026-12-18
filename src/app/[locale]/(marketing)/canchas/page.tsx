import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { ClassicLanding } from "@/components/landing/classic";

export const revalidate = 3600;

export const metadata: Metadata = { title: "Reservas de canchas y espacios" };

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ClassicLanding registerQuery="?tipo=canchas" />;
}
