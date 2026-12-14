import { describe, expect, it } from "vitest";
import { fusionar, registrosVacios, type Registros } from "./registros";

const escena = (id: string, texto: string, t: number) => ({
  datos: JSON.stringify({ id, titulo: "Capítulo uno", contenido: texto }),
  actualizado: t,
});

function con(f: (r: Registros) => void): Registros {
  const r = registrosVacios();
  f(r);
  return r;
}

let n = 0;
const ids = () => `nuevo${++n}`;

describe("fusionar", () => {
  it("lleva al móvil lo que solo está en el Mac y al revés", () => {
    const mac = con((r) => (r.tablas.fichas.a = { datos: '{"id":"a"}', actualizado: 10 }));
    const movil = con((r) => (r.tablas.fichas.b = { datos: '{"id":"b"}', actualizado: 20 }));
    const res = fusionar(movil, mac, 0, ids);
    expect(res.paraLocal.map((c) => c.id)).toEqual(["a"]);
    expect(res.cambiaRemoto).toBe(true);
    expect(Object.keys(res.fusion.tablas.fichas).sort()).toEqual(["a", "b"]);
  });

  it("gana el cambio más reciente", () => {
    const mac = con((r) => (r.tablas.fichas.a = { datos: '{"v":1}', actualizado: 10 }));
    const movil = con((r) => (r.tablas.fichas.a = { datos: '{"v":2}', actualizado: 30 }));
    const res = fusionar(mac, movil, 20, ids);
    expect(res.paraLocal).toEqual([{ tabla: "fichas", id: "a", registro: { datos: '{"v":2}', actualizado: 30 } }]);
    expect(res.cambiaRemoto).toBe(false);
  });

  it("propaga los borrados", () => {
    const mac = con((r) => (r.tablas.eventos.e = { datos: null, actualizado: 50 }));
    const movil = con((r) => (r.tablas.eventos.e = { datos: '{"id":"e"}', actualizado: 10 }));
    const res = fusionar(movil, mac, 20, ids);
    expect(res.fusion.tablas.eventos.e.datos).toBeNull();
    expect(res.paraLocal).toHaveLength(1);
  });

  it("no cambia nada si los dos lados son iguales", () => {
    const a = con((r) => {
      r.info = { datos: '{"nombre":"X"}', actualizado: 5 };
      r.tablas.escenas.s = escena("s", "hola", 5);
    });
    const res = fusionar(a, structuredClone(a), 5, ids);
    expect(res.paraLocal).toEqual([]);
    expect(res.cambiaRemoto).toBe(false);
  });

  it("guarda una copia si la misma escena se editó en los dos sitios", () => {
    const mac = con((r) => (r.tablas.escenas.s = escena("s", "versión del Mac", 30)));
    const movil = con((r) => (r.tablas.escenas.s = escena("s", "versión del móvil", 40)));
    const res = fusionar(mac, movil, 20, () => "copia", 100);
    expect(res.fusion.tablas.escenas.s.datos).toContain("versión del móvil");
    const copia = JSON.parse(res.fusion.tablas.escenas.copia.datos!);
    expect(copia.contenido).toBe("versión del Mac");
    expect(copia.titulo).toBe("Capítulo uno (copia en conflicto)");
    expect(res.conflictos).toEqual([{ escenaId: "s", copiaId: "copia" }]);
    expect(res.cambiaRemoto).toBe(true);
  });

  it("no crea copia si solo un lado cambió", () => {
    const mac = con((r) => (r.tablas.escenas.s = escena("s", "vieja", 10)));
    const movil = con((r) => (r.tablas.escenas.s = escena("s", "nueva", 40)));
    expect(fusionar(mac, movil, 20, ids).conflictos).toEqual([]);
  });
});
