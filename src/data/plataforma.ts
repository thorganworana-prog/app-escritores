// Diferencias entre la app de Mac (Tauri) y el modo de pruebas en el navegador.

export const enTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function elegirCarpeta(titulo: string): Promise<string | null> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const r = await open({ directory: true, multiple: false, title: titulo });
  return typeof r === "string" ? r : null;
}

export async function elegirImagen(): Promise<{ nombre: string; bytes: Uint8Array } | null> {
  if (enTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { readFile } = await import("@tauri-apps/plugin-fs");
    const r = await open({ multiple: false, filters: [{ name: "Imágenes", extensions: ["png", "jpg", "jpeg", "gif", "webp"] }] });
    if (typeof r !== "string") return null;
    return { nombre: r.split(/[\\/]/).pop() ?? "imagen", bytes: await readFile(r) };
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = async () => {
      const f = input.files?.[0];
      resolve(f ? { nombre: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : null);
    };
    input.click();
  });
}

export async function guardarArchivo(nombreSugerido: string, bytes: Uint8Array, extension: string): Promise<boolean> {
  if (enTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeFile } = await import("@tauri-apps/plugin-fs");
    const ruta = await save({ defaultPath: nombreSugerido, filters: [{ name: extension.toUpperCase(), extensions: [extension] }] });
    if (!ruta) return false;
    await writeFile(ruta, bytes);
    return true;
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart]));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombreSugerido;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/** La app corre en el móvil (Android). Allí no hay selector de carpetas: los proyectos viven dentro de la app. */
export const esMovil = enTauri && /Android|iPhone|iPad/i.test(navigator.userAgent);

/** Carpeta donde el móvil guarda sus proyectos (una subcarpeta por proyecto). */
export async function carpetaProyectosMovil(): Promise<string> {
  const { appDataDir, join } = await import("@tauri-apps/api/path");
  const { mkdir } = await import("@tauri-apps/plugin-fs");
  const dir = await join(await appDataDir(), "proyectos");
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function listarProyectosMovil(): Promise<{ carpeta: string; ruta: string }[]> {
  const { join } = await import("@tauri-apps/api/path");
  const { readDir } = await import("@tauri-apps/plugin-fs");
  const base = await carpetaProyectosMovil();
  const entradas = await readDir(base);
  return Promise.all(entradas.filter((e) => e.isDirectory).map(async (e) => ({ carpeta: e.name, ruta: await join(base, e.name) })));
}
