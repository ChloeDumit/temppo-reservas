/*
  January 2027: the first month of the single Temppo account. @temppo.beauty
  becomes @temppo.uy around 3 January and talks to all three audiences, so
  these posts go to the "beauty" brand (that account's id doesn't change with
  the username) and carry no collaborator: @temppo.uy would be inviting
  itself.

  Each post says who it is for in its first second: the audience's colour and
  a label in the top-left corner (TURNOS frambuesa, CLASES naranja, CANCHAS
  verde, all three for TEMPPO). Files are made after the plan is approved and
  attached in the console; until then each post is an idea with its brief.
*/
import type { PlanItem } from "./plan-noviembre";

const TAGS_TURNOS =
  "#agendaonline #turnosonline #manicura #uñasuruguay #barberia #barberiauruguay #pestañas #masajes #emprendedoresuruguay #montevideo";
const TAGS_CLASES =
  "#pilates #pilatesuruguay #yoga #entrenamientofuncional #estudiodepilates #reservasonline #montevideo #uruguay";
const TAGS_CANCHAS = "#padel #padeluruguay #futbol5 #canchas #clubdepadel #reservasonline #montevideo #canelones";
const TAGS_TODOS = "#reservasonline #agendaonline #emprendedoresuruguay #pymesuruguay #montevideo #uruguay";

const CTA = "Primer mes gratis, sin tarjeta 👉 link en la bio\n\nComentá AGENDA y te mando el link 💬";

const brief = (lines: string[]) => lines.join("\n");

export const PLAN_ENERO: PlanItem[] = [
  // ------------------------------------------------------------ semana 1: somos Temppo
  {
    title: "Carrusel · Ahora somos Temppo",
    kind: "CAROUSEL",
    date: "2027-01-04",
    time: "19:30",
    caption: `Temppo Beauty ahora es Temppo ✨\n\nEmpezamos con uñas y pestañas, y hoy nos usan también barberías, masajes, estudios de pilates y clubes de pádel. Un nombre para todos.\n\nSi ya usás Temppo, no tenés que hacer nada: tu link, tu agenda y tus clientes siguen igual.\n\n${CTA}\n\n${TAGS_TODOS}`,
    notes: brief([
      "PARA: todos · 5 placas, 1080×1350",
      "1. «Temppo Beauty ahora es Temppo» (logo nuevo, fondo verde tinta)",
      "2. «Porque no somos solo belleza»: íconos de uñas, barbería, masajes, kinesiología",
      "3. Las tres puertas en sus colores: Turnos · Clases · Canchas",
      "4. «¿Ya usás Temppo? No cambia nada. Tu link sigue andando.»",
      "5. «Primer mes gratis, sin tarjeta» + reservas.temppo.uy",
      "Fijala arriba del perfil.",
    ]),
  },
  {
    title: "Reel · Una reserva de punta a punta",
    kind: "REEL",
    date: "2027-01-06",
    time: "19:30",
    caption: `23:47. Vos ya estás durmiendo y alguien reserva 🌙\n\nElige el servicio, el horario, paga la seña y le llega la confirmación por WhatsApp. A la mañana lo ves en tu agenda.\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: turnos · 15–20 s",
      "GANCHO (0–2 s): portada «23:47 · Vos ya estás durmiendo.»",
      "2–12 s: la reserva desde el celular: servicio, profesional, día, hora, seña",
      "12–16 s: el WhatsApp de confirmación llegando",
      "16–20 s: la agenda a la mañana con la reserva nueva + cierre «Temppo · Primer mes gratis»",
      "Grabar de nuevo con la app nueva (los clips del kit tienen la marca vieja).",
    ]),
  },
  {
    title: "Reel · Pádel de noche, cancha llena",
    kind: "REEL",
    date: "2027-01-08",
    time: "19:30",
    caption: `Martes de enero, 21:00: la hora que todos quieren 🎾\n\nCon Temppo los jugadores ven qué canchas quedan libres, reservan desde tu link y pagan la seña al reservar. El precio de la noche se calcula solo.\n\nVos no atendés el teléfono.\n\n${CTA}\n\n${TAGS_CANCHAS}`,
    notes: brief([
      "PARA: canchas · 12–15 s",
      "GANCHO: «¿Tu cancha de las 21 está reservada… o vacía?» sobre una cancha de noche",
      "Después: grilla cancha por cancha, el precio de la franja nocturna, reserva con seña",
      "Cierre en verde: «Temppo · canchas»",
      "Base: demo/temppo-canchas.mp4, con el cierre nuevo.",
    ]),
  },
  {
    title: "Carrusel · Marzo se llena en enero",
    kind: "CAROUSEL",
    date: "2027-01-10",
    time: "19:30",
    caption: `Marzo se llena en enero 📅\n\nLos estudios que abren las inscripciones ahora arrancan el año con la grilla completa. Con Temppo:\n\n1️⃣ Publicás tu grilla de marzo\n2️⃣ Vendés packs por adelantado\n3️⃣ Ofrecés una clase de prueba\n4️⃣ Si se llena, queda la lista de espera\n\n${CTA}\n\n${TAGS_CLASES}`,
    notes: brief([
      "PARA: clases · 6 placas, naranja",
      "1. «Marzo se llena en enero»",
      "2–5. Una placa por paso, cada una con la pantalla real (grilla, packs, clase de prueba, lista de espera)",
      "6. «Abrí tus inscripciones hoy» + link",
    ]),
  },

  // ------------------------------------------------------------ semana 2: el problema
  {
    title: "Carrusel · Lo que te cuestan los que no vienen",
    kind: "CAROUSEL",
    date: "2027-01-11",
    time: "19:30",
    caption: `Hacé la cuenta 🧮\n\n4 clientes que no vienen por mes × $900 = $3.600 que no cobraste. En un año, $43.200.\n\nCon seña al reservar, el que cancela tarde o no viene ya te dejó algo. Y el horario se puede volver a ofrecer.\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: turnos · 5 placas, frambuesa",
      "1. «¿Cuánto te cuestan los que no vienen?»",
      "2. 4 × $900 = $3.600 por mes",
      "3. $43.200 por año",
      "4. «Con seña, el que no viene ya te dejó algo»",
      "5. «Hacé tu cuenta en la calculadora de la página» + link",
      "Los números son los de la calculadora de la landing.",
    ]),
  },
  {
    title: "Reel · Barbería: el sábado sin mensajes",
    kind: "REEL",
    date: "2027-01-13",
    time: "19:30",
    caption: `Sábado en la barbería: «¿tenés lugar hoy?», «¿y a las 5?», «¿y mañana?» 💈\n\nCon tu link, cada cliente ve los horarios libres de cada barbero y reserva solo. Vos cortás; la agenda se llena sola.\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: turnos (barberías) · 12–15 s",
      "GANCHO: pantalla de WhatsApp llenándose de «¿tenés lugar hoy?» (clip 10 del kit, con fondo nuevo)",
      "Corte a: reserva eligiendo barbero y hora",
      "Cierre: agenda del día por barbero, llena",
      "Si podés, una toma real de una barbería (manos, máquina) sin caras.",
    ]),
  },
  {
    title: "Reel · Se liberó un lugar en la clase",
    kind: "REEL",
    date: "2027-01-15",
    time: "19:30",
    caption: `Alguien cancela la clase de las 19. El primero de la lista de espera recibe el aviso, confirma, y la clase sale llena 🙌\n\nNo mandaste ni un mensaje.\n\n${CTA}\n\n${TAGS_CLASES}`,
    notes: brief([
      "PARA: clases · 10–12 s",
      "GANCHO: «Cancelaron a las 18:30. ¿Y ahora?»",
      "La notificación de lista de espera → el alumno confirma → la clase 12/12",
      "Cierre naranja.",
    ]),
  },
  {
    title: "Carrusel · Tu política de cancelación, para copiar",
    kind: "CAROUSEL",
    date: "2027-01-17",
    time: "19:30",
    caption: `Guardala para cuando la necesites 📌\n\nUna política de cancelación clara evita discusiones: tus clientes saben de antemano qué pasa con la seña si cancelan tarde o no vienen.\n\nTe dejamos dos versiones para copiar y pegar en tu bio, tu WhatsApp o tu página de reservas.\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: turnos · 4 placas, texto grande, para guardar",
      "1. «Tu política de cancelación, lista para copiar»",
      "2. Con devolución: «Podés cancelar hasta 24 h antes y te devolvemos la seña. Si cancelás después o no venís, la seña no se devuelve.»",
      "3. Con crédito: «Podés cancelar hasta 24 h antes y la seña te queda como crédito para tu próximo turno. Si cancelás después o no venís, la seña no se devuelve.»",
      "4. «En Temppo elegís las horas de aviso y si la seña se devuelve o queda como crédito. Después se aplica sola.»",
    ]),
  },

  // ------------------------------------------------------------ semana 3: clientes reales y producto
  {
    title: "Carrusel · Queen Nails, por dentro",
    kind: "CAROUSEL",
    date: "2027-01-18",
    time: "19:30",
    caption: `Queen Nails toma sus turnos con Temppo 💅\n\n«FRASE DE QUEEN NAILS»\n\nGracias por confiar en nosotros desde el principio 💛\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: turnos · en COLABORACIÓN con la cuenta de Queen Nails",
      "ANTES DE PROGRAMAR: pedirles el OK, una frase y 2–3 fotos de su local o trabajos. Reemplazar «FRASE DE QUEEN NAILS» por su frase textual. Si no llega a tiempo, cambiar de lugar con la del 24.",
      "1. Foto de su trabajo + logo",
      "2. Su frase, grande",
      "3. Su página de reservas en el celular",
      "4. «¿Querés tu agenda así?» + link",
    ]),
  },
  {
    title: "Reel · El precio cambia solo según la hora",
    kind: "REEL",
    date: "2027-01-20",
    time: "19:30",
    caption: `Más cara a la noche y los fines de semana, más barata a la tarde ⚡\n\nLo configurás una vez y cada reserva se cobra al precio de su franja. Sin tablas pegadas en la pared ni cuentas a mano.\n\n${CTA}\n\n${TAGS_CANCHAS}`,
    notes: brief([
      "PARA: canchas · 10–12 s",
      "GANCHO: «¿Cobrás lo mismo un martes a las 15 que un viernes a las 21?»",
      "Pantalla: configurar franjas → el jugador ve dos horarios con precios distintos",
      "Cierre verde.",
    ]),
  },
  {
    title: "Reel · Tu estudio en el celular",
    kind: "REEL",
    date: "2027-01-22",
    time: "19:30",
    caption: `Packs, cupos fijos y asistencia, en un solo lugar 🧘\n\nCada alumno reserva y su pack descuenta una clase. Los de horario fijo tienen su lugar guardado cada semana. Y la asistencia la marcan con el QR al entrar.\n\n${CTA}\n\n${TAGS_CLASES}`,
    notes: brief([
      "PARA: clases · 15 s",
      "GANCHO: «Esto era una planilla de Excel.»",
      "Tres pantallas, 4 s cada una: pack con clases restantes · cupos fijos de la semana · QR de asistencia",
      "Cierre naranja.",
    ]),
  },
  {
    title: "Carrusel · Fiorella, por dentro",
    kind: "CAROUSEL",
    date: "2027-01-24",
    time: "19:30",
    caption: `Así trabaja Fiorella con Temppo ✨\n\n«FRASE DE FIORELLA»\n\n¡Gracias por recomendarnos! 💛\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: turnos · en COLABORACIÓN con la cuenta de Fiorella",
      "ANTES DE PROGRAMAR: pedirle el OK, una frase y fotos. Reemplazar «FRASE DE FIORELLA» por su frase textual y ajustar los hashtags a su rubro.",
      "Mismas 4 placas que la de Queen Nails.",
    ]),
  },

  // ------------------------------------------------------------ semana 4: la oferta
  {
    title: "Carrusel · Cuánto sale Temppo",
    kind: "CAROUSEL",
    date: "2027-01-25",
    time: "19:30",
    caption: `Cuánto sale Temppo para negocios con turnos 👇\n\nIndependiente $490 · 1 profesional\nEquipo $890 · hasta 4, con WhatsApp automático\nSalón $1.590 · sin límite\n\nSeña en todos los planes. Precio de lanzamiento congelado 12 meses para los primeros 50 negocios.\n\n¿Clases o canchas? Mirá los precios en el link de la bio.\n\n${CTA}\n\n${TAGS_TODOS}`,
    notes: brief([
      "PARA: todos (precios de turnos) · 5 placas",
      "1. «¿Cuánto sale?»",
      "2–4. Un plan por placa, con lo que incluye (seña, profesionales, WhatsApp, ingresos por profesional)",
      "5. «Primer mes gratis con el plan Equipo completo» + link",
      "ANTES DE PROGRAMAR: confirmar que los precios y los lugares de lanzamiento siguen así.",
    ]),
  },
  {
    title: "Reel · Te la dejamos configurada",
    kind: "REEL",
    date: "2027-01-27",
    time: "19:30",
    caption: `¿No tenés tiempo de cargar todo? Te ayudamos 🙋\n\nMandanos tu lista de servicios, clases o canchas con sus precios y horarios, y te dejamos la agenda lista para compartir el link.\n\n${CTA}\n\n${TAGS_TODOS}`,
    notes: brief([
      "PARA: todos · 15 s, con tu voz en off (va A MANO)",
      "GANCHO: una foto de una lista de precios escrita a mano",
      "«Me mandás esto…» → la agenda cargada en la app → «…y te devuelvo esto.» → link de reservas funcionando",
      "Grabá la voz en Instagram: Reel → Audio → Voz en off.",
    ]),
    channel: "MANUAL",
  },
  {
    title: "Reel · Cada tantas visitas, un premio",
    kind: "REEL",
    date: "2027-01-29",
    time: "19:30",
    caption: `Tus clientes vuelven más cuando saben que les falta poco para el premio 🎁\n\nActivás la tarjeta de premios, elegís cada cuántas visitas y qué regalás. Cuentan solo las visitas que se hicieron: las faltas no suman.\n\nSirve para turnos, clases y canchas.\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: todos, con el ejemplo de turnos · 12 s",
      "GANCHO: «¿Y si tus clientes volvieran por un sello?»",
      "La tarjeta del cliente llenándose → «Le faltan pocos para su premio» → el festejo del premio",
      "Pantallas: rebrand/bold/tarjeta-premio-375.png como referencia.",
    ]),
  },
  {
    title: "Post · Febrero arranca con tu agenda abierta",
    kind: "POST",
    date: "2027-01-31",
    time: "19:30",
    caption: `Mañana es febrero 🗓️\n\nSi querés arrancar marzo con la agenda llena, el momento de abrir tu link es ahora: tus clientes reservan solos, pagan la seña y les llega el recordatorio.\n\nTurnos, clases o canchas. Elegís tu rubro al crear la cuenta.\n\n${CTA}\n\n${TAGS_TODOS}`,
    notes: brief([
      "PARA: todos · 1 placa con los tres colores",
      "«Tu negocio, reservado solo.» + las tres puertas + «Primer mes gratis, sin tarjeta»",
    ]),
  },
];
