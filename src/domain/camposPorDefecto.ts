import type { CampoDef, TipoCampo, TipoFicha } from "./types";

// Campos iniciales de cada tipo de ficha, inspirados en Campfire y Family Gem.
// Se pueden renombrar, ocultar o ampliar desde la app.

type Def = [grupo: string, nombre: string, tipo: TipoCampo];

const DEFS: Record<TipoFicha, Def[]> = {
  personaje: [
    ["Identidad", "Alias", "texto"],
    ["Identidad", "Rol en la historia", "texto"],
    ["Identidad", "Especie o pueblo", "texto"],
    ["Identidad", "Género", "texto"],
    ["Fechas", "Nacimiento", "fecha"],
    ["Fechas", "Muerte", "fecha"],
    ["Aspecto", "Descripción física", "parrafo"],
    ["Interior", "Personalidad", "parrafo"],
    ["Interior", "Motivación", "parrafo"],
    ["Interior", "Miedos y defectos", "parrafo"],
    ["Interior", "Arco", "parrafo"],
    ["Contexto", "Trasfondo", "parrafo"],
    ["Contexto", "Lugar de origen", "ficha"],
    ["Contexto", "Facción", "ficha"],
    ["Contexto", "Notas", "parrafo"],
  ],
  lugar: [
    ["General", "Tipo de lugar", "texto"],
    ["General", "Forma parte de", "ficha"],
    ["General", "Gobernante", "ficha"],
    ["Descripción", "Aspecto y clima", "parrafo"],
    ["Descripción", "Población y cultura", "parrafo"],
    ["Historia", "Fundación", "fecha"],
    ["Historia", "Historia", "parrafo"],
    ["Historia", "Notas", "parrafo"],
  ],
  objeto: [
    ["General", "Tipo de objeto", "texto"],
    ["General", "Propietario", "ficha"],
    ["General", "Ubicación", "ficha"],
    ["Descripción", "Aspecto", "parrafo"],
    ["Descripción", "Poderes o uso", "parrafo"],
    ["Historia", "Origen", "parrafo"],
    ["Historia", "Notas", "parrafo"],
  ],
  faccion: [
    ["General", "Tipo de facción", "texto"],
    ["General", "Líder", "ficha"],
    ["General", "Sede", "ficha"],
    ["Ideas", "Objetivos", "parrafo"],
    ["Ideas", "Creencias", "parrafo"],
    ["Historia", "Fundación", "fecha"],
    ["Historia", "Historia", "parrafo"],
    ["Historia", "Notas", "parrafo"],
  ],
  concepto: [
    ["General", "Categoría", "texto"],
    ["General", "Descripción", "parrafo"],
    ["General", "Reglas o límites", "parrafo"],
    ["General", "Notas", "parrafo"],
  ],
};

export function camposPorDefecto(): CampoDef[] {
  const out: CampoDef[] = [];
  for (const [tipoFicha, defs] of Object.entries(DEFS) as [TipoFicha, Def[]][]) {
    defs.forEach(([grupo, nombre, tipo], orden) => {
      const slug = nombre
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      out.push({ id: `${tipoFicha}.${slug}`, tipoFicha, grupo, nombre, tipo, orden, oculto: false });
    });
  }
  return out;
}
