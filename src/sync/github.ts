import { registrosVacios, type Registros } from "./registros";

// Guarda los proyectos en un repositorio privado de GitHub que hace de "nube":
//
//   <repo de datos>/
//     <carpeta del proyecto>/
//       datos.json        todas las fichas, escenas, eventos... (y los borrados)
//       imagenes/...      retratos y referencias
//
// Cada sincronización que cambia algo es un commit, así que GitHub guarda el historial
// completo y sirve de copia de seguridad.

export interface CuentaGitHub {
  /** Usuario u organización dueña del repositorio de datos. */
  usuario: string;
  /** Nombre del repositorio de datos (privado). */
  repo: string;
  /** Token de acceso con permiso de lectura y escritura de contenidos en ese repositorio. */
  token: string;
}

const CLAVE_CUENTA = "taller:github";

export function leerCuenta(): CuentaGitHub | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE_CUENTA) ?? "null") as CuentaGitHub | null;
    return c?.usuario && c.repo && c.token ? c : null;
  } catch {
    return null;
  }
}

export function guardarCuenta(c: CuentaGitHub | null) {
  if (c) localStorage.setItem(CLAVE_CUENTA, JSON.stringify(c));
  else localStorage.removeItem(CLAVE_CUENTA);
}

/** El remoto cambió mientras sincronizábamos: hay que volver a leer y fusionar. */
export class ConflictoVersion extends Error {}

export interface Remoto {
  descripcion: string;
  leer(): Promise<{ registros: Registros; version: string | null }>;
  /** Escribe el estado fusionado. Lanza ConflictoVersion si alguien escribió antes. */
  escribir(registros: Registros, version: string | null): Promise<void>;
  listarImagenes(): Promise<string[]>;
  leerImagen(ruta: string): Promise<Uint8Array>;
  escribirImagen(ruta: string, bytes: Uint8Array): Promise<void>;
}

// --- Base64 (los navegadores solo traen btoa/atob para texto latino) ---

export function bytesABase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ABytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s/g, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// --- API de GitHub ---

export class ErrorGitHub extends Error {
  constructor(public estado: number, mensaje: string) {
    super(mensaje);
  }
}

async function api<T>(cuenta: CuentaGitHub, ruta: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`https://api.github.com${ruta}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${cuenta.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
  });
  if (!r.ok) {
    let detalle = "";
    try {
      detalle = ((await r.json()) as { message?: string }).message ?? "";
    } catch {
      /* sin cuerpo */
    }
    throw new ErrorGitHub(r.status, explicar(r.status, detalle));
  }
  return (r.status === 204 ? undefined : await r.json()) as T;
}

function explicar(estado: number, detalle: string): string {
  if (estado === 401) return "GitHub no acepta el token. Revisa que esté bien copiado y no haya caducado.";
  if (estado === 403) return `GitHub ha denegado el acceso (${detalle}). Revisa que el token tenga permiso de escritura en "Contents".`;
  if (estado === 404) return "No se encuentra el repositorio de datos. Revisa el usuario, el nombre del repositorio y que el token tenga acceso a él.";
  return `Error de GitHub ${estado}: ${detalle}`;
}

const ruta = (...partes: string[]) => partes.map((p) => p.split("/").map(encodeURIComponent).join("/")).join("/");

interface Entrada {
  name: string;
  path: string;
  sha: string;
  type: "file" | "dir";
}

async function listar(cuenta: CuentaGitHub, carpeta: string): Promise<Entrada[]> {
  try {
    const r = await api<Entrada[] | Entrada>(cuenta, `/repos/${ruta(cuenta.usuario, cuenta.repo)}/contents/${ruta(carpeta)}`);
    return Array.isArray(r) ? r : [];
  } catch (e) {
    // Carpeta o repositorio vacío.
    if (e instanceof ErrorGitHub && e.estado === 404 && carpeta) return [];
    throw e;
  }
}

async function leerBlob(cuenta: CuentaGitHub, sha: string): Promise<Uint8Array> {
  const b = await api<{ content: string }>(cuenta, `/repos/${ruta(cuenta.usuario, cuenta.repo)}/git/blobs/${sha}`);
  return base64ABytes(b.content);
}

async function escribirArchivo(cuenta: CuentaGitHub, camino: string, bytes: Uint8Array, mensaje: string, sha?: string | null) {
  try {
    await api(cuenta, `/repos/${ruta(cuenta.usuario, cuenta.repo)}/contents/${ruta(camino)}`, {
      method: "PUT",
      body: JSON.stringify({ message: mensaje, content: bytesABase64(bytes), ...(sha ? { sha } : {}) }),
    });
  } catch (e) {
    if (e instanceof ErrorGitHub && (e.estado === 409 || e.estado === 422)) throw new ConflictoVersion(e.message);
    throw e;
  }
}

/** Comprueba que la cuenta funciona. Devuelve un mensaje de error o null. */
export async function probarCuenta(cuenta: CuentaGitHub): Promise<string | null> {
  try {
    const r = await api<{ private: boolean; permissions?: { push?: boolean } }>(cuenta, `/repos/${ruta(cuenta.usuario, cuenta.repo)}`);
    if (r.permissions && !r.permissions.push) return "El token puede leer el repositorio pero no escribir en él.";
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** Proyectos guardados en el repositorio de datos (cada uno es una carpeta con datos.json). */
export async function listarProyectosRemotos(cuenta: CuentaGitHub): Promise<{ carpeta: string; nombre: string }[]> {
  const carpetas = (await listar(cuenta, "")).filter((e) => e.type === "dir" && !e.name.startsWith("."));
  const res: { carpeta: string; nombre: string }[] = [];
  for (const c of carpetas) {
    const remoto = remotoGitHub(cuenta, c.name);
    const { registros, version } = await remoto.leer();
    if (!version) continue;
    let nombre = c.name;
    try {
      nombre = (JSON.parse(registros.info.datos ?? "{}") as { nombre?: string }).nombre ?? c.name;
    } catch {
      /* nombre de la carpeta */
    }
    res.push({ carpeta: c.name, nombre });
  }
  return res;
}

const texto = new TextEncoder();
const lector = new TextDecoder();

export function remotoGitHub(cuenta: CuentaGitHub, carpeta: string): Remoto {
  const datos = `${carpeta}/datos.json`;
  const shaImagen = new Map<string, string>();
  return {
    descripcion: `GitHub: ${cuenta.usuario}/${cuenta.repo}/${carpeta}`,
    async leer() {
      const archivo = (await listar(cuenta, carpeta)).find((e) => e.name === "datos.json");
      if (!archivo) return { registros: registrosVacios(), version: null };
      const json = JSON.parse(lector.decode(await leerBlob(cuenta, archivo.sha))) as Partial<Registros>;
      const registros = registrosVacios();
      if (json.info) registros.info = json.info;
      for (const [t, mapa] of Object.entries(json.tablas ?? {})) (registros.tablas as Record<string, unknown>)[t] = mapa;
      return { registros, version: archivo.sha };
    },
    async escribir(registros, version) {
      const contenido = JSON.stringify({ formato: 1, app: "Taller del escritor", ...registros }, null, 1);
      await escribirArchivo(cuenta, datos, texto.encode(contenido), "Sincronización", version);
    },
    async listarImagenes() {
      const archivos = (await listar(cuenta, `${carpeta}/imagenes`)).filter((e) => e.type === "file");
      for (const a of archivos) shaImagen.set(`imagenes/${a.name}`, a.sha);
      return archivos.map((a) => `imagenes/${a.name}`);
    },
    async leerImagen(r) {
      if (!shaImagen.has(r)) await this.listarImagenes();
      const sha = shaImagen.get(r);
      if (!sha) throw new Error(`Falta la imagen ${r} en GitHub`);
      return leerBlob(cuenta, sha);
    },
    async escribirImagen(r, bytes) {
      await escribirArchivo(cuenta, `${carpeta}/${r}`, bytes, `Imagen ${r}`);
    },
  };
}
