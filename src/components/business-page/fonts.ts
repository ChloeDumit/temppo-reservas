import { Fraunces } from "next/font/google";

/** "Elegante" headings on a business's public page. Loaded only where a page uses it. */
export const elegant = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-elegant",
  display: "swap",
});
