import "server-only";
import { cache } from "react";
import type { FlagMode, Studio } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { coursesIncluded } from "@/lib/brand/pricing";

/*
  Feature flags. Each feature is either off for everyone, on only for the
  businesses chosen in the console (their Studio.extras), or on for everyone.
  The mode lives in FeatureFlag; a feature with no row uses its default here,
  so adding a flag needs no data migration and keeps today's behaviour.

  To add one: an entry here, then `await isOn(studio, "key")` where it shows.
*/
export const FLAGS = {
  seo: {
    label: "Tu página en Google",
    description: "Página pública lista para Google: zona, horarios, precios, datos estructurados y sitemap. Extra pago.",
    default: "SOME",
    /** Owners can ask for it from Ajustes. */
    requestable: true,
  },
  courses: {
    label: "Cursos",
    description: "Un negocio de turnos arma cursos con fechas fijas, cupo y precio; la gente se anota con seña desde su link. Extra pago.",
    default: "SOME",
    requestable: true,
  },
  page_styles: {
    label: "Estilos de la página",
    description: "Cada negocio elige estilo, letra, fotos y secciones de su página pública. Sin elegir nada, queda como siempre.",
    default: "ALL",
    requestable: false,
  },
  loyalty: {
    label: "Tarjeta de asistencias",
    description: "Sellos por visita y premio, con la regla en Ajustes.",
    default: "ALL",
    requestable: false,
  },
} as const satisfies Record<string, { label: string; description: string; default: FlagMode; requestable: boolean }>;

export type FlagKey = keyof typeof FLAGS;
export const FLAG_KEYS = Object.keys(FLAGS) as FlagKey[];

export function isFlagKey(key: string): key is FlagKey {
  return key in FLAGS;
}

/** Every flag's mode, read once per request. */
export const flagModes = cache(async (): Promise<Record<FlagKey, FlagMode>> => {
  const rows = await db.featureFlag.findMany();
  const modes = Object.fromEntries(FLAG_KEYS.map((k) => [k, FLAGS[k].default])) as Record<FlagKey, FlagMode>;
  for (const row of rows) if (isFlagKey(row.key)) modes[row.key] = row.mode;
  return modes;
});

type FlagStudio = Pick<Studio, "extras"> & Partial<Pick<Studio, "plan" | "brand">>;

export function onWithMode(mode: FlagMode, studio: FlagStudio, key: FlagKey) {
  if (mode === "ALL") return true;
  if (mode !== "SOME") return false;
  if (studio.extras.includes(key)) return true;
  // Equipo and Salón include courses: no need to choose or buy them.
  return key === "courses" && studio.brand === "beauty" && coursesIncluded(studio.plan) !== 0;
}

/** Whether a business has this feature right now. */
export async function isOn(studio: FlagStudio, key: FlagKey) {
  return onWithMode((await flagModes())[key], studio, key);
}

/** The Prisma filter for the businesses that have it (for lists such as the sitemap). */
export async function studiosWith(key: FlagKey) {
  const mode = (await flagModes())[key];
  return mode === "ALL" ? {} : mode === "SOME" ? { extras: { has: key } } : { id: { in: [] as string[] } };
}
