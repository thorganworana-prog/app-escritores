import type { CampoDef, Capitulo, Escena, Evento, Ficha, InfoProyecto } from "../domain/types";

/** Colección de objetos con id. Cada backend la guarda a su manera. */
export interface Coleccion<T extends { id: string }> {
  listar(): Promise<T[]>;
  guardar(obj: T): Promise<void>;
  borrar(id: string): Promise<void>;
}

/** Acceso a un proyecto (una novela o un mundo). */
export interface Repositorio {
  /** Texto corto que describe dónde se guarda, para la barra de estado. */
  ubicacion: string;
  leerInfo(): Promise<InfoProyecto>;
  guardarInfo(info: InfoProyecto): Promise<void>;
  campos: Coleccion<CampoDef>;
  fichas: Coleccion<Ficha>;
  capitulos: Coleccion<Capitulo>;
  escenas: Coleccion<Escena>;
  eventos: Coleccion<Evento>;
  /** Copia una imagen al proyecto y devuelve su ruta relativa. */
  guardarImagen(nombre: string, bytes: Uint8Array): Promise<string>;
  /** URL que se puede usar en <img> para una ruta relativa. */
  urlImagen(ruta: string): Promise<string>;
  /** Escribe una copia legible de una escena en la carpeta manuscrito/. */
  reflejarEscena?(capitulo: Capitulo, escena: Escena, texto: string): Promise<void>;
  cerrar(): Promise<void>;
}

export const nuevoId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, "").slice(0, 16);
