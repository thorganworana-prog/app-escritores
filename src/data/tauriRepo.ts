import { join } from "@tauri-apps/api/path";
import { exists, mkdir, readDir, readFile, remove, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import Database from "@tauri-apps/plugin-sql";
import { CALENDARIO_POR_DEFECTO } from "../domain/calendar";
import { camposPorDefecto } from "../domain/camposPorDefecto";
import type { Capitulo, Escena, InfoProyecto } from "../domain/types";
import { registrosVacios, TABLAS } from "../sync/registros";
import { slug, type Coleccion, type Repositorio } from "./repo";

// Backend de la app de Mac. Cada proyecto es una carpeta:
//   mundo.db       base de datos SQLite (fichas, escenas, eventos...)
//   manuscrito/    una copia en Markdown de cada escena, legible sin la app
//   imagenes/      retratos y referencias
//
// Los borrados se guardan como filas con datos = 'null' para que la sincronización
// pueda llevarlos al otro dispositivo.


const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS info (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)`,
  ...TABLAS.map(
    (t) => `CREATE TABLE IF NOT EXISTS ${t} (id TEXT PRIMARY KEY, datos TEXT NOT NULL, actualizado INTEGER NOT NULL)`,
  ),
];

function coleccion<T extends { id: string }>(db: Database, tabla: (typeof TABLAS)[number]): Coleccion<T> {
  return {
    async listar() {
      const filas = await db.select<{ datos: string }[]>(`SELECT datos FROM ${tabla} WHERE datos <> 'null'`);
      return filas.map((f) => JSON.parse(f.datos) as T);
    },
    async guardar(obj) {
      await db.execute(
        `INSERT INTO ${tabla} (id, datos, actualizado) VALUES ($1, $2, $3)
         ON CONFLICT(id) DO UPDATE SET datos = excluded.datos, actualizado = excluded.actualizado`,
        [obj.id, JSON.stringify(obj), Date.now()],
      );
    },
    async borrar(id) {
      await db.execute(`UPDATE ${tabla} SET datos = 'null', actualizado = $2 WHERE id = $1`, [id, Date.now()]);
    },
  };
}

const dos = (n: number) => String(n + 1).padStart(2, "0");

/**
 * Abre (o crea) el proyecto de una carpeta. Con `vacio`, no añade los campos ni la
 * información iniciales: se usa al descargar un proyecto que ya existe en otro dispositivo.
 */
export async function abrirProyecto(carpeta: string, nombreNuevo?: string, vacio = false): Promise<Repositorio> {
  await mkdir(await join(carpeta, "imagenes"), { recursive: true });
  await mkdir(await join(carpeta, "manuscrito"), { recursive: true });
  const db = await Database.load(`sqlite:${await join(carpeta, "mundo.db")}`);
  for (const sql of ESQUEMA) await db.execute(sql);

  const leerClave = async (clave: string) =>
    (await db.select<{ valor: string }[]>(`SELECT valor FROM info WHERE clave = $1`, [clave]))[0]?.valor;
  const escribirClave = (clave: string, valor: string) =>
    db.execute(
      `INSERT INTO info (clave, valor) VALUES ($1, $2) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      [clave, valor],
    );

  const campos = coleccion<(ReturnType<typeof camposPorDefecto>)[number]>(db, "campos");
  if (vacio) await escribirClave("campos_iniciados", "1");
  if (!(await leerClave("campos_iniciados"))) {
    for (const c of camposPorDefecto()) await campos.guardar(c);
    await escribirClave("campos_iniciados", "1");
  }
  if (!vacio && !(await leerClave("info"))) {
    const nombre = nombreNuevo ?? carpeta.split(/[\\/]/).filter(Boolean).pop() ?? "Mi proyecto";
    await escribirClave("info", JSON.stringify({ nombre, calendario: CALENDARIO_POR_DEFECTO } satisfies InfoProyecto));
  }

  // Ruta del último archivo Markdown escrito para cada escena, para borrar el anterior si cambia el título.
  const archivosEscena = new Map<string, string>();
  const urls = new Map<string, string>();

  return {
    ubicacion: carpeta,
    async leerInfo() {
      return JSON.parse((await leerClave("info"))!) as InfoProyecto;
    },
    async guardarInfo(info) {
      await escribirClave("info", JSON.stringify(info));
      await escribirClave("info_actualizado", String(Date.now()));
    },
    campos,
    fichas: coleccion(db, "fichas"),
    capitulos: coleccion(db, "capitulos"),
    escenas: coleccion(db, "escenas"),
    eventos: coleccion(db, "eventos"),
    async guardarImagen(nombre, bytes) {
      const ruta = `imagenes/${Date.now()}-${slug(nombre.replace(/\.[^.]+$/, ""))}${nombre.match(/\.[^.]+$/)?.[0] ?? ""}`;
      await writeFile(await join(carpeta, ruta), bytes);
      return ruta;
    },
    async urlImagen(ruta) {
      const enCache = urls.get(ruta);
      if (enCache) return enCache;
      const abs = await join(carpeta, ruta);
      if (!(await exists(abs))) return "";
      const url = URL.createObjectURL(new Blob([await readFile(abs)]));
      urls.set(ruta, url);
      return url;
    },
    async reflejarEscena(capitulo: Capitulo, escena: Escena, texto: string) {
      const dir = await join(carpeta, "manuscrito", `${dos(capitulo.orden)}-${slug(capitulo.titulo)}`);
      await mkdir(dir, { recursive: true });
      const archivo = await join(dir, `${dos(escena.orden)}-${slug(escena.titulo)}.md`);
      const anterior = archivosEscena.get(escena.id);
      if (anterior && anterior !== archivo && (await exists(anterior))) await remove(anterior);
      await writeTextFile(archivo, `# ${escena.titulo}\n\n${texto}\n`);
      archivosEscena.set(escena.id, archivo);
    },
    async leerRegistros() {
      const r = registrosVacios();
      const info = await leerClave("info");
      r.info = { datos: info ?? null, actualizado: Number((await leerClave("info_actualizado")) ?? (info ? 1 : 0)) };
      for (const t of TABLAS) {
        const filas = await db.select<{ id: string; datos: string; actualizado: number }[]>(`SELECT id, datos, actualizado FROM ${t}`);
        for (const f of filas) r.tablas[t][f.id] = { datos: f.datos === "null" ? null : f.datos, actualizado: Number(f.actualizado) };
      }
      return r;
    },
    async aplicarRegistros(cambios) {
      for (const { tabla, id, registro } of cambios) {
        if (tabla === "info") {
          if (registro.datos) await escribirClave("info", registro.datos);
          await escribirClave("info_actualizado", String(registro.actualizado));
          continue;
        }
        await db.execute(
          // Si mientras tanto se editó aquí algo más reciente, se conserva.
          `INSERT INTO ${tabla} (id, datos, actualizado) VALUES ($1, $2, $3)
           ON CONFLICT(id) DO UPDATE SET datos = excluded.datos, actualizado = excluded.actualizado
           WHERE excluded.actualizado >= ${tabla}.actualizado`,
          [id, registro.datos ?? "null", registro.actualizado],
        );
      }
    },
    async listarImagenes() {
      const entradas = await readDir(await join(carpeta, "imagenes"));
      return entradas.filter((e) => e.isFile && !e.name.startsWith(".")).map((e) => `imagenes/${e.name}`);
    },
    async leerImagen(ruta) {
      const abs = await join(carpeta, ruta);
      return (await exists(abs)) ? readFile(abs) : null;
    },
    async escribirImagen(ruta, bytes) {
      await writeFile(await join(carpeta, ruta), bytes);
    },
    leerAjuste: (clave) => leerClave(`ajuste:${clave}`),
    async guardarAjuste(clave, valor) {
      await escribirClave(`ajuste:${clave}`, valor);
    },
    async cerrar() {
      urls.forEach((u) => URL.revokeObjectURL(u));
      await db.close();
    },
  };
}
