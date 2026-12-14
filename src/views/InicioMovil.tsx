import { useEffect, useState } from "react";
import { carpetaProyectosMovil, listarProyectosMovil } from "../data/plataforma";
import { slug, type Repositorio } from "../data/repo";
import { leerCuenta, listarProyectosRemotos, remotoGitHub } from "../sync/github";
import { sincronizar } from "../sync/sincronizar";
import { AJUSTE_REMOTO } from "../store";
import { CuentaForm } from "./SincronizacionView";

// Pantalla de inicio en el móvil: proyectos guardados en el teléfono y proyectos en GitHub para descargar.

export function InicioMovil({ onAbierto }: { onAbierto(r: Repositorio): void }) {
  const [cuenta, setCuenta] = useState(leerCuenta());
  const [locales, setLocales] = useState<{ carpeta: string; ruta: string; nombre: string }[]>([]);
  const [remotos, setRemotos] = useState<{ carpeta: string; nombre: string }[] | null>(null);
  const [ocupado, setOcupado] = useState<string>();
  const [error, setError] = useState<string>();
  const [nuevo, setNuevo] = useState("");

  useEffect(() => {
    (async () => {
      const { abrirProyecto } = await import("../data/tauriRepo");
      const lista = [];
      for (const p of await listarProyectosMovil()) {
        try {
          const r = await abrirProyecto(p.ruta);
          lista.push({ ...p, nombre: (await r.leerInfo()).nombre });
          await r.cerrar();
        } catch {
          // Descarga a medias: se ignora y se puede volver a descargar.
        }
      }
      setLocales(lista);
    })().catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    if (!cuenta) return;
    setRemotos(null);
    listarProyectosRemotos(cuenta)
      .then(setRemotos)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [cuenta]);

  const abrir = async (ruta: string) => {
    const { abrirProyecto } = await import("../data/tauriRepo");
    onAbierto(await abrirProyecto(ruta));
  };

  const descargar = async (carpeta: string, nombre: string) => {
    if (!cuenta) return;
    setOcupado(`Descargando «${nombre}»…`);
    setError(undefined);
    const { join } = await import("@tauri-apps/api/path");
    const { remove } = await import("@tauri-apps/plugin-fs");
    const { abrirProyecto } = await import("../data/tauriRepo");
    const ruta = await join(await carpetaProyectosMovil(), carpeta);
    let r: Repositorio | undefined;
    try {
      r = await abrirProyecto(ruta, nombre, true);
      await r.guardarAjuste(AJUSTE_REMOTO, carpeta);
      await sincronizar(r, remotoGitHub(cuenta, carpeta));
      onAbierto(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      await r?.cerrar().catch(() => undefined);
      await remove(ruta, { recursive: true }).catch(() => undefined);
    } finally {
      setOcupado(undefined);
    }
  };

  const crear = async () => {
    const nombre = nuevo.trim();
    if (!nombre) return;
    const { join } = await import("@tauri-apps/api/path");
    const { abrirProyecto } = await import("../data/tauriRepo");
    onAbierto(await abrirProyecto(await join(await carpetaProyectosMovil(), slug(nombre).toLowerCase()), nombre));
  };

  const enTelefono = new Set(locales.map((l) => l.carpeta));
  const paraDescargar = (remotos ?? []).filter((r) => !enTelefono.has(r.carpeta));

  return (
    <div className="inicio movil">
      <h1>Taller del escritor</h1>
      {ocupado && <p className="ok">{ocupado}</p>}
      {error && <p className="error">{error}</p>}

      {locales.length > 0 && (
        <>
          <h3>En este teléfono</h3>
          <ul className="tarjetas">
            {locales.map((p) => (
              <li key={p.ruta}>
                <button className="tarjeta" onClick={() => abrir(p.ruta)}>
                  {p.nombre}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {cuenta ? (
        <>
          <h3>En GitHub</h3>
          {remotos === null ? (
            <p className="tenue">Buscando proyectos…</p>
          ) : paraDescargar.length === 0 ? (
            <p className="tenue">
              {remotos.length ? "Ya tienes todos en el teléfono." : "Aún no hay proyectos. En el Mac, abre uno y conéctalo en «Sincronización»."}
            </p>
          ) : (
            <ul className="tarjetas">
              {paraDescargar.map((p) => (
                <li key={p.carpeta}>
                  <button className="tarjeta secundario" disabled={!!ocupado} onClick={() => descargar(p.carpeta, p.nombre)}>
                    ⬇ {p.nombre}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          <h3>Conectar con el Mac</h3>
          <p className="tenue">Para traer tus proyectos del Mac, conecta la misma cuenta de GitHub que usas allí.</p>
          <CuentaForm onGuardada={setCuenta} />
        </>
      )}

      <h3>Proyecto nuevo</h3>
      <div className="fila-botones">
        <input placeholder="Título" value={nuevo} onChange={(e) => setNuevo(e.target.value)} />
        <button onClick={crear} disabled={!nuevo.trim()}>
          Crear
        </button>
      </div>
    </div>
  );
}
