import type { Repositorio } from "../data/repo";
import { nuevoId } from "../data/repo";
import type { Capitulo, Escena } from "../domain/types";
import { aMarkdown, parsearDoc } from "../export/tiptap";
import { ConflictoVersion, type Remoto } from "./github";
import { fusionar } from "./registros";

export interface Informe {
  recibidos: number;
  enviados: boolean;
  conflictos: number;
  imagenesSubidas: number;
  imagenesBajadas: number;
  cuando: number;
}

export const AJUSTE_ULTIMA = "ultimaSync";

/**
 * Trae los cambios del remoto, los junta con los de este dispositivo y sube el resultado.
 * Si otro dispositivo sube algo a la vez, vuelve a empezar (hasta 3 veces).
 */
export async function sincronizar(repo: Repositorio, remoto: Remoto): Promise<Informe> {
  const ultima = Number((await repo.leerAjuste(AJUSTE_ULTIMA)) ?? 0);
  const inicio = Date.now();
  let recibidos = 0;
  let enviados = false;
  let conflictos = 0;
  const escenasCambiadas = new Set<string>();

  for (let intento = 0; ; intento++) {
    const { registros: remotos, version } = await remoto.leer();
    const locales = await repo.leerRegistros();
    const res = fusionar(locales, remotos, ultima, nuevoId);
    await repo.aplicarRegistros(res.paraLocal);
    recibidos += res.paraLocal.length;
    conflictos += res.conflictos.length;
    res.paraLocal.filter((c) => c.tabla === "escenas").forEach((c) => escenasCambiadas.add(c.id));
    if (!res.cambiaRemoto) break;
    try {
      await remoto.escribir(res.fusion, version);
      enviados = true;
      break;
    } catch (e) {
      if (!(e instanceof ConflictoVersion) || intento >= 2) throw e;
    }
  }

  // Imágenes: solo se añaden, nunca se borran ni se modifican (cada una tiene un nombre único).
  const [locales, remotas] = await Promise.all([repo.listarImagenes(), remoto.listarImagenes()]);
  const enLocal = new Set(locales);
  const enRemoto = new Set(remotas);
  let imagenesSubidas = 0;
  let imagenesBajadas = 0;
  for (const r of locales) {
    if (enRemoto.has(r)) continue;
    const bytes = await repo.leerImagen(r);
    if (bytes) {
      await remoto.escribirImagen(r, bytes);
      imagenesSubidas++;
    }
  }
  for (const r of remotas) {
    if (enLocal.has(r)) continue;
    await repo.escribirImagen(r, await remoto.leerImagen(r));
    imagenesBajadas++;
  }

  await repo.guardarAjuste(AJUSTE_ULTIMA, String(inicio));

  // Actualiza las copias en Markdown de las escenas que han llegado de fuera.
  if (repo.reflejarEscena && escenasCambiadas.size) {
    const [capitulos, escenas] = await Promise.all([repo.capitulos.listar(), repo.escenas.listar()]);
    const cap = new Map<string, Capitulo>(capitulos.map((c) => [c.id, c]));
    for (const e of escenas as Escena[]) {
      const c = cap.get(e.capituloId);
      if (c && escenasCambiadas.has(e.id)) await repo.reflejarEscena(c, e, aMarkdown(parsearDoc(e.contenido))).catch(() => undefined);
    }
  }

  return { recibidos, enviados, conflictos, imagenesSubidas, imagenesBajadas, cuando: Date.now() };
}
