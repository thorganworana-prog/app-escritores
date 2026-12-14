import { describe, expect, it } from "vitest";
import type { Repositorio } from "../data/repo";
import { ConflictoVersion, type Remoto } from "./github";
import { registrosVacios, type Registros } from "./registros";
import { sincronizar } from "./sincronizar";

// Dispositivo de prueba: solo lo que usa la sincronización.
function dispositivo() {
  const regs = registrosVacios();
  const imgs = new Map<string, Uint8Array>();
  const ajustes = new Map<string, string>();
  const repo = {
    async leerRegistros() {
      return structuredClone(regs);
    },
    async aplicarRegistros(cambios) {
      for (const c of cambios) {
        if (c.tabla === "info") regs.info = c.registro;
        else regs.tablas[c.tabla][c.id] = c.registro;
      }
    },
    async listarImagenes() {
      return [...imgs.keys()];
    },
    async leerImagen(r: string) {
      return imgs.get(r) ?? null;
    },
    async escribirImagen(r: string, b: Uint8Array) {
      imgs.set(r, b);
    },
    async leerAjuste(k: string) {
      return ajustes.get(k);
    },
    async guardarAjuste(k: string, v: string) {
      ajustes.set(k, v);
    },
  } as Partial<Repositorio> as Repositorio;
  const escribir = (tabla: "fichas" | "escenas", id: string, obj: unknown) =>
    (regs.tablas[tabla][id] = { datos: obj === null ? null : JSON.stringify(obj), actualizado: Date.now() });
  return { repo, regs, imgs, escribir };
}

function nube(): Remoto & { estado: Registros | null; escrituras: number; interferir?: () => void } {
  const imgs = new Map<string, Uint8Array>();
  let version = 0;
  const n = {
    estado: null as Registros | null,
    escrituras: 0,
    interferir: undefined as undefined | (() => void),
    descripcion: "nube de prueba",
    async leer() {
      return { registros: structuredClone(n.estado ?? registrosVacios()), version: n.estado ? String(version) : null };
    },
    async escribir(r: Registros, v: string | null) {
      if (n.interferir) {
        n.interferir();
        n.interferir = undefined;
      }
      if (v !== (n.estado ? String(version) : null)) throw new ConflictoVersion("otra versión");
      n.estado = structuredClone(r);
      version++;
      n.escrituras++;
    },
    async listarImagenes() {
      return [...imgs.keys()];
    },
    async leerImagen(r: string) {
      return imgs.get(r)!;
    },
    async escribirImagen(r: string, b: Uint8Array) {
      imgs.set(r, b);
    },
  };
  return n;
}

describe("sincronizar", () => {
  it("lleva fichas, borrados e imágenes del Mac al móvil", async () => {
    const mac = dispositivo();
    const movil = dispositivo();
    const remoto = nube();
    mac.escribir("fichas", "kael", { id: "kael", nombre: "Kael" });
    mac.escribir("fichas", "sobra", { id: "sobra" });
    mac.imgs.set("imagenes/1-kael.png", new Uint8Array([1, 2, 3]));

    await sincronizar(mac.repo, remoto);
    const inf = await sincronizar(movil.repo, remoto);
    expect(inf.recibidos).toBe(2);
    expect(inf.imagenesBajadas).toBe(1);
    expect(movil.imgs.get("imagenes/1-kael.png")).toEqual(new Uint8Array([1, 2, 3]));

    await new Promise((r) => setTimeout(r, 5));
    movil.escribir("fichas", "sobra", null);
    await sincronizar(movil.repo, remoto);
    await sincronizar(mac.repo, remoto);
    expect(mac.regs.tablas.fichas.sobra.datos).toBeNull();
    expect(mac.regs.tablas.fichas.kael.datos).toContain("Kael");
  });

  it("no escribe en la nube si no hay nada nuevo", async () => {
    const mac = dispositivo();
    const remoto = nube();
    mac.escribir("fichas", "a", { id: "a" });
    await sincronizar(mac.repo, remoto);
    await sincronizar(mac.repo, remoto);
    expect(remoto.escrituras).toBe(1);
  });

  it("reintenta si otro dispositivo sube a la vez", async () => {
    const mac = dispositivo();
    const movil = dispositivo();
    const remoto = nube();
    movil.escribir("fichas", "m", { id: "m" });
    await sincronizar(movil.repo, remoto);
    mac.escribir("fichas", "a", { id: "a" });
    movil.escribir("fichas", "b", { id: "b" });
    remoto.interferir = () => void sincronizar(movil.repo, remoto);
    await sincronizar(mac.repo, remoto);
    await sincronizar(movil.repo, remoto);
    expect(Object.keys(remoto.estado!.tablas.fichas).sort()).toEqual(["a", "b", "m"]);
    expect(Object.keys(movil.regs.tablas.fichas).sort()).toEqual(["a", "b", "m"]);
  });
});
