/**
 * The products sold from this codebase. Each brand is its own domain, name,
 * palette and sender, and decides which vertical a studio signs up to.
 *
 * Plain data with no server imports, so client components can read it too.
 * Both run on the same deployment and are both sold as "Temppo": the temppo
 * key at reservas.temppo.uy, the beauty key (appointment businesses) at
 * beauty.temppo.uy. Both hosts stay: businesses already share links on both.
 * The environment can override domains (previews) without a code change.
 */

export type BrandKey = "temppo" | "beauty";
export type BrandVertical = "CLASSES" | "APPOINTMENTS";

export type Brand = {
  key: BrandKey;
  name: string;
  shortName: string;
  /** Hostnames that serve this brand. The first is canonical. */
  domains: string[];
  vertical: BrandVertical;
  accent: string;
  themeColor: string;
  background: string;
  emailFrom: string;
  description: string;
  /** Where this brand's icon set lives under public/. */
  iconBase: string;
};

function list(value: string | undefined) {
  return (value ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * One name for everything we sell. The two keys stay because they still
 * decide real things (which host a studio's links use, which price list it
 * is on), but businesses and their clients only ever see "Temppo".
 */
const NAME = "Temppo";

/** The sender: "Temppo" over whatever address is verified for sending. */
function sender() {
  const address = /<([^>]+)>/.exec(process.env.EMAIL_FROM ?? "")?.[1] ?? process.env.EMAIL_FROM;
  return `${NAME} <${address || "no-reply@reservas.temppo.uy"}>`;
}

/**
 * Each rubro's colour, as on the landings: raspberry for turnos, orange for
 * clases, green for canchas. A new studio starts with its rubro's colour and
 * can change it in Ajustes; studios that exist keep the colour they have.
 */
export const RUBRO_ACCENT: Record<"APPOINTMENTS" | "CLASSES" | "VENUES", string> = {
  APPOINTMENTS: "#B8325E",
  CLASSES: "#BD5512",
  VENUES: "#2F7F6A",
};

const INK = "#17302F";
const PAPER = "#F9F7F1";

export const BRANDS: Record<BrandKey, Brand> = {
  temppo: {
    key: "temppo",
    name: NAME,
    shortName: NAME,
    domains: list(process.env.NEXT_PUBLIC_TEMPPO_DOMAINS || "reservas.temppo.uy"),
    vertical: "CLASSES",
    accent: RUBRO_ACCENT.CLASSES,
    themeColor: INK,
    background: PAPER,
    emailFrom: sender(),
    description:
      "Reservas y agenda online para estudios de clases y canchas: packs, cupos fijos, " +
      "lista de espera, señas y control de asistencia.",
    iconBase: "",
  },
  beauty: {
    key: "beauty",
    name: NAME,
    shortName: NAME,
    domains: list(process.env.NEXT_PUBLIC_BEAUTY_DOMAINS || "beauty.temppo.uy"),
    vertical: "APPOINTMENTS",
    accent: RUBRO_ACCENT.APPOINTMENTS,
    themeColor: INK,
    background: PAPER,
    emailFrom: sender(),
    description:
      "Agenda online para negocios con turnos: reservas 24 horas, señas con Mercado Pago, " +
      "recordatorios y la ficha de cada cliente.",
    iconBase: "/beauty",
  },
};

export const DEFAULT_BRAND: BrandKey = "temppo";

export function isBrandKey(value: unknown): value is BrandKey {
  return value === "temppo" || value === "beauty";
}

/** A stored studio.brand, tolerating rows written before brands existed. */
export function brandByKey(key: string | null | undefined): Brand {
  return BRANDS[isBrandKey(key) ? key : DEFAULT_BRAND];
}

/** Which brand a hostname belongs to. Unknown hosts get the default. */
export function brandForHost(host: string | null | undefined): Brand {
  const hostname = (host ?? "").toLowerCase().split(":")[0];
  for (const brand of Object.values(BRANDS)) {
    if (brand.domains.some((d) => hostname === d || hostname.endsWith("." + d))) return brand;
  }
  return BRANDS[DEFAULT_BRAND];
}
