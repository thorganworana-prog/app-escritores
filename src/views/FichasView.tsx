import { useEffect, useMemo, useState } from "react";
import { FechaInput } from "../components/FechaInput";
import { Imagen } from "../components/Imagen";
import { elegirImagen } from "../data/plataforma";
import { nuevoId } from "../data/repo";
import { edad, formatearFecha, parsearFecha } from "../domain/calendar";
import { TIPOS_FICHA, type CampoDef, type Ficha, type TipoCampo, type TipoFicha } from "../domain/types";
import { useAutoguardado, useProyecto } from "../store";

export function FichasView({ seleccion, onSeleccion }: { seleccion?: string; onSeleccion(id?: string): void }) {
  const { fichas, guardar, revision } = useProyecto();
  const [tipo, setTipo] = useState<TipoFicha>("personaje");
  const [busca, setBusca] = useState("");
  const [editandoCampos, setEditandoCampos] = useState(false);

  const actual = fichas.find((f) => f.id === seleccion);
  useEffect(() => {
    if (actual && actual.tipo !== tipo) setTipo(actual.tipo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual?.id]);

  const lista = fichas
    .filter((f) => f.tipo === tipo && f.nombre.toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  const nueva = async () => {
    const f: Ficha = { id: nuevoId(), tipo, nombre: `Nuevo ${TIPOS_FICHA.find((t) => t.id === tipo)!.nombre.toLowerCase()}`, campos: {}, actualizado: Date.now() };
    await guardar("fichas", f);
    onSeleccion(f.id);
    setEditandoCampos(false);
  };

  return (
    <div className={`dos-columnas${actual || editandoCampos ? " con-seleccion" : ""}`}>
      <aside className="lista">
        <div className="pestanas">
          {TIPOS_FICHA.map((t) => (
            <button key={t.id} className={t.id === tipo ? "activa" : ""} onClick={() => setTipo(t.id)}>
              {t.plural}
              <span className="contador">{fichas.filter((f) => f.tipo === t.id).length}</span>
            </button>
          ))}
        </div>
        <input className="buscar" placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <ul>
          {lista.map((f) => (
            <li key={f.id} className={f.id === seleccion ? "activa" : ""} onClick={() => (onSeleccion(f.id), setEditandoCampos(false))}>
              <Imagen ruta={f.imagen} className="miniatura" />
              <span>{f.nombre}</span>
            </li>
          ))}
        </ul>
        <div className="acciones">
          <button onClick={nueva}>+ Nuevo</button>
          <button className="secundario" onClick={() => setEditandoCampos((v) => !v)}>
            {editandoCampos ? "Cerrar campos" : "Editar campos"}
          </button>
        </div>
      </aside>
      <section className="detalle">
        {(actual || editandoCampos) && (
          <button className="volver" onClick={() => (onSeleccion(undefined), setEditandoCampos(false))}>
            ← Fichas
          </button>
        )}
        {editandoCampos ? (
          <EditorCampos tipo={tipo} />
        ) : actual ? (
          <EditorFicha key={actual.id + revision} ficha={actual} onBorrada={() => onSeleccion(undefined)} />
        ) : (
          <p className="vacio">Elige una ficha o crea una nueva.</p>
        )}
      </section>
    </div>
  );
}

function EditorFicha({ ficha, onBorrada }: { ficha: Ficha; onBorrada(): void }) {
  const { campos, fichas, info, guardar, borrar, repo, eventos } = useProyecto();
  const [borrador, setBorrador] = useState(ficha);
  useAutoguardado(borrador, (f) => f !== ficha && guardar("fichas", { ...f, actualizado: Date.now() }));

  const suyos = campos.filter((c) => c.tipoFicha === ficha.tipo && !c.oculto).sort((a, b) => a.orden - b.orden);
  const grupos = [...new Set(suyos.map((c) => c.grupo))];
  const set = (id: string, v: string | undefined) =>
    setBorrador((b) => {
      const campos = { ...b.campos };
      if (v === undefined || v === "") delete campos[id];
      else campos[id] = v;
      return { ...b, campos };
    });

  const nac = parsearFecha(borrador.campos["personaje.nacimiento"]);
  const muerte = parsearFecha(borrador.campos["personaje.muerte"]);
  const apariciones = eventos.filter((e) => e.fichas.includes(ficha.id) || e.lugarId === ficha.id);

  const ponerImagen = async () => {
    const img = await elegirImagen();
    if (!img) return;
    const ruta = await repo.guardarImagen(img.nombre, img.bytes);
    setBorrador((b) => ({ ...b, imagen: ruta }));
  };

  return (
    <div className="ficha">
      <header>
        <button className="retrato" onClick={ponerImagen} title="Cambiar imagen">
          <Imagen ruta={borrador.imagen} className="retrato-img" />
        </button>
        <div>
          <input className="titulo" value={borrador.nombre} onChange={(e) => setBorrador({ ...borrador, nombre: e.target.value })} />
          <div className="tenue">
            {TIPOS_FICHA.find((t) => t.id === ficha.tipo)?.nombre}
            {nac && ` · nace el ${formatearFecha(info.calendario, nac)}`}
            {nac && muerte && ` · muere a los ${edad(nac, muerte)} años`}
          </div>
        </div>
        <button
          className="peligro"
          onClick={async () => {
            if (confirm(`¿Borrar "${ficha.nombre}"?`)) {
              await borrar("fichas", ficha.id);
              onBorrada();
            }
          }}
        >
          Borrar
        </button>
      </header>
      {grupos.map((g) => (
        <fieldset key={g}>
          <legend>{g}</legend>
          {suyos
            .filter((c) => c.grupo === g)
            .map((c) => (
              <label key={c.id} className={c.tipo === "parrafo" ? "ancho" : ""}>
                <span>{c.nombre}</span>
                <CampoInput campo={c} valor={borrador.campos[c.id]} onChange={(v) => set(c.id, v)} fichas={fichas} yo={ficha.id} />
              </label>
            ))}
        </fieldset>
      ))}
      {apariciones.length > 0 && (
        <fieldset>
          <legend>En la cronología</legend>
          <ul className="simple">
            {apariciones.map((e) => (
              <li key={e.id}>
                {formatearFecha(info.calendario, e.inicio)}: {e.titulo}
              </li>
            ))}
          </ul>
        </fieldset>
      )}
    </div>
  );
}

function CampoInput({ campo, valor, onChange, fichas, yo }: { campo: CampoDef; valor?: string; onChange(v?: string): void; fichas: Ficha[]; yo: string }) {
  const { info } = useProyecto();
  switch (campo.tipo) {
    case "parrafo":
      return <textarea rows={3} value={valor ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "fecha":
      return <FechaInput cal={info.calendario} valor={parsearFecha(valor)} onChange={(f) => onChange(f && JSON.stringify(f))} />;
    case "ficha":
      return (
        <select value={valor ?? ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {TIPOS_FICHA.map((t) => (
            <optgroup key={t.id} label={t.plural}>
              {fichas
                .filter((f) => f.tipo === t.id && f.id !== yo)
                .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nombre}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      );
    default:
      return <input value={valor ?? ""} onChange={(e) => onChange(e.target.value)} />;
  }
}

const NOMBRES_TIPO: Record<TipoCampo, string> = { texto: "Texto corto", parrafo: "Párrafo", fecha: "Fecha del mundo", ficha: "Enlace a ficha" };

function EditorCampos({ tipo }: { tipo: TipoFicha }) {
  const { campos, guardar, borrar } = useProyecto();
  const suyos = useMemo(() => campos.filter((c) => c.tipoFicha === tipo).sort((a, b) => a.orden - b.orden), [campos, tipo]);
  const mover = async (i: number, d: number) => {
    const a = suyos[i], b = suyos[i + d];
    if (!a || !b) return;
    await guardar("campos", { ...a, orden: b.orden });
    await guardar("campos", { ...b, orden: a.orden });
  };
  const nuevo = () =>
    guardar("campos", {
      id: `${tipo}.${nuevoId()}`,
      tipoFicha: tipo,
      grupo: suyos.at(-1)?.grupo ?? "General",
      nombre: "Nuevo campo",
      tipo: "texto",
      orden: (suyos.at(-1)?.orden ?? 0) + 1,
      oculto: false,
    });

  return (
    <div className="campos-editor">
      <h2>Campos de {TIPOS_FICHA.find((t) => t.id === tipo)?.plural.toLowerCase()}</h2>
      <p className="tenue">Los cambios valen para todas las fichas de este tipo. Ocultar un campo no borra lo escrito.</p>
      <table>
        <thead>
          <tr>
            <th>Grupo</th>
            <th>Nombre</th>
            <th>Tipo</th>
            <th>Visible</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {suyos.map((c, i) => (
            <tr key={c.id} className={c.oculto ? "oculto" : ""}>
              <td>
                <input value={c.grupo} onChange={(e) => guardar("campos", { ...c, grupo: e.target.value })} />
              </td>
              <td>
                <input value={c.nombre} onChange={(e) => guardar("campos", { ...c, nombre: e.target.value })} />
              </td>
              <td>
                <select value={c.tipo} onChange={(e) => guardar("campos", { ...c, tipo: e.target.value as TipoCampo })}>
                  {Object.entries(NOMBRES_TIPO).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <input type="checkbox" checked={!c.oculto} onChange={(e) => guardar("campos", { ...c, oculto: !e.target.checked })} />
              </td>
              <td className="botones">
                <button className="icono" onClick={() => mover(i, -1)} title="Subir">↑</button>
                <button className="icono" onClick={() => mover(i, 1)} title="Bajar">↓</button>
                <button className="icono" title="Borrar campo" onClick={() => confirm(`¿Borrar el campo "${c.nombre}"?`) && borrar("campos", c.id)}>
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={nuevo}>+ Añadir campo</button>
    </div>
  );
}
