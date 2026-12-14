import { useEffect, useMemo, useRef, useState } from "react";
import { FechaInput } from "../components/FechaInput";
import { nuevoId } from "../data/repo";
import { aNumeroDeDia, desdeNumeroDeDia, diasBase, formatearAno, formatearFecha, parsearFecha } from "../domain/calendar";
import type { Calendario, Evento, FechaMundo } from "../domain/types";
import { useAutoguardado, useProyecto } from "../store";

interface Marca {
  id: string;
  titulo: string;
  carril: string;
  ini: number;
  fin: number;
  automatica: boolean;
}

const ALTO_FILA = 26;
const MARGEN_IZQ = 130;

export function CronologiaView({ onAbrirFicha }: { onAbrirFicha(id: string): void }) {
  const { eventos, fichas, info, guardar, revision } = useProyecto();
  const cal = info.calendario;
  const [sel, setSel] = useState<string>();
  const [vidas, setVidas] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [filtro, setFiltro] = useState("");

  const marcas = useMemo<Marca[]>(() => {
    const m: Marca[] = eventos.map((e) => ({
      id: e.id,
      titulo: e.titulo,
      carril: e.carril || "General",
      ini: aNumeroDeDia(cal, e.inicio),
      fin: e.fin ? aNumeroDeDia(cal, e.fin) : aNumeroDeDia(cal, e.inicio),
      automatica: false,
    }));
    if (vidas)
      for (const f of fichas.filter((f) => f.tipo === "personaje")) {
        const n = parsearFecha(f.campos["personaje.nacimiento"]);
        const d = parsearFecha(f.campos["personaje.muerte"]);
        if (n)
          m.push({ id: f.id, titulo: f.nombre, carril: "Vidas", ini: aNumeroDeDia(cal, n), fin: d ? aNumeroDeDia(cal, d) : aNumeroDeDia(cal, n), automatica: true });
      }
    return m.filter((x) => !filtro || x.titulo.toLowerCase().includes(filtro.toLowerCase()) || x.carril.toLowerCase().includes(filtro.toLowerCase()));
  }, [eventos, fichas, cal, vidas, filtro]);

  const nuevo = async () => {
    const ultimo = [...eventos].sort((a, b) => aNumeroDeDia(cal, b.inicio) - aNumeroDeDia(cal, a.inicio))[0];
    const e: Evento = {
      id: nuevoId(),
      titulo: "Nuevo evento",
      descripcion: "",
      inicio: ultimo?.inicio ?? { year: cal.eras.at(-1)?.startYear ?? 1, month: 1, day: 1 },
      fichas: [],
      carril: ultimo?.carril ?? "Trama",
    };
    await guardar("eventos", e);
    setSel(e.id);
  };

  const ordenados = [...eventos].sort((a, b) => aNumeroDeDia(cal, a.inicio) - aNumeroDeDia(cal, b.inicio));
  const actual = eventos.find((e) => e.id === sel);

  return (
    <div className={`dos-columnas${actual ? " con-seleccion" : ""}`}>
      <aside className="lista">
        <input className="buscar" placeholder="Filtrar por título o carril…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        <ul>
          {ordenados.map((e) => (
            <li key={e.id} className={e.id === sel ? "activa" : ""} onClick={() => setSel(e.id)}>
              <span>
                {e.titulo}
                <br />
                <small className="tenue">{formatearFecha(cal, e.inicio)}</small>
              </span>
            </li>
          ))}
        </ul>
        <div className="acciones">
          <button onClick={nuevo}>+ Evento</button>
        </div>
      </aside>
      <section className="detalle cronologia">
        {actual && (
          <button className="volver" onClick={() => setSel(undefined)}>
            ← Eventos
          </button>
        )}
        <div className="barra">
          <button onClick={() => setZoom((z) => z / 2)}>− Alejar</button>
          <button onClick={() => setZoom(1)}>Ajustar</button>
          <button onClick={() => setZoom((z) => z * 2)}>+ Acercar</button>
          <label className="check">
            <input type="checkbox" checked={vidas} onChange={(e) => setVidas(e.target.checked)} /> Mostrar vidas de personajes
          </label>
        </div>
        <LineaDeTiempo cal={cal} marcas={marcas} zoom={zoom} sel={sel} onClick={(m) => (m.automatica ? onAbrirFicha(m.id) : setSel(m.id))} />
        {actual ? <EditorEvento key={actual.id + revision} evento={actual} onBorrado={() => setSel(undefined)} /> : <p className="vacio">Elige un evento o crea uno nuevo.</p>}
      </section>
    </div>
  );
}

function pasoBonito(minimo: number): number {
  const base = 10 ** Math.floor(Math.log10(Math.max(minimo, 1e-9)));
  for (const k of [1, 2, 5, 10]) if (k * base >= minimo) return k * base;
  return 10 * base;
}

function LineaDeTiempo({ cal, marcas, zoom, sel, onClick }: { cal: Calendario; marcas: Marca[]; zoom: number; sel?: string; onClick(m: Marca): void }) {
  const caja = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(900);
  useEffect(() => {
    if (!caja.current) return;
    const ro = new ResizeObserver(([e]) => setVisible(Math.max(400, e.contentRect.width - 2)));
    ro.observe(caja.current);
    return () => ro.disconnect();
  }, [marcas.length > 0]);
  if (marcas.length === 0) return <div className="linea-vacia">La cronología aparecerá aquí cuando haya eventos o personajes con fecha de nacimiento.</div>;

  const ancho = visible * zoom;
  const anchoTexto = (t: string) => t.length * 6.5 + 12;
  const lo0 = Math.min(...marcas.map((m) => m.ini));
  const hi0 = Math.max(...marcas.map((m) => m.fin));
  const margen = Math.max((hi0 - lo0) * 0.05, diasBase(cal) / 2);
  const lo = lo0 - margen, hi = hi0 + margen;
  const X = (d: number) => MARGEN_IZQ + ((d - lo) / (hi - lo)) * (ancho - MARGEN_IZQ - 20);

  // Marcas del eje: años con un paso "bonito"; meses si hay sitio.
  const pxAno = ((ancho - MARGEN_IZQ - 20) / (hi - lo)) * diasBase(cal);
  const paso = pasoBonito(90 / pxAno);
  const anoIni = desdeNumeroDeDia(cal, lo).year, anoFin = desdeNumeroDeDia(cal, hi).year;
  const ticks: { x: number; texto: string; fuerte: boolean }[] = [];
  for (let y = Math.ceil(anoIni / paso) * paso; y <= anoFin + 1; y += paso) {
    ticks.push({ x: X(aNumeroDeDia(cal, { year: y, month: 1, day: 1 })), texto: formatearAno(cal, y), fuerte: true });
    if (paso === 1 && pxAno > 90 * cal.months.length)
      cal.months.slice(1).forEach((m, i) => ticks.push({ x: X(aNumeroDeDia(cal, { year: y, month: i + 2, day: 1 })), texto: m.name, fuerte: false }));
  }

  // Cada carril se reparte en sub‑filas para que las etiquetas no se pisen.
  const carriles = [...new Set(marcas.map((m) => m.carril))].sort((a, b) => (a === "Vidas" ? 1 : b === "Vidas" ? -1 : a.localeCompare(b, "es")));
  const filas: { carril: string; y: number; alto: number }[] = [];
  const pos = new Map<string, number>();
  let y = 40;
  for (const c of carriles) {
    const subfinales: number[] = [];
    for (const m of marcas.filter((m) => m.carril === c).sort((a, b) => a.ini - b.ini)) {
      const dentro = X(m.fin) - X(m.ini) > anchoTexto(m.titulo);
      const x0 = X(m.ini) - 8, x1 = dentro ? X(m.fin) + 4 : Math.max(X(m.fin), X(m.ini)) + 4 + anchoTexto(m.titulo);
      let k = subfinales.findIndex((f) => f < x0);
      if (k < 0) k = subfinales.push(0) - 1;
      subfinales[k] = x1;
      pos.set(m.id + m.carril, y + k * ALTO_FILA + ALTO_FILA / 2);
    }
    const alto = Math.max(1, subfinales.length) * ALTO_FILA + 8;
    filas.push({ carril: c, y, alto });
    y += alto;
  }
  const alto = y + 10;

  return (
    <div className="linea-tiempo" ref={caja}>
      <svg width={ancho} height={alto}>
        {filas.map((f, i) => (
          <g key={f.carril}>
            {i % 2 === 0 && <rect x={0} y={f.y} width={ancho} height={f.alto} className="banda" />}
            <text x={10} y={f.y + 18} className="carril">
              {f.carril}
            </text>
          </g>
        ))}
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={t.x} x2={t.x} y1={28} y2={alto} className={t.fuerte ? "tick" : "tick suave"} />
            <text x={t.x + 3} y={20} className={t.fuerte ? "tick-texto" : "tick-texto suave"}>
              {t.texto}
            </text>
          </g>
        ))}
        {marcas.map((m) => {
          const cy = pos.get(m.id + m.carril)!;
          const x0 = X(m.ini), x1 = X(m.fin);
          const clase = `marca${m.automatica ? " auto" : ""}${m.id === sel ? " sel" : ""}`;
          return (
            <g key={m.id + m.carril} className={clase} onClick={() => onClick(m)}>
              <title>{m.titulo}</title>
              {x1 - x0 > 4 ? (
                <rect x={x0} y={cy - 9} width={x1 - x0} height={18} rx={9} />
              ) : (
                <path d={`M${x0} ${cy - 7}l7 7l-7 7l-7 -7z`} />
              )}
              <text x={x1 - x0 > anchoTexto(m.titulo) ? x0 + 10 : Math.max(x1, x0) + 10} y={cy + 4}>
                {m.titulo}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function EditorEvento({ evento, onBorrado }: { evento: Evento; onBorrado(): void }) {
  const { info, fichas, guardar, borrar, eventos } = useProyecto();
  const cal = info.calendario;
  const [b, setB] = useState(evento);
  useAutoguardado(b, (e) => e !== evento && guardar("eventos", e));
  const carriles = [...new Set(eventos.map((e) => e.carril).filter(Boolean))];
  const personajes = fichas.filter((f) => f.tipo !== "lugar").sort((x, y) => x.nombre.localeCompare(y.nombre, "es"));
  const lugares = fichas.filter((f) => f.tipo === "lugar").sort((x, y) => x.nombre.localeCompare(y.nombre, "es"));
  const setFecha = (k: "inicio" | "fin", f?: FechaMundo) => setB((x) => ({ ...x, [k]: f ?? (k === "inicio" ? x.inicio : undefined) }));

  return (
    <div className="ficha evento">
      <header>
        <input className="titulo" value={b.titulo} onChange={(e) => setB({ ...b, titulo: e.target.value })} />
        <button className="peligro" onClick={async () => confirm(`¿Borrar "${evento.titulo}"?`) && (await borrar("eventos", evento.id), onBorrado())}>
          Borrar
        </button>
      </header>
      <fieldset>
        <label>
          <span>Empieza</span>
          <FechaInput cal={cal} valor={b.inicio} onChange={(f) => setFecha("inicio", f)} />
        </label>
        <label>
          <span>Termina</span>
          <FechaInput cal={cal} valor={b.fin} onChange={(f) => setFecha("fin", f)} />
        </label>
        <label>
          <span>Carril</span>
          <input list="carriles" value={b.carril} onChange={(e) => setB({ ...b, carril: e.target.value })} />
          <datalist id="carriles">
            {carriles.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label>
          <span>Lugar</span>
          <select value={b.lugarId ?? ""} onChange={(e) => setB({ ...b, lugarId: e.target.value || undefined })}>
            <option value="">—</option>
            {lugares.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="ancho">
          <span>Participan</span>
          <div className="chips">
            {personajes.map((p) => (
              <button
                key={p.id}
                type="button"
                className={b.fichas.includes(p.id) ? "chip on" : "chip"}
                onClick={() => setB({ ...b, fichas: b.fichas.includes(p.id) ? b.fichas.filter((x) => x !== p.id) : [...b.fichas, p.id] })}
              >
                {p.nombre}
              </button>
            ))}
            {personajes.length === 0 && <span className="tenue">Crea fichas para poder enlazarlas.</span>}
          </div>
        </label>
        <label className="ancho">
          <span>Descripción</span>
          <textarea rows={4} value={b.descripcion} onChange={(e) => setB({ ...b, descripcion: e.target.value })} />
        </label>
      </fieldset>
    </div>
  );
}
