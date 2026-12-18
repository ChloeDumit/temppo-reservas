/*
  The example businesses the turnos landing shows, one per rubro, so a
  barber sees a barbershop and a physio sees a practice. Plain data, read
  by the hero phone and the "Probalo vos" demo. Prices in pesos uruguayos.
*/

export type RubroKey = "unas" | "pelo" | "barberia" | "pestanas" | "masajes" | "consultorio";

export type DemoService = { name: string; minutes: number; price: number; deposit: number };

export type Rubro = {
  key: RubroKey;
  label: { es: string; en: string };
  business: string;
  services: DemoService[];
  /** Who is in the hero's agenda today, first name and service index. */
  today: { time: string; client: string; service: number; staff: string }[];
  /** The booking that arrives while you watch. */
  incoming: { time: string; client: string; service: number };
};

export const RUBROS: Rubro[] = [
  {
    key: "barberia",
    label: { es: "Barbería", en: "Barbershop" },
    business: "Barbería Don Lito",
    services: [
      { name: "Corte", minutes: 30, price: 600, deposit: 200 },
      { name: "Corte + barba", minutes: 45, price: 850, deposit: 300 },
      { name: "Barba", minutes: 20, price: 400, deposit: 150 },
    ],
    today: [
      { time: "10:00", client: "Martín", service: 0, staff: "Lito" },
      { time: "10:30", client: "Joaquín", service: 1, staff: "Fede" },
      { time: "11:30", client: "Santi", service: 2, staff: "Lito" },
    ],
    incoming: { time: "17:30", client: "Bruno", service: 1 },
  },
  {
    key: "unas",
    label: { es: "Uñas", en: "Nails" },
    business: "Uñas de Lu",
    services: [
      { name: "Kapping gel", minutes: 75, price: 900, deposit: 300 },
      { name: "Semipermanente", minutes: 60, price: 750, deposit: 250 },
      { name: "Esculpidas", minutes: 120, price: 1300, deposit: 400 },
    ],
    today: [
      { time: "09:30", client: "Sofía", service: 0, staff: "Lu" },
      { time: "11:00", client: "Valentina", service: 1, staff: "Lu" },
      { time: "14:00", client: "Camila", service: 2, staff: "Agus" },
    ],
    incoming: { time: "16:00", client: "Martina", service: 0 },
  },
  {
    key: "pelo",
    label: { es: "Peluquería", en: "Hair salon" },
    business: "Estudio Raíz",
    services: [
      { name: "Corte y brushing", minutes: 60, price: 1100, deposit: 350 },
      { name: "Color", minutes: 120, price: 2400, deposit: 700 },
      { name: "Corte", minutes: 40, price: 800, deposit: 250 },
    ],
    today: [
      { time: "10:00", client: "Lucía", service: 1, staff: "Caro" },
      { time: "12:30", client: "Diego", service: 2, staff: "Nico" },
      { time: "15:00", client: "Ana", service: 0, staff: "Caro" },
    ],
    incoming: { time: "18:00", client: "Paula", service: 0 },
  },
  {
    key: "pestanas",
    label: { es: "Pestañas y cejas", en: "Lashes and brows" },
    business: "Mirada Studio",
    services: [
      { name: "Lifting de pestañas", minutes: 60, price: 1000, deposit: 300 },
      { name: "Perfilado de cejas", minutes: 30, price: 500, deposit: 150 },
      { name: "Extensiones", minutes: 120, price: 1800, deposit: 500 },
    ],
    today: [
      { time: "09:00", client: "Florencia", service: 2, staff: "Meli" },
      { time: "11:30", client: "Rocío", service: 0, staff: "Meli" },
      { time: "13:00", client: "Juli", service: 1, staff: "Meli" },
    ],
    incoming: { time: "15:30", client: "Agustina", service: 0 },
  },
  {
    key: "masajes",
    label: { es: "Masajes", en: "Massage" },
    business: "Espacio Calma",
    services: [
      { name: "Masaje descontracturante", minutes: 60, price: 1400, deposit: 400 },
      { name: "Drenaje linfático", minutes: 50, price: 1200, deposit: 350 },
      { name: "Piedras calientes", minutes: 75, price: 1700, deposit: 500 },
    ],
    today: [
      { time: "10:00", client: "Gonzalo", service: 0, staff: "Vicky" },
      { time: "12:00", client: "Laura", service: 1, staff: "Vicky" },
      { time: "16:00", client: "Pablo", service: 2, staff: "Andrés" },
    ],
    incoming: { time: "19:00", client: "Mateo", service: 0 },
  },
  {
    key: "consultorio",
    label: { es: "Consultorios", en: "Practices" },
    business: "Kine Pocitos",
    services: [
      { name: "Sesión de kinesiología", minutes: 45, price: 1200, deposit: 0 },
      { name: "Primera consulta", minutes: 60, price: 1500, deposit: 500 },
      { name: "Masaje deportivo", minutes: 45, price: 1300, deposit: 400 },
    ],
    today: [
      { time: "08:00", client: "Rodrigo", service: 0, staff: "Dra. Pérez" },
      { time: "09:00", client: "Carmen", service: 1, staff: "Dra. Pérez" },
      { time: "10:30", client: "Emilio", service: 2, staff: "Tomás" },
    ],
    incoming: { time: "18:30", client: "Inés", service: 1 },
  },
];

export function money(n: number) {
  return `$${n.toLocaleString("es-UY")}`;
}
