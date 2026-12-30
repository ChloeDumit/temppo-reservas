/*
  18 December 2026 – 20 January 2027: the first month of the single Temppo
  account, @temppouy (the old @temppo.beauty, renamed). Turnos, clases and
  canchas take turns, so no audience goes a week without a post. Launch night
  has three: the opener at 21:00, then a presentation of clases (21:45) and
  of canchas y espacios (22:30).

  They go to the "beauty" brand: that account's id doesn't change with the
  username. No collaborator: the plan sets an empty list.

  Each post says who it is for in its first second: the audience's colour and
  a label in the top-left corner (TURNOS frambuesa, CLASES naranja, CANCHAS
  verde, TEMPPO for all three).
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

  {
    title: "Carrusel · Ahora somos Temppo",
    kind: "CAROUSEL",
    date: "2026-12-18",
    time: "21:00",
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
    title: "Carrusel · Temppo para clases",
    kind: "CAROUSEL",
    date: "2026-12-18",
    time: "21:45",
    caption: `¿Tenés un estudio de pilates, yoga, funcional o danza? Temppo también es para vos 🧘\n\nTus alumnos reservan su lugar desde tu link y usan su pack. Si la clase se llena quedan en lista de espera, y los de horario fijo tienen su lugar guardado cada semana.\n\nAl crear tu cuenta elegí «Clases y cursos».\n\n${CTA}\n\n${TAGS_CLASES}`,
    notes: brief([
      "PARA: clases · 5 placas, naranja · presentación, sale la noche del lanzamiento",
      "1. «Cada lugar de tu clase, reservado y pago.»",
      "2. La grilla del día en el celular: lugares libres, Reservar, Llena + lista de espera",
      "3. Packs · cupos fijos · lista de espera · QR · clase de prueba",
      "4. Mercado Pago o transferencia, sin comisión por reserva",
      "5. «Menos mensajes. Más clases llenas.» + elegí Clases y cursos",
      "Sin precios: van en su propio carrusel.",
    ]),
  },
  {
    title: "Carrusel · Temppo para canchas y espacios",
    kind: "CAROUSEL",
    date: "2026-12-18",
    time: "22:30",
    caption: `¿Tenés canchas de pádel, fútbol 5 o un salón que alquilás por hora? Temppo también es para vos 🎾\n\nLos jugadores ven qué horarios quedan libres y reservan desde tu link. El precio de la noche y del fin de semana se calcula solo, y la seña entra al reservar.\n\nAl crear tu cuenta elegí «Espacios por hora».\n\n${CTA}\n\n${TAGS_CANCHAS}`,
    notes: brief([
      "PARA: canchas y espacios · 5 placas, verde · presentación, sale la noche del lanzamiento",
      "1. «Cada hora de tu cancha, reservada y señada.»",
      "2. La pantalla real de horarios: $ 800 de tarde, $ 1.200 de noche",
      "3. Precio por franja · seña · turnos fijos · agenda y ocupación · salones",
      "4. «Pagás lo mismo con 10 reservas que con 300.»",
      "5. «Vos no atendés el teléfono.» + elegí Espacios por hora",
      "Sin precios: van en su propio carrusel.",
    ]),
  },
  {
    title: "Carrusel · Temppo para turnos",
    kind: "CAROUSEL",
    date: "2026-12-18",
    time: "23:15",
    caption: `¿Trabajás con turnos? Uñas, pelo, barbería, pestañas, masajes: Temppo es para vos 💅\n\nTus clientes reservan desde tu link, eligen con quién y pagan la seña. Les llega la confirmación y el recordatorio por WhatsApp, y cada profesional ve su día.\n\nAl crear tu cuenta elegí «Turnos uno a uno».\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: turnos · 5 placas, frambuesa · presentación, para fijar en el perfil junto con las de clases y canchas",
      "1. «Cada turno con su seña y en tu agenda.»",
      "2. La pantalla real de horarios de Lu Nails Studio",
      "3. Seña · agenda por profesional · adicionales · ficha · «Te toca volver»",
      "4. WhatsApp automático: confirmación y recordatorio",
      "5. «Vos atendés. La agenda se llena sola.» + elegí Turnos uno a uno",
    ]),
  },
  {
    title: "Carrusel · Lo que te cuestan los que no vienen",
    kind: "CAROUSEL",
    date: "2026-12-20",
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
    title: "Carrusel · El equipo de los martes",
    kind: "CAROUSEL",
    date: "2026-12-21",
    time: "19:30",
    caption: `El equipo que juega todos los martes a las 21 ya no te tiene que escribir cada semana ⚽\n\nCargás el turno fijo una vez desde la agenda y queda reservado todas las semanas. Si una semana la cancha ya está ocupada, la saltea. Y si dejan de venir, cancelás ese y los siguientes de una.\n\nAdemás ves cuánto se usa cada cancha y cuáles son los horarios más pedidos.\n\n${CTA}\n\n${TAGS_CANCHAS}`,
    notes: brief([
      "PARA: canchas y espacios · 5 placas, verde",
      "1. «El equipo de los martes»",
      "2. El turno fijo: Cancha 2 · martes 21:00 · todas las semanas",
      "3. «Si una semana está ocupada, la saltea» · «Cancelar este y los siguientes»",
      "4. Ocupación por cancha y horarios más pedidos",
      "5. Cierre verde",
      "Archivos: marketing/instagram/enero/fijos-1.png … fijos-5.png",
    ]),
  },
  {
    title: "Carrusel · Marzo se llena en enero",
    kind: "CAROUSEL",
    date: "2026-12-23",
    time: "19:30",
    caption: `Marzo se llena en enero 📅\n\nLos estudios que abren las inscripciones ahora arrancan el año con la grilla completa. Con Temppo:\n\n1️⃣ Publicás tu grilla de marzo\n2️⃣ Vendés packs por adelantado\n3️⃣ Ofrecés una clase de prueba\n4️⃣ Si se llena, queda la lista de espera\n\n${CTA}\n\n${TAGS_CLASES}`,
    notes: brief([
      "PARA: clases · 6 placas, naranja",
      "1. «Marzo se llena en enero»",
      "2–5. Una placa por paso, cada una con la pantalla real (grilla, packs, clase de prueba, lista de espera)",
      "6. «Abrí tus inscripciones hoy» + link",
    ]),
  },
  {
    title: "Carrusel · Cuánto sale Temppo",
    kind: "CAROUSEL",
    date: "2026-12-26",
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
    title: "Reel · Pádel de noche, cancha llena",
    kind: "REEL",
    date: "2026-12-27",
    time: "19:30",
    caption: `Noche de verano, 21:00: la hora que todos quieren 🎾\n\nCon Temppo los jugadores ven qué canchas quedan libres, reservan desde tu link y pagan la seña al reservar. El precio de la noche se calcula solo.\n\nVos no atendés el teléfono.\n\n${CTA}\n\n${TAGS_CANCHAS}`,
    notes: brief([
      "PARA: canchas · 12–15 s",
      "GANCHO: «¿Tu cancha de las 21 está reservada… o vacía?» sobre una cancha de noche",
      "Después: grilla cancha por cancha, el precio de la franja nocturna, reserva con seña",
      "Cierre en verde: «Temppo · canchas»",
      "Base: demo/temppo-canchas.mp4, con el cierre nuevo.",
    ]),
  },
  {
    title: "Reel · Se liberó un lugar en la clase",
    kind: "REEL",
    date: "2026-12-28",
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
    title: "Carrusel · Cuánto sale Temppo para clases",
    kind: "CAROUSEL",
    date: "2026-12-29",
    time: "19:30",
    caption: `Cuánto sale Temppo para estudios de clases 👇\n\nEsencial $690 · hasta 100 alumnos\nEstudio $1.390 · hasta 300 alumnos\nRed $2.490 · sin límite y varias sedes\n\nTodas las funciones en los tres planes, sin costo por alumno ni comisión por reserva. Precio de lanzamiento congelado 12 meses para los primeros 50 negocios.\n\n${CTA}\n\n${TAGS_CLASES}`,
    notes: brief([
      "PARA: clases · 5 placas, naranja",
      "1. «¿Cuánto sale Temppo?» 2–4. Un plan por placa, con el precio regular tachado (990 / 1.990 / 3.490). 5. Precio congelado 12 meses + link",
      "Precios aprobados por Chloe el 18/12: 690 / 1.390 / 2.490 de lanzamiento.",
    ]),
  },
  {
    title: "Post · Tu negocio, reservado solo",
    kind: "POST",
    date: "2026-12-30",
    time: "19:30",
    caption: `Tu negocio, reservado solo 🗓️\n\nArrancá el año con tu link abierto: tus clientes reservan solos, pagan la seña y les llega el recordatorio.\n\nTurnos, clases o canchas. Elegís tu rubro al crear la cuenta.\n\n${CTA}\n\n${TAGS_TODOS}`,
    notes: brief([
      "PARA: todos · 1 placa con los tres colores",
      "«Tu negocio, reservado solo.» + las tres puertas + «Primer mes gratis, sin tarjeta»",
    ]),
  },
  {
    title: "Carrusel · Tu política de cancelación, para copiar",
    kind: "CAROUSEL",
    date: "2027-01-02",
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
  {
    title: "Reel · El precio cambia solo según la hora",
    kind: "REEL",
    date: "2027-01-03",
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
    date: "2027-01-04",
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
    title: "Carrusel · Cuánto sale Temppo para canchas",
    kind: "CAROUSEL",
    date: "2027-01-05",
    time: "19:30",
    caption: `Cuánto sale Temppo para clubes y espacios por hora 👇\n\nEsencial $690 · hasta 4 canchas o salones\nEstudio $1.390 · hasta 10\nRed $2.490 · sin límite y varias sedes\n\nTodas las funciones en los tres planes y sin comisión por reserva: pagás lo mismo con 10 que con 300. Precio de lanzamiento congelado 12 meses para los primeros 50 negocios.\n\n${CTA}\n\n${TAGS_CANCHAS}`,
    notes: brief([
      "PARA: canchas y espacios · 5 placas, verde",
      "1. «¿Cuánto sale Temppo?» 2–4. Un plan por placa, con el precio regular tachado (990 / 1.990 / 3.490). 5. Precio congelado 12 meses + link",
      "Precios aprobados por Chloe el 18/12: 690 / 1.390 / 2.490 de lanzamiento.",
    ]),
  },
  {
    title: "Reel · Barbería: el sábado sin mensajes",
    kind: "REEL",
    date: "2027-01-06",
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
    title: "Carrusel · Tu página, con tu estilo",
    kind: "CAROUSEL",
    date: "2027-01-07",
    time: "19:30",
    caption: `Tu página de reservas ahora se ve como tu negocio ✨\n\nElegís entre cuatro estilos: Clásico, Portada, Color pleno o Vitrina. Le sumás tus fotos, tu color, una frase de bienvenida y lo que te diferencia.\n\nTus clientes reservan desde ahí, y queda linda para el link de tu bio.\n\n${CTA}\n\n${TAGS_TODOS}`,
    notes: brief([
      "PARA: todos · 6 placas",
      "1. «Tu página, con tu estilo»",
      "2–5. Un estilo por placa: Clásico (simple y directo a reservar) · Portada (foto grande del local y tus datos clave) · Color pleno (tu color en grande, ideal sin fotos) · Vitrina (tus trabajos como protagonistas)",
      "6. «Lo elegís en Ajustes y se ve apenas guardás»",
      "Archivos: marketing/instagram/enero/estilos-1.png … estilos-6.png",
    ]),
  },
  {
    title: "Reel · Una reserva de punta a punta",
    kind: "REEL",
    date: "2027-01-09",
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
    title: "Carrusel · Queen Nails, por dentro",
    kind: "CAROUSEL",
    date: "2027-01-11",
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
    title: "Carrusel · Cursos y talleres",
    kind: "CAROUSEL",
    date: "2027-01-13",
    time: "19:30",
    caption: `¿Además de atender, das cursos o talleres? 🎓\n\nCon Cursos armás cada uno con sus fechas, el cupo y el precio. La gente se anota desde tu link y paga la seña al anotarse. Y esas horas se bloquean solas en tu agenda, así no se te pisan con los turnos.\n\nEs un extra de $250 por mes que activás desde Ajustes, en cualquier plan de turnos.\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: turnos · 5 placas, frambuesa",
      "1. «¿Das cursos o talleres?»",
      "2. Fechas, cupo y precio",
      "3. Se anotan desde tu link y pagan la seña",
      "4. Esas horas se bloquean en tu agenda",
      "5. «$250 por mes, lo activás en Ajustes»",
      "Archivos: marketing/instagram/enero/cursos-1.png … cursos-5.png",
    ]),
  },
  {
    title: "Reel · Cada tantas visitas, un premio",
    kind: "REEL",
    date: "2027-01-15",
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
    title: "Carrusel · Fiorella, por dentro",
    kind: "CAROUSEL",
    date: "2027-01-17",
    time: "19:30",
    caption: `Así trabaja Fiorella con Temppo ✨\n\n«FRASE DE FIORELLA»\n\n¡Gracias por recomendarnos! 💛\n\n${CTA}\n\n${TAGS_TURNOS}`,
    notes: brief([
      "PARA: turnos · en COLABORACIÓN con la cuenta de Fiorella",
      "ANTES DE PROGRAMAR: pedirle el OK, una frase y fotos. Reemplazar «FRASE DE FIORELLA» por su frase textual y ajustar los hashtags a su rubro.",
      "Mismas 4 placas que la de Queen Nails.",
    ]),
  },
  {
    title: "Reel · Te la dejamos configurada",
    kind: "REEL",
    date: "2027-01-18",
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
];
