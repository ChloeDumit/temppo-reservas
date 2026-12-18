/** All money is integer cents. These helpers are the only place that changes. */

/*
  "$ 9.600", the way it is written in Uruguay, everywhere in the app:
  - Spanish without a region reads as Uruguayan Spanish, which puts the sign
    first ("es" alone writes "9.600 $").
  - Thousands are always grouped: Spanish rules skip the dot below 10.000,
    which had "9600" next to "24.000" on the same screen.
  - A peso shows as "$" rather than "UYU"; the dollar keeps "US$" in Spanish
    so the two are never confused.
*/
const PESOS = new Set(["UYU", "ARS", "CLP", "MXN", "COP"]);

export function formatMoney(cents: number, currency: string, locale: string) {
  const tag = locale === "es" ? "es-UY" : locale;
  return new Intl.NumberFormat(tag, {
    style: "currency",
    currency,
    currencyDisplay: PESOS.has(currency) ? "narrowSymbol" : "symbol",
    useGrouping: "always",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

/** Parses user input ("1.500,50" or "1500.5") into cents. Returns null if unusable. */
export function parseMoneyToCents(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let normalized = trimmed.replace(/[^\d.,-]/g, "");
  const lastComma = normalized.lastIndexOf(",");
  const lastDot = normalized.lastIndexOf(".");

  if (lastComma > -1 && lastDot > -1) {
    // Whichever separator comes last is the decimal one.
    normalized =
      lastComma > lastDot
        ? normalized.replace(/\./g, "").replace(",", ".")
        : normalized.replace(/,/g, "");
  } else if (lastComma > -1) {
    // A lone comma is decimal unless it looks like a thousands group (1,500).
    normalized =
      normalized.length - lastComma === 4
        ? normalized.replace(",", "")
        : normalized.replace(",", ".");
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}
