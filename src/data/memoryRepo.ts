import { CALENDARIO_POR_DEFECTO } from "../domain/calendar";
import { camposPorDefecto } from "../domain/camposPorDefecto";
import type { InfoProyecto } from "../domain/types";
import type { Coleccion, Repositorio } from "./repo";

// Backend para probar la app en el navegador, sin Tauri. Guarda en localStorage.

const PREFIJO = "taller:";

function leer<T>(clave: string, defecto: T): T {
  const raw = localStorage.getItem(PREFIJO + clave);
  return raw ? (JSON.parse(raw) as T) : defecto;
}

function escribir(clave: string, valor: unknown) {
  localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
}

function coleccion<T extends { id: string }>(nombre: string, inicial: () => T[] = () => []): Coleccion<T> {
  const todos = () => leer<T[] | null>(nombre, null) ?? inicial();
  return {
    async listar() {
      return todos();
    },
    async guardar(obj) {
      const lista = todos().filter((x) => x.id !== obj.id);
      lista.push(obj);
      escribir(nombre, lista);
    },
    async borrar(id) {
      escribir(
        nombre,
        todos().filter((x) => x.id !== id),
      );
    },
  };
}

export function crearRepoNavegador(): Repositorio {
  return {
    ubicacion: "Navegador (modo de pruebas)",
    async leerInfo() {
      return leer<InfoProyecto>("info", { nombre: "Proyecto de prueba", calendario: CALENDARIO_POR_DEFECTO });
    },
    async guardarInfo(info) {
      escribir("info", info);
    },
    campos: coleccion("campos", camposPorDefecto),
    fichas: coleccion("fichas"),
    capitulos: coleccion("capitulos"),
    escenas: coleccion("escenas"),
    eventos: coleccion("eventos"),
    async guardarImagen(nombre, bytes) {
      let bin = "";
      bytes.forEach((b) => (bin += String.fromCharCode(b)));
      const ruta = `imagenes/${Date.now()}-${nombre}`;
      escribir("img:" + ruta, `data:image/*;base64,${btoa(bin)}`);
      return ruta;
    },
    async urlImagen(ruta) {
      return leer<string>("img:" + ruta, "");
    },
    async cerrar() {},
  };
}
