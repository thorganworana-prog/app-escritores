import { useState } from "react";
import { slug } from "../data/repo";
import { guardarCuenta, leerCuenta, probarCuenta, type CuentaGitHub } from "../sync/github";
import { useProyecto } from "../store";

// Conexión del proyecto con el repositorio de datos de GitHub, que comparten el Mac y el móvil.

export function hace(ms?: number): string {
  if (!ms) return "nunca";
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return "hace un momento";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return new Date(ms).toLocaleString("es");
}

/** Formulario de la cuenta de GitHub. Se guarda en este dispositivo y sirve para todos los proyectos. */
export function CuentaForm({ onGuardada }: { onGuardada?(c: CuentaGitHub): void }) {
  const previa = leerCuenta();
  const [c, setC] = useState<CuentaGitHub>(previa ?? { usuario: "thorganworana-prog", repo: "taller-datos", token: "" });
  const [estado, setEstado] = useState<string>();
  const [probando, setProbando] = useState(false);

  const guardar = async () => {
    setProbando(true);
    setEstado(undefined);
    const limpia = { usuario: c.usuario.trim(), repo: c.repo.trim(), token: c.token.trim() };
    const error = await probarCuenta(limpia);
    setProbando(false);
    if (error) return setEstado(error);
    guardarCuenta(limpia);
    setEstado("Conectado.");
    onGuardada?.(limpia);
  };

  return (
    <div className="cuenta">
      <details open={!previa}>
        <summary>Cómo prepararlo (una sola vez)</summary>
        <ol>
          <li>
            En GitHub, crea un repositorio <strong>privado</strong> nuevo, por ejemplo <code>taller-datos</code>. Ahí se guardarán tus
            proyectos y su historial.
          </li>
          <li>
            Ve a Settings → Developer settings → Personal access tokens → <strong>Fine-grained tokens</strong> → Generate new token.
          </li>
          <li>
            En «Repository access» elige <em>Only select repositories</em> y marca solo <code>taller-datos</code>. En «Permissions» pon{" "}
            <strong>Contents: Read and write</strong>. Caducidad: la más larga que te deje.
          </li>
          <li>Copia el token y pégalo aquí. Haz lo mismo en el Mac y en el móvil (puedes usar el mismo token).</li>
        </ol>
      </details>
      <label>
        <span>Usuario de GitHub</span>
        <input value={c.usuario} onChange={(e) => setC({ ...c, usuario: e.target.value })} autoCapitalize="off" autoCorrect="off" />
      </label>
      <label>
        <span>Repositorio de datos</span>
        <input value={c.repo} onChange={(e) => setC({ ...c, repo: e.target.value })} autoCapitalize="off" autoCorrect="off" />
      </label>
      <label>
        <span>Token</span>
        <input type="password" value={c.token} placeholder="github_pat_…" onChange={(e) => setC({ ...c, token: e.target.value })} />
      </label>
      <div className="fila-botones">
        <button onClick={guardar} disabled={probando || !c.usuario || !c.repo || !c.token}>
          {probando ? "Comprobando…" : "Guardar y comprobar"}
        </button>
        {previa && (
          <button
            className="peligro"
            onClick={() => {
              guardarCuenta(null);
              setC({ ...c, token: "" });
              setEstado("Cuenta quitada de este dispositivo.");
            }}
          >
            Quitar
          </button>
        )}
      </div>
      {estado && <p className={estado === "Conectado." ? "ok" : "error"}>{estado}</p>}
    </div>
  );
}

export function SincronizacionView() {
  const { info, sync, sincronizar, conectar } = useProyecto();
  const [cuenta, setCuenta] = useState(leerCuenta());
  const [carpeta, setCarpeta] = useState(sync.carpeta ?? slug(info.nombre).toLowerCase());
  const inf = sync.informe;

  return (
    <div className="ajustes">
      <section>
        <h2>Sincronización con el móvil</h2>
        <p className="tenue">
          El Mac y el móvil guardan el proyecto en un repositorio privado de tu GitHub. Cada uno sube sus cambios y baja los del otro al
          abrir el proyecto, un minuto después de cada cambio, al salir de la app y cuando pulsas «Sincronizar». Si escribes la misma
          escena en los dos sitios sin sincronizar, se guarda la más reciente y la otra queda como «copia en conflicto».
        </p>
      </section>

      <section>
        <h3>1. Cuenta de GitHub en este dispositivo</h3>
        <CuentaForm onGuardada={setCuenta} />
      </section>

      <section>
        <h3>2. Este proyecto</h3>
        {sync.carpeta ? (
          <>
            <p>
              Conectado a <code>{cuenta ? `${cuenta.usuario}/${cuenta.repo}/` : ""}{sync.carpeta}</code>. Última sincronización:{" "}
              {hace(sync.ultima)}.
            </p>
            {inf && (
              <p className="tenue">
                {inf.recibidos ? `${inf.recibidos} cambios recibidos. ` : "Nada nuevo que recibir. "}
                {inf.enviados ? "Cambios enviados. " : ""}
                {inf.imagenesSubidas ? `${inf.imagenesSubidas} imágenes subidas. ` : ""}
                {inf.imagenesBajadas ? `${inf.imagenesBajadas} imágenes descargadas. ` : ""}
                {inf.conflictos ? `${inf.conflictos} escenas en conflicto: busca «copia en conflicto» en el manuscrito.` : ""}
              </p>
            )}
            {sync.error && <p className="error">{sync.error}</p>}
            <div className="fila-botones">
              <button onClick={sincronizar} disabled={sync.ocupado || !cuenta}>
                {sync.ocupado ? "Sincronizando…" : "Sincronizar ahora"}
              </button>
              <button className="secundario" onClick={() => conectar(undefined)}>
                Desconectar
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="tenue">
              Nombre de la carpeta del proyecto dentro del repositorio. En el móvil aparecerá para descargarlo.
            </p>
            <label>
              <span>Carpeta</span>
              <input value={carpeta} onChange={(e) => setCarpeta(e.target.value)} autoCapitalize="off" />
            </label>
            <button onClick={() => conectar(slug(carpeta).toLowerCase())} disabled={!cuenta || !carpeta.trim()}>
              Conectar y subir el proyecto
            </button>
            {!cuenta && <p className="tenue">Primero guarda la cuenta de GitHub (paso 1).</p>}
          </>
        )}
      </section>
    </div>
  );
}
