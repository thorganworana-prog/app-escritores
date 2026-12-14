import type { Calendario, EraDef, FechaMundo } from "./types";

// Calendario propio del mundo: meses con sus días, semana, eras y años bisiestos.
// Internamente cada fecha se convierte en un "número de día" (días desde el
// día 1 del mes 1 del año absoluto 0), que sirve para ordenar y dibujar la cronología.

export const CALENDARIO_POR_DEFECTO: Calendario = {
  months: [
    { name: "Enero", days: 31 },
    { name: "Febrero", days: 28 },
    { name: "Marzo", days: 31 },
    { name: "Abril", days: 30 },
    { name: "Mayo", days: 31 },
    { name: "Junio", days: 30 },
    { name: "Julio", days: 31 },
    { name: "Agosto", days: 31 },
    { name: "Septiembre", days: 30 },
    { name: "Octubre", days: 31 },
    { name: "Noviembre", days: 30 },
    { name: "Diciembre", days: 31 },
  ],
  weekdays: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"],
  eras: [{ name: "Primera Era", abbr: "P.E.", startYear: 1 }],
  leap: { every: 4, month: 2 },
  weekdayOffset: 0,
};

const fdiv = (a: number, b: number) => Math.floor(a / b);

export function diasBase(cal: Calendario): number {
  return cal.months.reduce((s, m) => s + m.days, 0);
}

export function esBisiesto(cal: Calendario, year: number): boolean {
  return cal.leap.every > 0 && ((year % cal.leap.every) + cal.leap.every) % cal.leap.every === 0;
}

export function diasDelMes(cal: Calendario, year: number, month: number): number {
  const m = cal.months[month - 1];
  if (!m) throw new Error(`Mes ${month} no existe`);
  return m.days + (esBisiesto(cal, year) && cal.leap.month === month ? 1 : 0);
}

export function diasDelAno(cal: Calendario, year: number): number {
  return diasBase(cal) + (esBisiesto(cal, year) ? 1 : 0);
}

/** Días transcurridos desde el año 0 hasta el inicio de `year` (negativo antes del año 0). */
function diasAntesDelAno(cal: Calendario, year: number): number {
  const base = diasBase(cal) * year;
  const e = cal.leap.every;
  if (e <= 0) return base;
  return base + (fdiv(year - 1, e) - fdiv(-1, e));
}

export function aNumeroDeDia(cal: Calendario, f: FechaMundo): number {
  let n = diasAntesDelAno(cal, f.year);
  for (let m = 1; m < f.month; m++) n += diasDelMes(cal, f.year, m);
  return n + (f.day - 1);
}

export function desdeNumeroDeDia(cal: Calendario, n: number): FechaMundo {
  const media = diasBase(cal) + (cal.leap.every > 0 ? 1 / cal.leap.every : 0);
  let year = Math.floor(n / media);
  while (diasAntesDelAno(cal, year) > n) year--;
  while (diasAntesDelAno(cal, year + 1) <= n) year++;
  let resto = n - diasAntesDelAno(cal, year);
  let month = 1;
  while (resto >= diasDelMes(cal, year, month)) {
    resto -= diasDelMes(cal, year, month);
    month++;
  }
  return { year, month, day: resto + 1 };
}

export function esFechaValida(cal: Calendario, f: FechaMundo): boolean {
  return (
    Number.isInteger(f.year) &&
    Number.isInteger(f.month) &&
    Number.isInteger(f.day) &&
    f.month >= 1 &&
    f.month <= cal.months.length &&
    f.day >= 1 &&
    f.day <= diasDelMes(cal, f.year, f.month)
  );
}

export function diaDeLaSemana(cal: Calendario, f: FechaMundo): string | undefined {
  const k = cal.weekdays.length;
  if (k === 0) return undefined;
  const i = (((aNumeroDeDia(cal, f) + cal.weekdayOffset) % k) + k) % k;
  return cal.weekdays[i];
}

function erasOrdenadas(cal: Calendario): EraDef[] {
  return [...cal.eras].sort((a, b) => a.startYear - b.startYear);
}

/** Era a la que pertenece un año absoluto y el año que se muestra dentro de ella. */
export function anoEnEra(cal: Calendario, year: number): { era?: EraDef; ano: number; antes: boolean } {
  const eras = erasOrdenadas(cal);
  if (eras.length === 0) return { ano: year, antes: false };
  let actual: EraDef | undefined;
  for (const e of eras) if (e.startYear <= year) actual = e;
  if (!actual) return { era: eras[0], ano: eras[0].startYear - year, antes: true };
  return { era: actual, ano: year - actual.startYear + 1, antes: false };
}

/** Inverso de anoEnEra: año absoluto a partir de una era y el año mostrado. */
export function anoAbsoluto(era: EraDef, ano: number, antes = false): number {
  return antes ? era.startYear - ano : era.startYear + ano - 1;
}

export function formatearAno(cal: Calendario, year: number): string {
  const { era, ano, antes } = anoEnEra(cal, year);
  if (!era) return String(ano);
  return antes ? `${ano} antes de ${era.abbr}` : `${ano} ${era.abbr}`;
}

export function formatearFecha(cal: Calendario, f: FechaMundo, conSemana = false): string {
  const mes = cal.months[f.month - 1]?.name ?? `mes ${f.month}`;
  const base = `${f.day} de ${mes} de ${formatearAno(cal, f.year)}`;
  const sem = conSemana ? diaDeLaSemana(cal, f) : undefined;
  return sem ? `${sem}, ${base}` : base;
}

/** Años cumplidos entre dos fechas del mundo. */
export function edad(nacimiento: FechaMundo, en: FechaMundo): number {
  let a = en.year - nacimiento.year;
  if (en.month < nacimiento.month || (en.month === nacimiento.month && en.day < nacimiento.day)) a--;
  return a;
}

export function compararFechas(cal: Calendario, a: FechaMundo, b: FechaMundo): number {
  return aNumeroDeDia(cal, a) - aNumeroDeDia(cal, b);
}

export function parsearFecha(texto: string | undefined): FechaMundo | undefined {
  if (!texto) return undefined;
  try {
    const f = JSON.parse(texto);
    if (typeof f?.year === "number" && typeof f?.month === "number" && typeof f?.day === "number") return f;
  } catch {
    /* campo vacío o antiguo */
  }
  return undefined;
}
