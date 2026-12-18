/*
  Real businesses that use Temppo, for the landing's social proof. Only
  with their written OK for the name, photo or logo, quote and link
  (docs/rebrand-temppo.md §10). A null quote shows a visible placeholder in
  development and hides the card in production, so nothing invented ever
  goes live.
*/
export type Testimonial = {
  business: string;
  /** e.g. "Uñas · Montevideo". Null until confirmed with them. */
  rubro: string | null;
  quote: string | null;
  person: string | null;
  /** Their booking page slug, for "Ver su página". */
  slug: string | null;
};

export const TESTIMONIALS: Testimonial[] = [
  { business: "Fiorella", rubro: null, quote: null, person: null, slug: null },
  { business: "Queen Nails", rubro: null, quote: null, person: null, slug: null },
];
