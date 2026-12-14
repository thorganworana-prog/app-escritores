import { useEffect, useState } from "react";
import { crearRepoNavegador } from "./data/memoryRepo";
import { elegirCarpeta, enTauri, esMovil } from "./data/plataforma";
import type { Repositorio } from "./data/repo";
import { ProveedorProyecto, useProyecto } from "./store";
import { CalendarioView } from "./views/CalendarioView";
import { CronologiaView } from "./views/CronologiaView";
import { FichasView } from "./views/FichasView";
import { InicioMovil } from "./views/InicioMovil";
import { ManuscritoView } from "./views/ManuscritoView";
import { hace, SincronizacionView } from "./views/SincronizacionView";

type Vista = "manuscrito" | "fichas" | "cronologia" | "ajustes" | "sync";

const RECIENTES = "taller:recientes";
const recientes = (): string[] => JSON.parse(localStorage.getItem(RECIENTES) ?? "[]");
const recordar = (ruta: string) => localStorage.setItem(RECIENTES, JSON.stringify([ruta, ...recientes().filter((r) => r !== ruta)].slice(0, 8)));

export default function App() {
  const [repo, setRepo] = useState<Repositorio | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!enTauri) setRepo(crearRepoNavegador());
  }, []);

  const abrir = async (ruta: string | null) => {
    if (!ruta) return;
    try {
      const { abrirProyecto } = await import("./data/tauriRepo");
      const r = await abrirProyecto(ruta);
      recordar(ruta);
      setError(undefined);
      setRepo(r);
    } catch (e) {
      setError(`No se pudo abrir ${ruta}: ${e}`);
    }
  };

  if (!repo && esMovil) return <InicioMovil onAbierto={setRepo} />;

  if (!repo)
    return (
      <div className="inicio">
        <h1>Taller del escritor</h1>
        <p className="tenue">Cada novela o mundo vive en su propia carpeta. Elige una carpeta vacía para empezar uno nuevo, o una que ya uses para abrirlo.</p>
        <button onClick={async () => abrir(await elegirCarpeta("Elige la carpeta del proyecto"))}>Abrir o crear proyecto…</button>
        {recientes().length > 0 && (
          <>
            <h3>Recientes</h3>
            <ul>
              {recientes().map((r) => (
                <li key={r}>
                  <button className="enlace" onClick={() => abrir(r)}>
                    {r}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    );

  return (
    <ProveedorProyecto key={repo.ubicacion} repo={repo}>
      <Espacio
        onCerrar={
          enTauri
            ? async () => {
                await repo.cerrar();
                setRepo(null);
              }
            : undefined
        }
      />
    </ProveedorProyecto>
  );
}

function Espacio({ onCerrar }: { onCerrar?: () => void }) {
  const { info, error, escenas, fichas, eventos, sync, sincronizar, revision } = useProyecto();
  const [vista, setVista] = useState<Vista>("manuscrito");
  const [fichaSel, setFichaSel] = useState<string>();
  const ir = (v: Vista) => setVista(v);

  const menu: { id: Vista; nombre: string; corto?: string; n?: number }[] = [
    { id: "manuscrito", nombre: "Manuscrito", n: escenas.length },
    { id: "fichas", nombre: "Fichas", n: fichas.length },
    { id: "cronologia", nombre: "Cronología", n: eventos.length },
    { id: "ajustes", nombre: "Calendario y ajustes", corto: "Ajustes" },
    { id: "sync", nombre: "Sincronización", corto: "Nube" },
  ];

  const estadoSync = sync.carpeta ? (
    <button
      className={`estado-sync${sync.error ? " con-error" : ""}`}
      title={sync.error ?? "Sincronizar ahora"}
      disabled={sync.ocupado}
      onClick={sincronizar}
    >
      <span className={sync.ocupado ? "gira" : ""}>⟳</span> {sync.ocupado ? "Sincronizando…" : sync.error ? "Sin sincronizar" : hace(sync.ultima)}
    </button>
  ) : null;

  return (
    <div className="app">
      <header className="cabecera-movil">
        {onCerrar && (
          <button className="icono" onClick={onCerrar} title="Cambiar de proyecto">
            ☰
          </button>
        )}
        <span className="proyecto">{info.nombre}</span>
        {estadoSync}
      </header>
      <nav className="lateral">
        <div className="proyecto">{info.nombre}</div>
        {menu.map((m) => (
          <button key={m.id} className={vista === m.id ? "activa" : ""} onClick={() => ir(m.id)}>
            <span className="largo">{m.nombre}</span>
            <span className="corto">{m.corto ?? m.nombre}</span>
            {m.n !== undefined && <span className="contador">{m.n}</span>}
          </button>
        ))}
        <div className="proximamente">
          <span>Próximamente</span>
          <span>Relaciones</span>
          <span>Genealogía</span>
          <span>Referencias</span>
          <span>Mapas</span>
        </div>
        {onCerrar && (
          <button className="secundario cerrar" onClick={onCerrar}>
            Cambiar de proyecto
          </button>
        )}
        {estadoSync && <div className="pie-sync">{estadoSync}</div>}
        {!enTauri && <div className="aviso">Modo navegador: los datos se guardan solo en este navegador.</div>}
        {error && <div className="error">{error}</div>}
      </nav>
      <main key={vista === "ajustes" ? revision : undefined}>
        {vista === "manuscrito" && <ManuscritoView />}
        {vista === "fichas" && <FichasView seleccion={fichaSel} onSeleccion={setFichaSel} />}
        {vista === "cronologia" && <CronologiaView onAbrirFicha={(id) => (setFichaSel(id), setVista("fichas"))} />}
        {vista === "ajustes" && <CalendarioView />}
        {vista === "sync" && <SincronizacionView />}
      </main>
    </div>
  );
}
