import { useState } from "react";
import { diasBase, formatearFecha } from "../domain/calendar";
import type { Calendario, InfoProyecto } from "../domain/types";
import { useAutoguardado, useProyecto } from "../store";

// Ajustes del proyecto y del calendario propio del mundo.

export function CalendarioView() {
  const { info, guardarInfo, repo } = useProyecto();
  const [b, setB] = useState<InfoProyecto>(info);
  useAutoguardado(b, (x) => x !== info && guardarInfo(x));
  const cal = b.calendario;
  const setCal = (c: Partial<Calendario>) => setB({ ...b, calendario: { ...cal, ...c } });
  const ejemplo = { year: cal.eras.at(-1)?.startYear ?? 1, month: 1, day: 1 };

  return (
    <div className="ajustes">
      <section>
        <h2>Proyecto</h2>
        <label>
          <span>Título</span>
          <input value={b.nombre} onChange={(e) => setB({ ...b, nombre: e.target.value })} />
        </label>
        <label>
          <span>Autor</span>
          <input value={b.autor ?? ""} onChange={(e) => setB({ ...b, autor: e.target.value })} />
        </label>
        <p className="tenue">Se guarda en: {repo.ubicacion}</p>
      </section>

      <section>
        <h2>Meses</h2>
        <p className="tenue">
          Un año normal tiene {diasBase(cal)} días{cal.leap.every > 0 ? ` (${diasBase(cal) + 1} en los bisiestos)` : ""}. Ejemplo:{" "}
          {cal.months.length ? formatearFecha(cal, ejemplo, true) : "—"}
        </p>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Nombre</th>
              <th>Días</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {cal.months.map((m, i) => (
              <tr key={i}>
                <td className="tenue">{i + 1}</td>
                <td>
                  <input value={m.name} onChange={(e) => setCal({ months: cal.months.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                </td>
                <td>
                  <input
                    type="number"
                    min={1}
                    className="corto"
                    value={m.days}
                    onChange={(e) => setCal({ months: cal.months.map((x, j) => (j === i ? { ...x, days: Math.max(1, Number(e.target.value) || 1) } : x)) })}
                  />
                </td>
                <td>
                  <button className="icono" disabled={cal.months.length <= 1} onClick={() => setCal({ months: cal.months.filter((_, j) => j !== i) })}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={() => setCal({ months: [...cal.months, { name: `Mes ${cal.months.length + 1}`, days: 30 }] })}>+ Mes</button>
      </section>

      <section>
        <h2>Semana</h2>
        <ListaEditable valores={cal.weekdays} onChange={(weekdays) => setCal({ weekdays })} nuevo={(n) => `Día ${n + 1}`} />
      </section>

      <section>
        <h2>Eras</h2>
        <p className="tenue">El año de inicio es un número absoluto que ordena todas las eras. El primer año de cada era se muestra como 1.</p>
        <table>
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Abreviatura</th>
              <th>Empieza en el año</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {cal.eras.map((e, i) => (
              <tr key={i}>
                <td>
                  <input value={e.name} onChange={(ev) => setCal({ eras: cal.eras.map((x, j) => (j === i ? { ...x, name: ev.target.value } : x)) })} />
                </td>
                <td>
                  <input className="corto" value={e.abbr} onChange={(ev) => setCal({ eras: cal.eras.map((x, j) => (j === i ? { ...x, abbr: ev.target.value } : x)) })} />
                </td>
                <td>
                  <input
                    type="number"
                    className="corto"
                    value={e.startYear}
                    onChange={(ev) => setCal({ eras: cal.eras.map((x, j) => (j === i ? { ...x, startYear: Number(ev.target.value) || 0 } : x)) })}
                  />
                </td>
                <td>
                  <button className="icono" onClick={() => setCal({ eras: cal.eras.filter((_, j) => j !== i) })}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          onClick={() =>
            setCal({ eras: [...cal.eras, { name: "Nueva era", abbr: "N.E.", startYear: Math.max(0, ...cal.eras.map((e) => e.startYear)) + 1000 }] })
          }
        >
          + Era
        </button>
      </section>

      <section>
        <h2>Años bisiestos</h2>
        <label>
          <span>Cada cuántos años (0 = nunca)</span>
          <input type="number" min={0} className="corto" value={cal.leap.every} onChange={(e) => setCal({ leap: { ...cal.leap, every: Math.max(0, Number(e.target.value) || 0) } })} />
        </label>
        <label>
          <span>Mes que gana un día</span>
          <select value={cal.leap.month} onChange={(e) => setCal({ leap: { ...cal.leap, month: Number(e.target.value) } })}>
            {cal.months.map((m, i) => (
              <option key={i} value={i + 1}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      </section>
    </div>
  );
}

function ListaEditable({ valores, onChange, nuevo }: { valores: string[]; onChange(v: string[]): void; nuevo(n: number): string }) {
  return (
    <div className="chips">
      {valores.map((v, i) => (
        <span key={i} className="chip editable">
          <input value={v} size={Math.max(4, v.length)} onChange={(e) => onChange(valores.map((x, j) => (j === i ? e.target.value : x)))} />
          <button className="icono" onClick={() => onChange(valores.filter((_, j) => j !== i))}>
            ×
          </button>
        </span>
      ))}
      <button onClick={() => onChange([...valores, nuevo(valores.length)])}>+</button>
    </div>
  );
}
