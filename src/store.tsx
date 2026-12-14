import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Repositorio } from "./data/repo";
import { leerCuenta, remotoGitHub } from "./sync/github";
import { AJUSTE_ULTIMA, sincronizar, type Informe } from "./sync/sincronizar";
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

export const AJUSTE_REMOTO = "remoto";

export interface EstadoSync {
  /** Carpeta del proyecto en el repositorio de datos, si está conectado. */
  carpeta?: string;
  ocupado: boolean;
  ultima?: number;
  error?: string;
  informe?: Informe;
}

interface Proyecto extends Datos {
  repo: Repositorio;
  guardarInfo(info: InfoProyecto): Promise<void>;
  guardar<K extends Clave>(clave: K, obj: Datos[K][number]): Promise<void>;
  borrar(clave: Clave, id: string): Promise<void>;
  /** Último error al guardar, para avisar en la barra de estado. */
  error?: string;
  sync: EstadoSync;
  /** Sincroniza ahora con el móvil / el Mac a través de GitHub. */
  sincronizar(): Promise<void>;
  /** Conecta (o desconecta, con undefined) el proyecto a una carpeta del repositorio de datos. */
  conectar(carpeta: string | undefined): Promise<void>;
  /** Cambia cada vez que llegan datos de otro dispositivo, para refrescar las vistas. */
  revision: number;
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

  const [sync, setSync] = useState<EstadoSync>({ ocupado: false });
  const [revision, setRevision] = useState(0);

  const cargar = useCallback(async () => {
    const [info, campos, fichas, capitulos, escenas, eventos] = await Promise.all([
      repo.leerInfo(),
      repo.campos.listar(),
      repo.fichas.listar(),
      repo.capitulos.listar(),
      repo.escenas.listar(),
      repo.eventos.listar(),
    ]);
    return { info, campos, fichas, capitulos, escenas, eventos };
  }, [repo]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const d = await cargar();
      const carpeta = await repo.leerAjuste(AJUSTE_REMOTO);
      const ultima = Number((await repo.leerAjuste(AJUSTE_ULTIMA)) ?? 0) || undefined;
      if (!vivo) return;
      setDatos(d);
      setSync({ ocupado: false, carpeta, ultima });
    })().catch((e) => setError(String(e)));
    return () => {
      vivo = false;
    };
  }, [repo, cargar]);

  // --- Sincronización ---
  const enCurso = useRef(false);
  const pendiente = useRef<ReturnType<typeof setTimeout>>(undefined);

  const sincronizarAhora = useCallback(async () => {
    const carpeta = await repo.leerAjuste(AJUSTE_REMOTO);
    const cuenta = leerCuenta();
    if (!carpeta || !cuenta || enCurso.current) return;
    enCurso.current = true;
    clearTimeout(pendiente.current);
    setSync((s) => ({ ...s, carpeta, ocupado: true, error: undefined }));
    try {
      const informe = await sincronizar(repo, remotoGitHub(cuenta, carpeta));
      if (informe.recibidos > 0) {
        setDatos(await cargar());
        setRevision((r) => r + 1);
      }
      setSync({ carpeta, ocupado: false, ultima: informe.cuando, informe });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setSync((s) => ({ ...s, ocupado: false, error: /fetch|network|red/i.test(msg) ? "Sin conexión a internet. Se intentará más tarde." : msg }));
    } finally {
      enCurso.current = false;
    }
  }, [repo, cargar]);

  /** Tras un cambio, sincroniza al cabo de un minuto sin más cambios. */
  const programar = useCallback(() => {
    clearTimeout(pendiente.current);
    pendiente.current = setTimeout(() => void sincronizarAhora(), 60_000);
  }, [sincronizarAhora]);

  // Al abrir el proyecto y al salir de la app (o cambiar de ventana en el móvil).
  const listo = datos !== null;
  useEffect(() => {
    if (!listo) return;
    void sincronizarAhora();
    const alOcultar = () => document.visibilityState === "hidden" && void sincronizarAhora();
    document.addEventListener("visibilitychange", alOcultar);
    return () => {
      document.removeEventListener("visibilitychange", alOcultar);
      clearTimeout(pendiente.current);
    };
  }, [listo, sincronizarAhora]);

  const conectar = useCallback(
    async (carpeta: string | undefined) => {
      await repo.guardarAjuste(AJUSTE_REMOTO, carpeta ?? "");
      setSync({ ocupado: false, carpeta: carpeta || undefined });
      if (carpeta) await sincronizarAhora();
    },
    [repo, sincronizarAhora],
  );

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
      programar();
    },
    [repo, conError, programar],
  );

  const borrar = useCallback(
    async (clave: Clave, id: string) => {
      setDatos((d) => d && { ...d, [clave]: (d[clave] as { id: string }[]).filter((x) => x.id !== id) });
      await conError(repo[clave].borrar(id));
      programar();
    },
    [repo, conError, programar],
  );

  const guardarInfo = useCallback(
    async (info: InfoProyecto) => {
      setDatos((d) => d && { ...d, info });
      await conError(repo.guardarInfo(info));
      programar();
    },
    [repo, conError, programar],
  );

  if (!datos) return <div className="cargando">{error ?? "Abriendo proyecto…"}</div>;
  return <Ctx.Provider value={{ ...datos, repo, guardar, borrar, guardarInfo, error, sync, sincronizar: sincronizarAhora, conectar, revision }}>{children}</Ctx.Provider>;
}

/** Llama a `fn` cuando `valor` deja de cambiar durante `ms` milisegundos. */
export function useAutoguardado<T>(valor: T, fn: (v: T) => void, ms = 800) {
  useEffect(() => {
    const t = setTimeout(() => fn(valor), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
}
