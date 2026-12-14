import { CALENDARIO_POR_DEFECTO } from "../domain/calendar";
import { camposPorDefecto } from "../domain/camposPorDefecto";
import type { InfoProyecto } from "../domain/types";
import { registrosVacios, TABLAS, type Registro, type Tabla } from "../sync/registros";
import type { Coleccion, Repositorio } from "./repo";

// Backend para probar la app en el navegador, sin Tauri. Guarda en localStorage.
// Cada colección es un mapa id → registro (datos + hora de cambio), como en la app de Mac.

const PREFIJO = "taller:";

function leer<T>(clave: string, defecto: T): T {
  const raw = localStorage.getItem(PREFIJO + clave);
  return raw ? (JSON.parse(raw) as T) : defecto;
}

function escribir(clave: string, valor: unknown) {
  localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
}

type Mapa = Record<string, Registro>;

function leerMapa(nombre: string, inicial: () => { id: string }[]): Mapa {
  const raw = leer<Mapa | { id: string }[] | null>(nombre, null);
  // Formato antiguo (lista de objetos) o colección sin crear.
  const lista = raw === null ? inicial() : Array.isArray(raw) ? raw : null;
  if (lista) {
    const mapa = Object.fromEntries(lista.map((o) => [o.id, { datos: JSON.stringify(o), actualizado: Date.now() }]));
    escribir(nombre, mapa);
    return mapa;
  }
  return raw as Mapa;
}

function coleccion<T extends { id: string }>(nombre: Tabla, inicial: () => T[] = () => []): Coleccion<T> {
  const cambiar = (id: string, datos: string | null) => {
    const mapa = leerMapa(nombre, inicial);
    mapa[id] = { datos, actualizado: Date.now() };
    escribir(nombre, mapa);
  };
  return {
    async listar() {
      return Object.values(leerMapa(nombre, inicial))
        .filter((r) => r.datos !== null)
        .map((r) => JSON.parse(r.datos!) as T);
    },
    async guardar(obj) {
      cambiar(obj.id, JSON.stringify(obj));
    },
    async borrar(id) {
      cambiar(id, null);
    },
  };
}

const iniciales: Partial<Record<Tabla, () => { id: string }[]>> = { campos: camposPorDefecto };

export function crearRepoNavegador(): Repositorio {
  const infoPorDefecto: InfoProyecto = { nombre: "Proyecto de prueba", calendario: CALENDARIO_POR_DEFECTO };
  return {
    ubicacion: "Navegador (modo de pruebas)",
    async leerInfo() {
      return leer<InfoProyecto>("info", infoPorDefecto);
    },
    async guardarInfo(info) {
      escribir("info", info);
      escribir("info_actualizado", Date.now());
    },
    campos: coleccion("campos", camposPorDefecto),
    fichas: coleccion("fichas"),
    capitulos: coleccion("capitulos"),
    escenas: coleccion("escenas"),
    eventos: coleccion("eventos"),
    async guardarImagen(nombre, bytes) {
      const ruta = `imagenes/${Date.now()}-${nombre}`;
      await this.escribirImagen(ruta, bytes);
      return ruta;
    },
    async urlImagen(ruta) {
      return leer<string>("img:" + ruta, "");
    },
    async leerRegistros() {
      const r = registrosVacios();
      const info = leer<InfoProyecto | null>("info", null);
      r.info = { datos: info ? JSON.stringify(info) : null, actualizado: leer<number>("info_actualizado", info ? 1 : 0) };
      for (const t of TABLAS) r.tablas[t] = leerMapa(t, iniciales[t] ?? (() => []));
      return r;
    },
    async aplicarRegistros(cambios) {
      for (const { tabla, id, registro } of cambios) {
        if (tabla === "info") {
          if (registro.datos) escribir("info", JSON.parse(registro.datos));
          escribir("info_actualizado", registro.actualizado);
          continue;
        }
        const mapa = leerMapa(tabla, iniciales[tabla] ?? (() => []));
        mapa[id] = registro;
        escribir(tabla, mapa);
      }
    },
    async listarImagenes() {
      return Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIJO + "img:"))
        .map((k) => k.slice((PREFIJO + "img:").length));
    },
    async leerImagen(ruta) {
      const url = leer<string>("img:" + ruta, "");
      if (!url) return null;
      const bin = atob(url.split(",")[1]);
      return Uint8Array.from(bin, (c) => c.charCodeAt(0));
    },
    async escribirImagen(ruta, bytes) {
      let bin = "";
      bytes.forEach((b) => (bin += String.fromCharCode(b)));
      escribir("img:" + ruta, `data:image/*;base64,${btoa(bin)}`);
    },
    async leerAjuste(clave) {
      return leer<string | undefined>("ajuste:" + clave, undefined);
    },
    async guardarAjuste(clave, valor) {
      escribir("ajuste:" + clave, valor);
    },
    async cerrar() {},
  };
}
