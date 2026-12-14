import { describe, expect, it } from "vitest";
import {
  aNumeroDeDia,
  anoAbsoluto,
  anoEnEra,
  CALENDARIO_POR_DEFECTO,
  desdeNumeroDeDia,
  diaDeLaSemana,
  diasDelAno,
  edad,
  esFechaValida,
  formatearFecha,
} from "./calendar";
import type { Calendario } from "./types";

const mundo: Calendario = {
  months: [
    { name: "Albor", days: 30 },
    { name: "Brumaluna", days: 29 },
    { name: "Cenit", days: 31 },
  ],
  weekdays: ["Sol", "Luna", "Ceniza", "Viento", "Agua"],
  eras: [
    { name: "Era del Hierro", abbr: "E.H.", startYear: 1200 },
    { name: "Era Antigua", abbr: "E.A.", startYear: 1 },
  ],
  leap: { every: 3, month: 2 },
  weekdayOffset: 2,
};

describe("calendario propio", () => {
  it("cuenta días por año con bisiestos", () => {
    expect(diasDelAno(mundo, 0)).toBe(91);
    expect(diasDelAno(mundo, 1)).toBe(90);
    expect(diasDelAno(mundo, -3)).toBe(91);
  });

  it("ida y vuelta entre fecha y número de día, también antes del año 0", () => {
    for (let n = -2000; n <= 2000; n += 7) {
      const f = desdeNumeroDeDia(mundo, n);
      expect(esFechaValida(mundo, f)).toBe(true);
      expect(aNumeroDeDia(mundo, f)).toBe(n);
    }
    const lejos = { year: 98765, month: 3, day: 31 };
    expect(desdeNumeroDeDia(mundo, aNumeroDeDia(mundo, lejos))).toEqual(lejos);
  });

  it("el día 1 del año 0 es el día 0 y el último día del año -1 es el -1", () => {
    expect(aNumeroDeDia(mundo, { year: 0, month: 1, day: 1 })).toBe(0);
    expect(desdeNumeroDeDia(mundo, -1)).toEqual({ year: -1, month: 3, day: 31 });
  });

  it("valida el día extra del mes bisiesto", () => {
    expect(esFechaValida(mundo, { year: 3, month: 2, day: 30 })).toBe(true);
    expect(esFechaValida(mundo, { year: 4, month: 2, day: 30 })).toBe(false);
  });

  it("calcula la era y el año mostrado", () => {
    expect(anoEnEra(mundo, 1199)).toMatchObject({ ano: 1199, antes: false });
    expect(anoEnEra(mundo, 1199).era?.abbr).toBe("E.A.");
    expect(anoEnEra(mundo, 1200).era?.abbr).toBe("E.H.");
    expect(anoEnEra(mundo, 1250).ano).toBe(51);
    expect(anoEnEra(mundo, -9)).toMatchObject({ ano: 10, antes: true });
    expect(anoAbsoluto(mundo.eras[0], 51)).toBe(1250);
    expect(anoAbsoluto(mundo.eras[1], 10, true)).toBe(-9);
  });

  it("formatea fechas con día de la semana", () => {
    expect(formatearFecha(mundo, { year: 1250, month: 2, day: 3 })).toBe("3 de Brumaluna de 51 E.H.");
    expect(diaDeLaSemana(mundo, { year: 0, month: 1, day: 1 })).toBe("Ceniza");
    expect(diaDeLaSemana(mundo, { year: 0, month: 1, day: 2 })).toBe("Viento");
  });

  it("calcula la edad", () => {
    expect(edad({ year: 1200, month: 2, day: 10 }, { year: 1230, month: 2, day: 9 })).toBe(29);
    expect(edad({ year: 1200, month: 2, day: 10 }, { year: 1230, month: 2, day: 10 })).toBe(30);
  });

  it("el calendario por defecto se comporta como el gregoriano en bisiestos simples", () => {
    expect(diasDelAno(CALENDARIO_POR_DEFECTO, 2024)).toBe(366);
    expect(diasDelAno(CALENDARIO_POR_DEFECTO, 2023)).toBe(365);
  });
});
