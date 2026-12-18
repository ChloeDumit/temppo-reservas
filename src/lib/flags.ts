import "server-only";
import { cache } from "react";
import type { FlagMode, Studio } from "@/generated/prisma/client";
import { db } from "@/lib/db";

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
  mixed: {
    label: "Turnos y clases juntos",
    description: "Un negocio ofrece turnos y clases con una sola agenda, un solo link y un solo login; quien hace las dos cosas no puede tener un turno a la hora de su clase. En construcción: dejalo en Nadie o en Elegidos para probar.",
    default: "OFF",
    requestable: false,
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

export function onWithMode(mode: FlagMode, studio: Pick<Studio, "extras">, key: FlagKey) {
  return mode === "ALL" || (mode === "SOME" && studio.extras.includes(key));
}

/** Whether a business has this feature right now. */
export async function isOn(studio: Pick<Studio, "extras">, key: FlagKey) {
  return onWithMode((await flagModes())[key], studio, key);
}

/** The Prisma filter for the businesses that have it (for lists such as the sitemap). */
export async function studiosWith(key: FlagKey) {
  const mode = (await flagModes())[key];
  return mode === "ALL" ? {} : mode === "SOME" ? { extras: { has: key } } : { id: { in: [] as string[] } };
}
