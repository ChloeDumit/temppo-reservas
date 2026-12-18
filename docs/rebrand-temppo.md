# Rebrand: one Temppo

Status: **plan for approval (Phase 1)**. Nothing in the code, prices, domains, Meta or the stores changes until you approve it.
Written 18 Dec 2026 from the code on `main` (commit `c2847c0`) and from meanotouy.com (home and /soluciones).
The memory notes on your Mac (`beauty-vertical.md`, `always-check-mobile.md`) were not reachable from here, so this plan is based on the code alone. The mobile rule from your brief (375 px, 320 px and desktop, no horizontal scroll, amounts on one line) applies to every phase below.

---

## 0. The decisions in one page

| # | Decision | Recommendation |
|---|---|---|
| 1 | Brand structure | **One brand, "Temppo"**, with one landing per audience: *negocios con turnos*, *estudios de clases*, *canchas y espacios*. No sub-brands ("Temppo Beauty", "TEMPPO Reservas") in anything a customer sees. |
| 2 | App domain | **`reservas.temppo.uy` becomes the only host.** It already carries the Mercado Pago OAuth callback, `APP_URL` and the class/venue studios. `beauty.temppo.uy` stays attached forever and **301-redirects pages**, while **`/api/*` keeps being served there**, so in-flight Mercado Pago webhooks and payment returns don't break. |
| 3 | Internal key | **Keep `Studio.brand = "beauty"`** in the database. It stops meaning "a different product" and only means "an appointments business on the appointments price list". No data migration, and existing studios don't need to do anything. |
| 4 | Copy | "clientas" becomes **"clientes"**, "estudio" becomes **"negocio"** on the appointment side, and staff agreement is neutral ("cada profesional", "por tu cuenta"). Client-facing WhatsApp texts and emails are already neutral. |
| 5 | WhatsApp | **No re-approval is needed for the rename.** None of the 8 approved template bodies says "Temppo Beauty". The **number's display name** probably does (the Ajustes copy says "Salen desde el número de Temppo Beauty"), so it needs a Meta display-name review, which doesn't stop sending. |
| 6 | Pricing | **Don't race Me Anoto to $300.** Keep $490 / $890 / $1.590, but **put automatic WhatsApp (150 a month) and the one-tap confirm into Independiente**. That costs us about $65 a month per studio, and it removes the one comparison we lose today. Defend the rest on the landing with deposits, the team and money features. |
| 7 | First features | 1) Daily cash card (S). 2) Confirm by WhatsApp (M, after the domain move, because the button URL fixes the domain inside the Meta template). 3) Loyalty card with an automatic coupon (M). 4) Business page gallery (S–M), with reviews later (L). |

---

## 1. Where we are today (what the code says)

- **Registry.** `src/lib/brand/registry.ts` defines two brands chosen by host. `temppo` is "TEMPPO Reservas", `reservas.temppo.uy`, coral `#E07A5F`, signs up CLASSES / VENUES / APPOINTMENTS. `beauty` is "Temppo Beauty" (env `NEXT_PUBLIC_BEAUTY_BRAND_NAME`), `beauty.temppo.uy`, pink `#B5536F`, always APPOINTMENTS, icons under `public/beauty/`.
- **What brand decides.** It decides the landing (`src/app/[locale]/page.tsx` calls `BeautyLanding` or the default), fonts (Cormorant/Jost for beauty, Fraunces/Fredoka/Karla for temppo), email sender, push icon, manifest, **price list** (`src/lib/brand/pricing.ts` for beauty, `PlanPrice` table plus `PLAN_PRICE_CENTS` 990/1.990/3.490 for temppo), and **who can log in on which host** (`(auth)/actions.ts`: "accountOnTemppo / accountOnBeauty").
- **Links in messages.** `appUrlFor(studio)` builds every outgoing link (emails, WhatsApp, payment back_urls, `notification_url`) on the studio's brand domain.
- **Sessions are per host** (DEPLOY.md). Support visits already use a one-use token to hop hosts (`src/lib/auth/support.ts`), which is the pattern we reuse for the move.
- **Inconsistency to fix in passing.** An appointments business that signs up on `reservas.temppo.uy` gets `brand: "temppo"`, the 990/1.990/3.490 price list and the "Turnos uno a uno" card on the class landing. After the relaunch there must be **one** appointments price list.
- **New studios copy the brand accent into `Studio.accentColor` at signup.** A new Temppo palette therefore **doesn't change any existing studio's booking page**, which is what we want for "zero action".
- **Slugs are globally unique** (`Studio.slug @unique`), and `/m/[token]` and magic-link tokens are global. Any host can serve any link.
- **Native shell.** `capacitor.config.ts` has `appId: "uy.temppo.reservas"`, `appName: "TEMPPO Reservas"`, loading `TEMPPO_APP_URL`. There is a single native app and no Beauty native app.

---

## 2. Naming and architecture

### 2.1 Structure

**One product, "Temppo"**, with three front doors that share the app, the login and the support:

| Landing | Path (proposal) | For | Vertical / price list |
|---|---|---|---|
| Home (hub) | `/` | Everyone: "Reservas y agenda para negocios que trabajan con turnos, clases o canchas", with three big doors | n/a |
| **Turnos** | `/turnos` | Uñas, peluquería, barbería, pestañas y cejas, masajes, estética, consultorios (kinesiología, nutrición, psicología) | APPOINTMENTS, `brand="beauty"` plans |
| Clases | `/clases` | Pilates, yoga, funcional, danza | CLASSES, `PlanPrice` plans |
| Canchas | `/canchas` | Pádel, fútbol 5, salones | VENUES, `PlanPrice` plans |

Each landing's "Probar gratis" links to `/register?rubro=turnos|clases|canchas`, which preselects the vertical. The register form already has the rubro choice for the temppo brand.

I considered and rejected **separate names per audience** ("Temppo Turnos", "Temppo Clases"). They bring back the split-trust problem in a smaller form. The audience goes in the headline, not in the name.

### 2.2 Domains

| Host | After the move |
|---|---|
| `reservas.temppo.uy` | **The only canonical host**: app, landings, every link we generate, the PWA and the native shell. "reservas" reads well for every audience and for end clients ("reservas.temppo.uy/b/uñas-de-lu"). |
| `beauty.temppo.uy` | Stays on the Netlify site **permanently**. Page requests get a **301 to the same path on reservas** (`/b/…`, `/m/…`, `/es/login`, all of them). **`/api/*` is not redirected**: Mercado Pago `notification_url`s and `back_urls` already issued with this host keep landing. Signed-in staff are handed over without logging in again (2.4). |
| `temppo.uy` (separate marketing site, not in this repo) | Becomes the brand home. Either it links its three doors to `reservas.temppo.uy/turnos` etc., or `/turnos`, `/clases` and `/canchas` on it 301 to the app's landings. **This is your decision, see the open questions**: I can't see that site's code. |

I also considered two alternatives:
- **`app.temppo.uy` as a neutral new host.** This would move *every* studio (classes too), the MP OAuth callback and the WhatsApp webhook. It's more risk for a name nobody sees. Rejected.
- **Serving the app at the `temppo.uy` apex.** This is the cleanest name, but it replaces the marketing site and moves every studio. It's a valid phase 2 later. The redirect layer below makes a later move cheap.

### 2.3 Links clients already shared: what happens to each

| Link | Today | After |
|---|---|---|
| `beauty.temppo.uy/b/[slug]` (Instagram bios, WhatsApp states) | booking page | 301 to `reservas.temppo.uy/b/[slug]`, same page. **Works forever**, because the alias is never removed. |
| `beauty.temppo.uy/m/[token]` (inside sent WhatsApps and emails) | manage appointment | 301, same token |
| `/r/[slug]`, `/t/[slug]` | rentals, trial lead (temppo host) | unchanged |
| Magic links, password resets, studio invitations already in inboxes | token on beauty host | 301 keeps the query string, and the token verifies on any host |
| MP payment `back_urls` / `notification_url` already created | beauty host | **served, not redirected** (`/api/*` excluded from the redirect; MP doesn't reliably follow 301 on POST) |
| WhatsApp webhook | `{APP_URL}/api/whatsapp/webhook` (reservas) | unchanged |
| MP OAuth callback | `reservas.temppo.uy/api/mercadopago/callback` | unchanged |

Implementation: the redirect lives in `src/middleware.ts` (pages only; its matcher already excludes `/api`), driven by a `LEGACY_HOSTS` list. `appUrlFor()` returns the canonical host for every studio, so new messages stop minting beauty links from day one.

### 2.4 Sessions, PWA and push on the old host

- **Session handoff.** On a beauty-host page request with a session cookie, instead of a bare 301, go through `/api/auth/handoff`. It reads the session, mints a one-use 2-minute token (the same mechanism as `SUPPORT_ENTRY`) and redirects to `reservas…/api/auth/handoff/enter?token=…`, which creates the session there. Result: **staff never see a login screen**.
- **Login filter.** `loginAction` and `magicLinkAction` stop filtering by `brand === host brand` (only one host now). The existing studio chooser (`/login/studio`) already covers one email with two businesses.
- **Installed PWA on beauty host.** An installed app's scope is its origin, so after the redirect it opens reservas inside an in-app browser bar. During the two weeks *before* the switch, a banner in standalone mode on the beauty host reads: "Temppo tiene casa nueva: instalá la app de nuevo para seguir recibiendo avisos" with the install steps (the `install-prompt.tsx` content we already have).
- **Web push.** Subscriptions belong to the old origin's service worker. After the move, the app asks for notifications again on the new origin (the push toggle already exists). Until then, email and WhatsApp still deliver.

### 2.5 Keep `beauty` as an internal key

Yes. It's the cheapest and safest option.
- `Studio.brand` keeps `"temppo" | "beauty"`. It now means **which price list and plan rules** apply (Independiente/Equipo/Salón vs Esencial/Estudio/Red). Name, domain, colours, sender and landing all come from one `TEMPPO` presentation object.
- In code, rename the concept, not the data: `BRANDS` becomes a single `BRAND` plus a `pricingFamily(studio)` helper that reads `studio.brand`. The 17 `brand.key === "beauty"` checks become `studio.vertical === "APPOINTMENTS"` or `pricingFamily === "appointments"` as each one requires (I'll go through each one).
- **New appointments sign-ups always get `brand="beauty"`**, wherever they come from. Existing temppo-brand APPOINTMENTS studios (if any; a one-line DB count tells us) **stay on their price list** until you decide. Billing UI is off (`BILLING_UI_ENABLED = false`), so nobody sees a change.
- Fonts and colours become one set (section 5). Existing studios keep their stored `accentColor`, so their booking pages look exactly the same.

### 2.6 Native app (Capacitor, `android/`, `ios/`)

- **Keep `appId: "uy.temppo.reservas"`** (bundle id / applicationId). Changing it means a new store listing and losing installs and reviews. Users never see it.
- Change **`appName` to "Temppo"** in `capacitor.config.ts`, `android/app/src/main/res/values/strings.xml` and `ios/App/App/Info.plist` (`CFBundleDisplayName`). New icons come from `npm run icons`.
- If the app is **published**, the store listing name, screenshots and description need a store update (you, section 10). If it isn't published yet, it ships as "Temppo" from the start.
- Remove the `NSAppTransportSecurity` block before any store submission (already noted in DEPLOY.md).

### 2.7 Email

- Sender: **`Temppo <hola@temppo.uy>`** once `temppo.uy` is verified in Resend (DEPLOY.md step 6). Until then, `Temppo <no-reply@reservas.temppo.uy>`.
- `email-template.ts` / `email.ts`: `productName` "TEMPPO Reservas" becomes "Temppo". The footer reads "Enviado con Temppo".
- The Netlify env vars `NEXT_PUBLIC_BEAUTY_BRAND_NAME`, `NEXT_PUBLIC_BEAUTY_BRAND_SHORT`, `BEAUTY_EMAIL_FROM` and `EMAIL_FROM` **override the code**. If they're set in Netlify they must be changed or removed there, **and `NEXT_PUBLIC_*` needs a rebuild** (DEPLOY.md: they're inlined at build).

---

## 3. Copy pass: inventory and rules

### 3.1 Rules

| Today | Becomes | Note |
|---|---|---|
| clienta / clientas | **cliente / clientes** | "tus clientes". In a sentence about one person, restructure: "quien reserva", "la persona". |
| la profesional, otras profesionales, cada una | **cada profesional, tu equipo, cada uno** | "profesional" is already neutral; the agreement around it isn't. |
| Si trabajás sola | **Si trabajás por tu cuenta** | |
| ¡Bienvenida! / ¡Lista para recibir reservas! | **¡Hola! / ¡Todo listo para recibir reservas!** | |
| dueña | **quien administra el negocio** (actions), **Dueño/a** in the admin console | |
| Profesionales ilimitadas | **Profesionales sin límite** | |
| estudio (appointments side) | **negocio** | Classes side keeps "estudio" (it's right for pilates). Strings shared by both verticals get a `…Beauty` / vertical variant (the `k()` pattern already exists) or a neutral word. |
| profesionales de belleza | **negocios que trabajan con turnos** | |
| Temppo Beauty / TEMPPO Reservas | **Temppo** | |
| English: she / her (37 in en.json) | **they / their**, or "the client" | |

Voice stays voseo, warm and short. Example hero: **"Tus clientes reservan solos. Vos atendés."**

### 3.2 Inventory (counts from `main`)

**App strings**
- `src/messages/es.json` (1.705 lines): **54** "clienta(s)", 10 "sola(s)" (some are about things, e.g. "se generan solas", which stay), 4 "cada una", 3 "Bienvenida", 1 "Dueña", 2 "TEMPPO Reservas"/"Temppo Beauty" (`common.appName`, `auth.accountOnTemppo/accountOnBeauty`, `settings.waStopHint`), about 20 "estudio" that are wrong for an appointments business (auth: `loginSubtitle`, `registerTitle`, `studioName`, `createStudio`, `chooseStudioTitle`, `accountInactive`; booking: `blocked`, `writeToStudio`, `depositFORFEITED`; `marketingBeauty.launchBadge` "los primeros 50 estudios"). Whole sections: `marketingBeauty` (replaced by the new landing), `tour` (beauty steps ~890–962), `settings` (wa*, mp*), `services`, `hours`, `agenda`, `clients`, `home`, `earnings`.
- `src/messages/en.json`: **37** she/her (`settings.removeMemberConfirm`, `memberHasAppointments`, `tour…`, `agenda.depositAnnounced`, `cancelByClient`, `clients.inviteBack`…), plus the same brand names.

**Hard-coded strings in TS/TSX (41 "clienta(s)")**
- `src/lib/brand/registry.ts`: names, description "profesionales de belleza… ficha de cada clienta"
- `src/app/manifest.ts`, `src/app/[locale]/layout.tsx`: titles and descriptions ("TEMPPO Reservas — cupos fijos…", "software de gestión para estudios")
- `src/app/[locale]/(auth)/actions.ts`: welcome email "ya está listo en TEMPPO Reservas"
- `src/app/[locale]/(app)/students/actions.ts`: "te dio de alta en TEMPPO Reservas"
- `src/app/[locale]/(app)/plan/page.tsx` and `plan/actions.ts` ("Solo la dueña del negocio…", ×3)
- `src/app/[locale]/(app)/coupons/page.tsx`, `coupons/actions.ts`, `coupons/coupon-form.tsx`
- `src/lib/appointments/cron.ts` (the "te toca volver" push: "clientas para invitar a volver")
- `src/lib/billing/beauty-server.ts` (monthly recap "avisos… a tus clientas")
- `src/lib/notifications/email.ts`, `email-template.ts`, `src/lib/billing/index.ts` (MP reason "TEMPPO Reservas — …")
- `src/app/[locale]/(public)/privacy/page.tsx`: "Clientas y clientes" ×5 becomes "Clientes", and the product names (`TEMPPO SAS` stays, since it's the legal entity)
- Platform console (only you see it, still worth doing): `(admin)/admin/page.tsx`, `users/page.tsx` ("dueña", "clienta"), `whatsapp/page.tsx`, `payments/page.tsx` ("Planes de Temppo Beauty"), `src/lib/admin/product.ts`
- `src/components/brand.tsx` (`BeautyWordmark`, the mascot with lashes), `src/components/landing/beauty.tsx` (replaced), `src/components/brand-footer.tsx`
- `src/lib/signup-source.ts` (pixel label only)

**Client-facing messages: already neutral, verified**
- `src/lib/notifications/whatsapp-templates.ts`: 8 templates, no gendered words, no brand name.
- `src/lib/appointments/whatsapp-text.ts`: confirmation, reminder and rebook texts are neutral.
- Only code comments say "she" (internal, left as is).

**Content and marketing in the repo**
- `src/lib/content/plan-noviembre.ts` (16 "clienta(s)", "Temppo Beauty" in captions): already published posts stay as they are; it's a history file. New plans are written neutral.
- `scripts/whatsapp-templates.ts`: example URLs `beauty.temppo.uy` become reservas (only Meta's sample values).
- `scripts/temppo-cards.mjs`, `scripts/demo-video.mjs`, `scripts/icons.mjs`, `marketing/video/*`: names and palettes.

**Tests to update with the copy**: `scripts/verify-brand.ts`, `verify-signup-kind.ts`, `verify-emails.ts`, `verify-whatsapp-notices.ts`, `scripts/e2e-beauty.mjs`.

---

## 4. WhatsApp Cloud API

**What's approved today** (`src/lib/notifications/whatsapp-templates.ts`): `appointment_booked`, `appointment_held_v2`, `appointment_confirmed`, `appointment_reminder`, `appointment_moved_v2`, `appointment_cancelled_v2`, `appointment_expired_v2`, `appointment_deposit_late`, all Utility, es (en optional).

- **Template bodies don't contain "Temppo Beauty"** or the domain. The business name goes in as `{{3}}` and the link as a variable. **The rename needs no re-approval.** After the domain move, the manage-link variable simply carries `reservas.temppo.uy/m/…`.
- **The display name of the sending number** is set in WhatsApp Manager, not in code. Our own copy ("Salen desde el número de Temppo Beauty") suggests it's "Temppo Beauty". Changing it to "Temppo" goes through Meta review (usually 1–3 days). **Sending continues during review** under the old name. Do it after the landing is live so the name matches what clients see. *You need to check the current name and request the change.*
- **WhatsApp Business profile** (photo, description, website): update the photo to the new logo and the website to reservas.temppo.uy. This is instant, with no review.
- **New template for the one-tap confirm** (section 7.2): a **new name** (`appointment_reminder_v3`) with buttons. It's submitted with `npm run wa:templates -- --create` **only after your OK**. The code keeps sending `appointment_reminder` until v3 reads APPROVED, so **reminders never stop**. The same `metaName` pattern already used for the v2 templates applies.
- **Pricing caveat.** Meta's pricing page I could read says utility templates and free-form replies inside the 24 h customer-service window are free. A third-party summary (Courier) says that from 1 Oct 2026 in-window utility and service messages are billed. **We check the current Meta rate card before building**. Either way, the design below doesn't need a paid reply.

---

## 5. Visual identity

**Keep the mascot and the lowercase "temppo" wordmark.** They're the company mark and match temppo.uy. That's equity we already have. **Drop** the beauty pink, the lash variant and the serif-and-pink look.

| | Proposal |
|---|---|
| Primary | **Tomate `#E8512F`**: warmer and louder than today's coral, clearly not plum or peach. Big buttons and blocks. For text on light backgrounds and small labels use **`#C23E1F`** (AA). White on `#E8512F` is only for large bold text; verify contrast in implementation. |
| Ink | **`#1B1715`** near-black. Bold headlines, dark sections. |
| Paper | **`#FFF7F0`** warm off-white, plus white cards. |
| Support | **Verde `#127A63`** for money and "confirmado", **Amarillo `#FFC83D`** for highlights and stickers (the "Nueva reserva" toast, the calculator result). |
| Headings | **Bricolage Grotesque** (Google Fonts, variable, heavy weights): bold, friendly, modern. |
| Body | **Inter** (or keep Karla); one sans for the whole app. |
| Wordmark | **Fredoka** "temppo" plus the mascot, as today. |

Studios keep their own accent on their booking page. The Temppo palette is the platform chrome, the landing and the default for new sign-ups.

### 5.1 The landing (`/turnos` first, same system for `/clases` and `/canchas`)

Mobile first, designed at 375 px and checked at 320 px.

1. **Hero with the product in it.** Headline "Tus clientes reservan solos. Vos atendés." Next to it (stacked below on mobile) **a phone showing the real agenda**, a **"Nueva reserva · Martina · Corte + barba · jue 17:30"** notification sliding in, and a WhatsApp reminder bubble with **[Confirmo] [Cambiar o cancelar]**. CTAs: "Probá gratis un mes" and "Hablemos por WhatsApp". Rubro chips (Uñas · Peluquería · Barbería · Pestañas · Masajes · Estética · Consultorios) swap the example service and photo, so a barber sees a barber.
2. **"Probalo vos": the real booking page, not a mock.** An iframe in a phone frame on `/b/demo` (a seeded demo business marked `isDemo`: bookings go through the real flow up to "reservado" and are wiped nightly, no WhatsApp or email sent). It's cheaper than building a fake, and it's always up to date.
3. **Calculator: "¿Cuánto te cuestan los turnos vacíos?"** Inputs: service price (default $900) and no-shows a week (default 1, slider). Output: "**$3.600 al mes que no cobrás**. Con seña, la que falta igual te paga. Temppo cuesta $490: se paga con **un turno**." It uses our own numbers and puts the deposit at the centre, which is where we win.
4. **Real clients.** **Fiorella** and **Queen Nails**: photo, quote, rubro and a "Ver su página" link to their live booking page. You need their written OK for name, logo, photo and quote. As more clients join, this becomes a logo strip ("Negocios que ya reservan con Temppo").
5. **What changes in your week** (the current pain block, shorter and neutral).
6. **Feature blocks with screenshots**, not icons: señas (MP or transfer), equipo y comisiones, ficha del cliente (alergias), te toca volver, sucursales, cupones.
7. **"Te la dejamos andando."** We set it up from your list or a photo of your notebook, and in Montevideo we can visit. *Only if you want to promise this; see open questions.*
8. **Pricing** (section 6) with "Todos los planes incluyen seña".
9. **FAQ** and a closing CTA.

---

## 6. Pricing and positioning against Me Anoto

### 6.1 What Me Anoto offers (from meanotouy.com and /soluciones, 18 Dec 2026)

- **$300 a month (US$8 outside Uruguay), everything included, first month free, no card, no contract.**
- Agenda with a booking link, WhatsApp reminder the day before with **"Confirmo / Necesito cambiarlo / Cancelo"**, seña at booking, team with services per person, **loyalty card** ("cada turno suma un sello solo", e.g. 5 visits = 20 % off), "caja del día", setup done for you, and in-person visits in Montevideo.
- Extras sold apart and quoted per case: AI assistant (extra monthly fee), website, due-date WhatsApp reminders, custom automations.
- **No Mercado Pago or other payment processor is mentioned** anywhere, so it's unclear how their seña is paid. **No named clients or testimonials** appear in the page text (the "Negocios que ya se anotan" section has no names in the HTML; it may be images).
- Theme colour plum `#5b2a4e`.

### 6.2 Side by side (monthly, UYU)

| | Me Anoto | Temppo Independiente | Temppo Equipo | Temppo Salón |
|---|---|---|---|---|
| Price (launch / regular) | 300 | **490** / 790 | **890** / 1.390 | **1.590** / 2.490 |
| Professionals | team (no limit stated) | 1 | up to 4 | no limit |
| Per professional at full use | 300 ÷ n | 490 | **223** (4) | — |
| Automatic WhatsApp | ✓ | ✗ (packs of 200 for $190) | 500 a month | 800 a month |
| Confirm from the reminder | ✓ | ✗ | ✗ | ✗ |
| Seña with **Mercado Pago into the business's own account**, or transfer with a code | not stated | ✓ | ✓ | ✓ |
| Add-ons that add time and price | not stated | ✓ | ✓ | ✓ |
| Client file with allergies and formulas | not stated | ✓ | ✓ | ✓ |
| Earnings per professional with the business's share per service | not stated | — | ✓ | ✓ |
| Sucursales | not stated | 1 | 1 | several |
| Coupons | not stated | ✓ | ✓ | ✓ |
| Loyalty card | ✓ | ✗ | ✗ | ✗ |
| Caja del día | ✓ | ✗ (month income only) | ✗ | ✗ |

**Where we lose today:** a solo nail artist sees $490 **without** automatic WhatsApp next to $300 **with** reminders and one-tap confirm. That's the comparison that sinks us, and it's the most common buyer.

**Where we win:** money (seña into your own MP, comisiones per professional), teams and multi-location, the client file, add-ons. That's what salons and barbershops with chairs care about.

### 6.3 What automatic WhatsApp actually costs us

Meta charges about US$0.011 per utility message to Uruguay (our own figure in `pricing.ts`), which is about **$0,45** at roughly 40 UYU/USD (check the day's rate).
A busy solo: 100 appointments a month × 2 messages (booked plus reminder) = 200 messages, about US$2.2, about **$90 a month**. A typical solo (60 appointments) is about $55.
So **150 messages included in Independiente costs us at most about $65 a month per studio**, and less for most.

### 6.4 Recommendation (no price changes without your approval)

1. **Keep the prices.** Halving them to meet $300 halves revenue per customer, and we still wouldn't be "cheaper" in the buyer's head. Me Anoto owns "cheap"; we take "the one that charges the seña for you".
2. **Make Independiente match the headline feature**: **150 automatic WhatsApp a month and the one-tap confirm included**, with the 200-for-$190 pack on top. Cost to us about $65, which keeps about $425 of the $490.
3. **Say the price in the buyer's unit**: "$490 al mes: **menos que un turno**" and "**$16 por día**". Together with the calculator, one no-show avoided pays for the month.
4. **"Seña en todos los planes"** as the first line of every plan card. It's our strongest point and Me Anoto doesn't show how theirs is paid.
5. **Launch offer extended to the relaunch**: "precio de lanzamiento congelado 12 meses para los primeros 50 negocios" (the same `LAUNCH_SPOTS` / `LAUNCH_LOCK_MONTHS`), so the relaunch has urgency without a discount war.
6. **Unify the appointments price list.** Every appointments business, from any landing, is on Independiente/Equipo/Salón. Retire the "Turnos uno a uno" column from the class pricing (990/1.990/3.490 stays for classes and canchas).
7. Optional, later: annual payment at 10 months for 12 (already offered on the classes side).

If you want a direct answer to $300 anyway, the least harmful option is an **"Agenda" plan at $350**: 1 professional, booking link, email reminders and 50 WhatsApp, **no seña online**. It anchors Independiente as "the one with seña". I don't recommend it for the relaunch, because it adds a choice and sells our worst version.

---

## 7. Feature gaps, ranked by value and effort

| Rank | Feature | Value | Effort | Why this order |
|---|---|---|---|---|
| 1 | **Daily cash card** on the home | High, used every day | **S** (0.5–1 day) | The home already has movable widgets (`home.*` customize). Today: appointments done × price paid (with add-ons and coupons, as `earnings` already computes) plus señas received, split by method. If we also want "cómo pagó el resto" (efectivo/transfer/MP) at "Vino", that's +1 day. |
| 2 | **Confirm or change from the WhatsApp reminder** | Very high (no-shows, matches Me Anoto's headline) | **M** (2–3 days) | New `appointment_reminder_v3`: **quick reply "Confirmo"** plus a **URL button "Cambiar o cancelar"** to `https://reservas.temppo.uy/m/{{1}}`. Cancelling goes through the manage page, which already applies the seña policy, so nobody cancels by accident or dodges the late-cancel rule. The webhook already reads `button.text`. The quick-reply payload carries the appointment id, marks it confirmed-by-client, and the agenda shows a ✓. **No reply message is sent back**, so there's no extra cost whatever Meta's in-window rule is. **Do it after the domain move**: the URL button's domain is fixed inside the template. |
| 3 | **Loyalty stamp card** with an automatic coupon | Medium-high (retention, "te toca volver" complement) | **M** (2–3 days) | Settings: N visits and the prize (% off, optionally limited to services). Stamps are COMPLETED appointments per client. On reaching N, create a **single-use coupon bound to that client** (Coupon needs `clientId` and `usedAt`, a migration). Show the card on the manage page `/m/…` and in the client file. Announce by email, not WhatsApp (a prize message reads as Marketing to Meta, which is dearer). |
| 4 | **Business page: photo gallery** | Medium (trust, Instagram-less businesses) | **S–M** (1–2 days) | Upload to Netlify Blobs like `staff-photo`, up to 12 photos, shown on `/b/[slug]`. |
| 5 | **Reviews** | Medium, compounding | **L** (4–5 days) | Request after "Vino" by email, a 1–5 rating plus text, moderation by the business (hide, not edit), and display with count and average. Worth it, but after the relaunch. |

Not now: the AI assistant, websites and custom automations (Me Anoto's "Soluciones"). They're services, not product.

---

## 8. Marketing assets to redo

| Asset | Where | Action |
|---|---|---|
| Logos `logo-temppo-beauty.png`, `-blanco.png` | `marketing/kit-reels/imagenes/` | New "temppo" lockup in the new palette (positive, negative, square avatar). Old files go to `marketing/_archivo/`, **not deleted** without your OK. |
| App and PWA icons | `public/`, `public/beauty/` | `npm run icons` with the new palette. `public/beauty/*` is kept until the old host is fully retired (installed PWAs still request it). |
| Mascot variants | `marketing/mascot/` | Keep the base mascot, retire the lash/nail-polish variant from new material. |
| 28 reels `temppo-beauty-*.mp4` | `marketing/video/out/` | Re-render from `marketing/video/*.mjs` with the new name, palette and neutral copy. Add **barber and massage versions** of the strongest three ("tenés lugar", "mientras dormís", "seña"). |
| Reel texts | `marketing/kit-reels/textos.md` | Neutral rewrite. |
| Instagram profile kit | `marketing/instagram/perfil/` | New avatar and highlights covers. |
| Instagram account | @temppobeauty | **Your decision**: rename to e.g. **@temppo.turnos** (keeps followers; old @ links break) or fold into **@temppo.uy**. The account id doesn't change, so `INSTAGRAM_USER_ID_BEAUTY` keeps working. |
| Meta pixel "Temppo Beauty Web" | Events Manager | Rename only; the id doesn't change. |
| Landing videos | `public/temppo-*-web.mp4` | New hero loop of the real app. |
| Content plans | `src/lib/content/plan-*.ts` | New relaunch plan (announcement, "ahora también para barberías", testimonials). Published posts stay. |

---

## 9. Rollout order (nothing broken in between)

Each phase is its own commit (or PR), verified with `npx tsc --noEmit -p .`, the relevant `verify:*` scripts and the browser at 375, 320 and desktop.

| Phase | What | Visible to customers? | Effort |
|---|---|---|---|
| **A. Neutral copy** | Section 3 rules over es/en.json, TS strings, privacy, admin. Names untouched. | Wording only | 1.5 days |
| **B. Daily cash card** | Section 7, rank 1 | Studios | 0.5–1 day |
| **C. One presentation brand** | Registry to one `TEMPPO` presentation plus `pricingFamily`; "Temppo" everywhere; new palette, fonts and icons; emails; manifest; native `appName`. **Both hosts still serve, no redirect yet.** Appointments sign-ups on any host get the appointments price list. | Name and look | 2–3 days |
| **D. New landings** | `/`, `/turnos`, `/clases`, `/canchas`; demo business; calculator; testimonials; pricing per your decision on 6.4. Old beauty landing replaced. | Prospects | 4–5 days |
| **E. One domain** | `appUrlFor` to canonical; login filter removed; session handoff; PWA reinstall banner **2 weeks before**; then the 301 for pages on the beauty host (`/api` excluded). | Staff (one tap), clients (invisible) | 2–3 days + 2 weeks of banner |
| **F. You, at Meta** | Display name "Temppo", business profile photo and website | Clients' WhatsApp | Meta review 1–3 days |
| **G. Confirm by WhatsApp** | `appointment_reminder_v3` submitted **after your OK**; switch when APPROVED | Clients | 2–3 days + Meta review |
| **H. Loyalty card**, then **I. Gallery**, then **J. Reviews** | Section 7 | Both | 2–3, 1–2, 4–5 days |
| **K. Marketing** | Section 8, in parallel from C onwards | Instagram | Your time plus re-renders |

**Total to relaunch (A to G): about 13–17 working days**, plus Meta review times and the two-week banner window. H to J add about 8–10 days.

---

## 10. What I need you to do (outside the code)

1. **Approve or adjust** the decisions in section 0, especially the domain (2.2) and pricing (6.4).
2. **Netlify.** Tell me whether `NEXT_PUBLIC_BEAUTY_BRAND_NAME`, `NEXT_PUBLIC_BEAUTY_DOMAINS`, `BEAUTY_EMAIL_FROM` and `EMAIL_FROM` are set. I'll tell you the new values at phase C; you change them and trigger a rebuild. Keep `beauty.temppo.uy` as a domain alias **forever**.
3. **DNS.** None required for the recommended setup. Only if you choose the `temppo.uy` redirects (2.2), on the marketing site.
4. **Resend.** Verify `temppo.uy` if you want `hola@temppo.uy` as the sender.
5. **Meta.**
   - Check the number's display name and request "Temppo" (phase F).
   - Update the WhatsApp business profile.
   - OK the submission of `appointment_reminder_v3` (phase G).
   - Rename the pixel.
   - Decide the @temppobeauty handle.
6. **Mercado Pago.**
   - In *Tus integraciones*, rename the application shown on the "Conectar Mercado Pago" consent screen (if it says Temppo Beauty).
   - Check the statement descriptor on platform charges.
   - The OAuth callback URL stays the same.
7. **App stores.** Tell me whether the native app is published. If it is: listing name "Temppo", new icon and screenshots, via a normal update (the bundle id stays).
8. **Testimonials.** Get written OK from **Fiorella** and **Queen Nails** for name, logo or photo, quote and a link to their page.
9. **Studios.** An optional heads-up message, which I can draft: "Temppo Beauty ahora es Temppo: no tenés que hacer nada, tus links siguen andando". Nothing is sent without you.

---

## 11. Risks and how the plan handles them

| Risk | Mitigation |
|---|---|
| Shared links in bios break | The beauty host stays forever with 301 on the same path; slugs and tokens are global. |
| MP webhooks or payment returns for bookings made before the switch get lost | `/api/*` on the old host is served, not redirected. |
| Staff logged out on the switch | One-use session handoff (the existing support-entry pattern). |
| Installed PWA and push on the old origin | Two-week in-app reinstall banner; email and WhatsApp still deliver meanwhile. |
| Automatic reminders stop during the WhatsApp change | The rename needs no template change; v3 runs alongside v2 until APPROVED; display-name review doesn't stop sending. |
| Meta recategorises the confirm template as Marketing | Neutral wording, no promo words (`PROMOTIONAL_WORDS` check); if it happens, a new name, as with the v2 templates. |
| Env vars in Netlify silently override the new names | Called out in phase C, with a rebuild. |
| Existing studios' look changes | Their stored `accentColor` and logo are untouched. |
| An email with accounts on both old brands | Single host plus the existing studio chooser. |
| Losing beauty-specific SEO and ads | The 301 passes it on; update ad destinations to `/turnos` at phase D. |
| Price perception against $300 | Section 6: include WhatsApp in Independiente, calculator, "menos que un turno". |
| Classes customers confused by the new look | The `/clases` landing keeps their wording ("estudio", "alumnos"); only the name and palette change. |

## 12. Open questions for you

1. Domain: OK with **reservas.temppo.uy** as the single host, or do you prefer moving the app to **temppo.uy** now?
2. What runs on **temppo.uy** today, and who controls it? Should its pages link or redirect to the new landings?
3. Pricing: approve **150 WhatsApp plus confirm included in Independiente** (cost about $65 a month per studio)? Any change to the launch-offer wording?
4. Do you want to promise **in-person setup in Montevideo** on the landing?
5. Is the native app **published** in either store?
6. @temppobeauty: rename it or fold it into @temppo.uy?
