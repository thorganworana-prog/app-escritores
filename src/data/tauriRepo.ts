import { join } from "@tauri-apps/api/path";
import { exists, mkdir, readFile, remove, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import Database from "@tauri-apps/plugin-sql";
import { CALENDARIO_POR_DEFECTO } from "../domain/calendar";
import { camposPorDefecto } from "../domain/camposPorDefecto";
import type { Capitulo, Escena, InfoProyecto } from "../domain/types";
import type { Coleccion, Repositorio } from "./repo";

// Backend de la app de Mac. Cada proyecto es una carpeta:
//   mundo.db       base de datos SQLite (fichas, escenas, eventos...)
//   manuscrito/    una copia en Markdown de cada escena, legible sin la app
//   imagenes/      retratos y referencias

const TABLAS = ["campos", "fichas", "capitulos", "escenas", "eventos"] as const;

const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS info (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)`,
  ...TABLAS.map(
    (t) => `CREATE TABLE IF NOT EXISTS ${t} (id TEXT PRIMARY KEY, datos TEXT NOT NULL, actualizado INTEGER NOT NULL)`,
  ),
];

function coleccion<T extends { id: string }>(db: Database, tabla: (typeof TABLAS)[number]): Coleccion<T> {
  return {
    async listar() {
      const filas = await db.select<{ datos: string }[]>(`SELECT datos FROM ${tabla}`);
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
      await db.execute(`DELETE FROM ${tabla} WHERE id = $1`, [id]);
    },
  };
}

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "sin-titulo";

const dos = (n: number) => String(n + 1).padStart(2, "0");

export async function abrirProyecto(carpeta: string, nombreNuevo?: string): Promise<Repositorio> {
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
  if (!(await leerClave("campos_iniciados"))) {
    for (const c of camposPorDefecto()) await campos.guardar(c);
    await escribirClave("campos_iniciados", "1");
  }
  if (!(await leerClave("info"))) {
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
    async cerrar() {
      urls.forEach((u) => URL.revokeObjectURL(u));
      await db.close();
    },
  };
}
