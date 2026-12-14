// Modelo de datos de la app. Ver la ficha del proyecto: todo gira alrededor de las fichas.

/** Fecha en el calendario del mundo. `year` es el año absoluto (puede ser negativo). */
export interface FechaMundo {
  year: number;
  month: number; // 1..n
  day: number; // 1..n
}

export interface MesDef {
  name: string;
  days: number;
}

export interface EraDef {
  name: string;
  abbr: string;
  /** Año absoluto en que empieza la era. Su primer año se muestra como 1. */
  startYear: number;
}

export interface BisiestoDef {
  /** Cada cuántos años hay un año bisiesto (0 = nunca). */
  every: number;
  /** Mes (1..n) que gana un día en el año bisiesto. */
  month: number;
}

export interface Calendario {
  months: MesDef[];
  weekdays: string[];
  eras: EraDef[];
  leap: BisiestoDef;
  /** Día de la semana (0..n-1) del día 1 del mes 1 del año 0. */
  weekdayOffset: number;
}

export type TipoFicha = "personaje" | "lugar" | "objeto" | "faccion" | "concepto";

export const TIPOS_FICHA: { id: TipoFicha; nombre: string; plural: string }[] = [
  { id: "personaje", nombre: "Personaje", plural: "Personajes" },
  { id: "lugar", nombre: "Lugar", plural: "Lugares" },
  { id: "objeto", nombre: "Objeto", plural: "Objetos" },
  { id: "faccion", nombre: "Facción", plural: "Facciones" },
  { id: "concepto", nombre: "Concepto", plural: "Conceptos" },
];

export type TipoCampo = "texto" | "parrafo" | "fecha" | "ficha";

export interface CampoDef {
  id: string;
  tipoFicha: TipoFicha;
  grupo: string;
  nombre: string;
  tipo: TipoCampo;
  orden: number;
  oculto: boolean;
}

export interface Ficha {
  id: string;
  tipo: TipoFicha;
  nombre: string;
  /** Valores por id de campo. Las fechas se guardan como JSON de FechaMundo. */
  campos: Record<string, string>;
  /** Ruta relativa dentro de la carpeta del proyecto (imagenes/...). */
  imagen?: string;
  actualizado: number;
}

export interface Capitulo {
  id: string;
  titulo: string;
  orden: number;
}

export interface Escena {
  id: string;
  capituloId: string;
  titulo: string;
  orden: number;
  /** Contenido en JSON de TipTap. */
  contenido: string;
  notas: string;
  palabras: number;
  actualizado: number;
}

export interface Evento {
  id: string;
  titulo: string;
  descripcion: string;
  inicio: FechaMundo;
  fin?: FechaMundo;
  /** Ids de fichas que participan. */
  fichas: string[];
  lugarId?: string;
  carril: string;
}

export interface InfoProyecto {
  nombre: string;
  autor?: string;
  calendario: Calendario;
}
