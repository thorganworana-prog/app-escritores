import type { Cambio, Registros } from "../sync/registros";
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

  // --- Sincronización con otros dispositivos ---
  /** Todos los objetos con su hora de cambio, incluidos los borrados. */
  leerRegistros(): Promise<Registros>;
  /** Escribe objetos que llegan de otro dispositivo, respetando su hora de cambio. */
  aplicarRegistros(cambios: Cambio[]): Promise<void>;
  /** Rutas relativas (imagenes/...) de las imágenes del proyecto. */
  listarImagenes(): Promise<string[]>;
  leerImagen(ruta: string): Promise<Uint8Array | null>;
  escribirImagen(ruta: string, bytes: Uint8Array): Promise<void>;
  /** Ajustes de este dispositivo que no se sincronizan (remoto, última sincronización). */
  leerAjuste(clave: string): Promise<string | undefined>;
  guardarAjuste(clave: string, valor: string): Promise<void>;
}

export const nuevoId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, "").slice(0, 16);

/** Nombre seguro para archivos y carpetas a partir de un título. */
export const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "sin-titulo";
