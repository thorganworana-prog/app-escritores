// Utilidades sobre el JSON que guarda el editor (TipTap / ProseMirror).

export interface Nodo {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: Nodo[];
}

export const DOC_VACIO: Nodo = { type: "doc", content: [{ type: "paragraph" }] };

export function parsearDoc(contenido: string | undefined): Nodo {
  if (!contenido) return DOC_VACIO;
  try {
    const d = JSON.parse(contenido) as Nodo;
    return d?.type === "doc" ? d : DOC_VACIO;
  } catch {
    // Texto plano antiguo: un párrafo por línea.
    return {
      type: "doc",
      content: contenido.split(/\n/).map((l) => ({ type: "paragraph", content: l ? [{ type: "text", text: l }] : [] })),
    };
  }
}

function enLinea(nodos: Nodo[] = [], md: boolean): string {
  return nodos
    .map((n) => {
      if (n.type === "hardBreak") return "\n";
      if (n.type === "mention") return String(n.attrs?.label ?? n.attrs?.id ?? "");
      let t = n.text ?? "";
      if (md && t) {
        const tipos = new Set((n.marks ?? []).map((m) => m.type));
        if (tipos.has("bold")) t = `**${t}**`;
        if (tipos.has("italic")) t = `*${t}*`;
        if (tipos.has("strike")) t = `~~${t}~~`;
      }
      return t;
    })
    .join("");
}

/** Convierte el documento en Markdown sencillo (o texto plano si md = false). */
export function aMarkdown(doc: Nodo, md = true): string {
  const bloques: string[] = [];
  const visitar = (n: Nodo, prefijo = "") => {
    switch (n.type) {
      case "doc":
        n.content?.forEach((c) => visitar(c));
        break;
      case "paragraph":
        bloques.push(prefijo + enLinea(n.content, md));
        break;
      case "heading":
        bloques.push((md ? "#".repeat(Number(n.attrs?.level ?? 2)) + " " : "") + enLinea(n.content, md));
        break;
      case "blockquote":
        n.content?.forEach((c) => visitar(c, md ? "> " : ""));
        break;
      case "bulletList":
        n.content?.forEach((li) => li.content?.forEach((c) => visitar(c, "- ")));
        break;
      case "orderedList":
        n.content?.forEach((li, i) => li.content?.forEach((c) => visitar(c, `${i + 1}. `)));
        break;
      case "horizontalRule":
        bloques.push(md ? "---" : "* * *");
        break;
      case "codeBlock":
        bloques.push(enLinea(n.content, false));
        break;
      default:
        if (n.content) n.content.forEach((c) => visitar(c, prefijo));
    }
  };
  visitar(doc);
  return bloques.join("\n\n").trim();
}

export function contarPalabras(doc: Nodo): number {
  const t = aMarkdown(doc, false);
  return t ? t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
}
