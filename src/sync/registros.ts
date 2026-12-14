// Formato común para sincronizar un proyecto entre dispositivos (Mac y móvil).
//
// Cada objeto (ficha, escena, evento...) es un "registro": su contenido en JSON y la hora
// de su último cambio. Un registro borrado se guarda con `datos: null` para que el borrado
// también viaje al otro dispositivo.

export const TABLAS = ["campos", "fichas", "capitulos", "escenas", "eventos"] as const;
export type Tabla = (typeof TABLAS)[number];

export interface Registro {
  /** JSON del objeto, o null si se borró. */
  datos: string | null;
  /** Milisegundos desde 1970 del último cambio. */
  actualizado: number;
}

export interface Registros {
  info: Registro;
  tablas: Record<Tabla, Record<string, Registro>>;
}

export const registrosVacios = (): Registros => ({
  info: { datos: null, actualizado: 0 },
  tablas: Object.fromEntries(TABLAS.map((t) => [t, {}])) as Registros["tablas"],
});

export interface Cambio {
  tabla: Tabla | "info";
  id: string;
  registro: Registro;
}

export interface ResultadoFusion {
  /** Estado final, igual en los dos lados. */
  fusion: Registros;
  /** Lo que hay que escribir en este dispositivo. */
  paraLocal: Cambio[];
  /** Si el estado remoto tiene que actualizarse. */
  cambiaRemoto: boolean;
  /** Escenas editadas en los dos dispositivos: se guarda una copia de la versión que pierde. */
  conflictos: { escenaId: string; copiaId: string }[];
}

const iguales = (a: Registro, b: Registro) => a.datos === b.datos;

/**
 * Junta los registros de este dispositivo con los del remoto.
 * Gana el cambio más reciente de cada objeto. Si una escena se editó en los dos lados
 * desde la última sincronización, la versión perdedora se conserva como escena aparte
 * para no perder texto.
 */
export function fusionar(
  local: Registros,
  remoto: Registros,
  ultimaSync: number,
  nuevoId: () => string,
  ahora = Date.now(),
): ResultadoFusion {
  const fusion = registrosVacios();
  const paraLocal: Cambio[] = [];
  const conflictos: ResultadoFusion["conflictos"] = [];
  let cambiaRemoto = false;

  const elegir = (l: Registro | undefined, r: Registro | undefined): Registro => {
    if (!l) return r!;
    if (!r) return l;
    return l.actualizado >= r.actualizado ? l : r;
  };

  const anotar = (tabla: Tabla | "info", id: string, l: Registro | undefined, r: Registro | undefined, final: Registro) => {
    if (!l || !iguales(l, final)) paraLocal.push({ tabla, id, registro: final });
    if (!r || !iguales(r, final)) cambiaRemoto = true;
  };

  // Información del proyecto (nombre, calendario).
  const infoL = local.info.datos === null && local.info.actualizado === 0 ? undefined : local.info;
  const infoR = remoto.info.datos === null && remoto.info.actualizado === 0 ? undefined : remoto.info;
  if (infoL || infoR) {
    fusion.info = elegir(infoL, infoR);
    anotar("info", "info", infoL, infoR, fusion.info);
  }

  for (const tabla of TABLAS) {
    const L = local.tablas[tabla] ?? {};
    const R = remoto.tablas[tabla] ?? {};
    const destino = fusion.tablas[tabla];
    for (const id of new Set([...Object.keys(L), ...Object.keys(R)])) {
      const l = L[id];
      const r = R[id];
      const final = elegir(l, r);
      destino[id] = final;
      anotar(tabla, id, l, r, final);

      // Conflicto real: la escena cambió en los dos lados desde la última sincronización.
      if (
        tabla === "escenas" &&
        l && r && l.datos && r.datos && !iguales(l, r) &&
        l.actualizado > ultimaSync && r.actualizado > ultimaSync
      ) {
        const perdedora = final === l ? r : l;
        const copiaId = nuevoId();
        const escena = JSON.parse(perdedora.datos!) as { titulo: string; actualizado?: number };
        const copia: Registro = {
          datos: JSON.stringify({ ...escena, id: copiaId, titulo: `${escena.titulo} (copia en conflicto)`, actualizado: ahora }),
          actualizado: ahora,
        };
        destino[copiaId] = copia;
        paraLocal.push({ tabla, id: copiaId, registro: copia });
        cambiaRemoto = true;
        conflictos.push({ escenaId: id, copiaId });
      }
    }
  }

  return { fusion, paraLocal, cambiaRemoto, conflictos };
}
