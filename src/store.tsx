import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Repositorio } from "./data/repo";
import type { CampoDef, Capitulo, Escena, Evento, Ficha, InfoProyecto } from "./domain/types";

// Estado del proyecto abierto. Todo se carga en memoria al abrir
// y cada cambio se guarda al momento en el repositorio.

interface Datos {
  info: InfoProyecto;
  campos: CampoDef[];
  fichas: Ficha[];
  capitulos: Capitulo[];
  escenas: Escena[];
  eventos: Evento[];
}

type Clave = "campos" | "fichas" | "capitulos" | "escenas" | "eventos";

interface Proyecto extends Datos {
  repo: Repositorio;
  guardarInfo(info: InfoProyecto): Promise<void>;
  guardar<K extends Clave>(clave: K, obj: Datos[K][number]): Promise<void>;
  borrar(clave: Clave, id: string): Promise<void>;
  /** Último error al guardar, para avisar en la barra de estado. */
  error?: string;
}

const Ctx = createContext<Proyecto | null>(null);

export function useProyecto(): Proyecto {
  const p = useContext(Ctx);
  if (!p) throw new Error("useProyecto fuera de ProveedorProyecto");
  return p;
}

export function ProveedorProyecto({ repo, children }: { repo: Repositorio; children: ReactNode }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [info, campos, fichas, capitulos, escenas, eventos] = await Promise.all([
        repo.leerInfo(),
        repo.campos.listar(),
        repo.fichas.listar(),
        repo.capitulos.listar(),
        repo.escenas.listar(),
        repo.eventos.listar(),
      ]);
      if (vivo) setDatos({ info, campos, fichas, capitulos, escenas, eventos });
    })().catch((e) => setError(String(e)));
    return () => {
      vivo = false;
    };
  }, [repo]);

  const conError = useCallback(async (p: Promise<void>) => {
    try {
      await p;
      setError(undefined);
    } catch (e) {
      setError(`No se pudo guardar: ${e}`);
    }
  }, []);

  const guardar = useCallback(
    async <K extends Clave>(clave: K, obj: Datos[K][number]) => {
      setDatos((d) => d && { ...d, [clave]: [...(d[clave] as { id: string }[]).filter((x) => x.id !== obj.id), obj] });
      await conError((repo[clave] as Repositorio[K]).guardar(obj as never));
    },
    [repo, conError],
  );

  const borrar = useCallback(
    async (clave: Clave, id: string) => {
      setDatos((d) => d && { ...d, [clave]: (d[clave] as { id: string }[]).filter((x) => x.id !== id) });
      await conError(repo[clave].borrar(id));
    },
    [repo, conError],
  );

  const guardarInfo = useCallback(
    async (info: InfoProyecto) => {
      setDatos((d) => d && { ...d, info });
      await conError(repo.guardarInfo(info));
    },
    [repo, conError],
  );

  if (!datos) return <div className="cargando">{error ?? "Abriendo proyecto…"}</div>;
  return <Ctx.Provider value={{ ...datos, repo, guardar, borrar, guardarInfo, error }}>{children}</Ctx.Provider>;
}

/** Llama a `fn` cuando `valor` deja de cambiar durante `ms` milisegundos. */
export function useAutoguardado<T>(valor: T, fn: (v: T) => void, ms = 800) {
  useEffect(() => {
    const t = setTimeout(() => fn(valor), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
}
