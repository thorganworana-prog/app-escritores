import { anoAbsoluto, anoEnEra, diaDeLaSemana, diasDelMes, esFechaValida } from "../domain/calendar";
import type { Calendario, FechaMundo } from "../domain/types";

// Selector de fechas en el calendario del mundo: día, mes, año y era.

interface Props {
  cal: Calendario;
  valor?: FechaMundo;
  onChange(f: FechaMundo | undefined): void;
}

export function FechaInput({ cal, valor, onChange }: Props) {
  const eras = [...cal.eras].sort((a, b) => a.startYear - b.startYear);
  if (!valor)
    return (
      <button type="button" className="enlace" onClick={() => onChange({ year: eras.at(-1)?.startYear ?? 1, month: 1, day: 1 })}>
        + Añadir fecha
      </button>
    );

  const { era, ano, antes } = anoEnEra(cal, valor.year);
  const eraIdx = era ? eras.indexOf(era) : -1;

  const cambiar = (f: FechaMundo) => {
    const max = diasDelMes(cal, f.year, f.month);
    onChange({ ...f, day: Math.min(Math.max(1, f.day), max) });
  };
  const conAno = (nuevoAno: number, idx = eraIdx, antesDe = antes) => {
    const e = eras.at(idx);
    cambiar({ ...valor, year: e ? anoAbsoluto(e, nuevoAno, antesDe) : nuevoAno });
  };

  return (
    <span className="fecha">
      <input
        type="number"
        className="dia"
        min={1}
        max={diasDelMes(cal, valor.year, valor.month)}
        value={valor.day}
        onChange={(e) => cambiar({ ...valor, day: Number(e.target.value) || 1 })}
      />
      <select value={valor.month} onChange={(e) => cambiar({ ...valor, month: Number(e.target.value) })}>
        {cal.months.map((m, i) => (
          <option key={i} value={i + 1}>
            {m.name}
          </option>
        ))}
      </select>
      <input type="number" className="ano" value={ano} onChange={(e) => conAno(Number(e.target.value) || 0)} />
      {eras.length > 0 && (
        <select
          value={antes ? "antes" : String(eraIdx)}
          onChange={(e) => (e.target.value === "antes" ? conAno(ano, 0, true) : conAno(ano, Number(e.target.value), false))}
        >
          <option value="antes">antes de {eras[0].abbr}</option>
          {eras.map((e, i) => (
            <option key={i} value={i}>
              {e.abbr}
            </option>
          ))}
        </select>
      )}
      {esFechaValida(cal, valor) && <span className="tenue">{diaDeLaSemana(cal, valor)}</span>}
      <button type="button" className="icono" title="Quitar fecha" onClick={() => onChange(undefined)}>
        ×
      </button>
    </span>
  );
}
