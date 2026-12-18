import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { VerticalLanding } from "@/components/landing/vertical";

export const revalidate = 3600;

export const metadata: Metadata = { title: "Reservas de clases para estudios" };

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <VerticalLanding kind="clases" />;
}
