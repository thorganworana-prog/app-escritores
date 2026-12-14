import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import type { Capitulo, Escena } from "../domain/types";
import { type Nodo, parsearDoc } from "./tiptap";

// Exportación del manuscrito a Word (.docx): un capítulo por página,
// escenas separadas por "* * *", con negrita, cursiva y tachado.

const FUENTE = "Garamond";
const TAMANO = 24; // medios puntos: 12 pt

function runs(nodos: Nodo[] = []): TextRun[] {
  const out: TextRun[] = [];
  for (const n of nodos) {
    if (n.type === "hardBreak") {
      out.push(new TextRun({ text: "", break: 1, font: FUENTE, size: TAMANO }));
      continue;
    }
    const texto = n.type === "mention" ? String(n.attrs?.label ?? "") : (n.text ?? "");
    if (!texto) continue;
    const m = new Set((n.marks ?? []).map((x) => x.type));
    out.push(
      new TextRun({
        text: texto,
        bold: m.has("bold"),
        italics: m.has("italic"),
        strike: m.has("strike"),
        underline: m.has("underline") ? {} : undefined,
        font: FUENTE,
        size: TAMANO,
      }),
    );
  }
  return out;
}

function parrafo(hijos: TextRun[], extra: Partial<ConstructorParameters<typeof Paragraph>[0] & object> = {}) {
  return new Paragraph({ children: hijos, spacing: { line: 360, after: 120 }, indent: { firstLine: 567 }, ...extra });
}

function bloques(n: Nodo, out: Paragraph[]) {
  switch (n.type) {
    case "doc":
      n.content?.forEach((c) => bloques(c, out));
      break;
    case "paragraph":
      out.push(parrafo(runs(n.content)));
      break;
    case "heading":
      out.push(new Paragraph({ children: runs(n.content), heading: HeadingLevel.HEADING_3 }));
      break;
    case "blockquote":
      n.content?.forEach((c) =>
        out.push(parrafo(runs(c.content), { indent: { left: 720, right: 720 }, alignment: AlignmentType.JUSTIFIED })),
      );
      break;
    case "bulletList":
    case "orderedList":
      n.content?.forEach((li, i) =>
        li.content?.forEach((c) =>
          out.push(
            parrafo([new TextRun({ text: n.type === "bulletList" ? "• " : `${i + 1}. `, font: FUENTE, size: TAMANO }), ...runs(c.content)], {
              indent: { left: 567 },
            }),
          ),
        ),
      );
      break;
    case "horizontalRule":
      out.push(separador());
      break;
    default:
      n.content?.forEach((c) => bloques(c, out));
  }
}

const separador = () =>
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 240, after: 240 },
    children: [new TextRun({ text: "* * *", font: FUENTE, size: TAMANO })],
  });

export interface OpcionesWord {
  titulo: string;
  autor?: string;
  incluirTitulosEscena?: boolean;
}

export function crearDocumentoWord(capitulos: Capitulo[], escenas: Escena[], op: OpcionesWord): Document {
  const hijos: Paragraph[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: [new TextRun({ text: op.titulo, font: FUENTE })] }),
  ];
  if (op.autor)
    hijos.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: op.autor, font: FUENTE, size: 28 })] }));

  for (const cap of [...capitulos].sort((a, b) => a.orden - b.orden)) {
    hijos.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        children: [new TextRun({ text: cap.titulo, font: FUENTE })],
      }),
    );
    const suyas = escenas.filter((e) => e.capituloId === cap.id).sort((a, b) => a.orden - b.orden);
    suyas.forEach((esc, i) => {
      if (i > 0) hijos.push(separador());
      if (op.incluirTitulosEscena)
        hijos.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: esc.titulo, font: FUENTE })] }));
      bloques(parsearDoc(esc.contenido), hijos);
    });
  }

  return new Document({
    creator: op.autor ?? "",
    title: op.titulo,
    styles: { default: { document: { run: { font: FUENTE, size: TAMANO } } } },
    sections: [{ children: hijos }],
  });
}

export async function exportarWord(capitulos: Capitulo[], escenas: Escena[], op: OpcionesWord): Promise<Uint8Array> {
  return new Uint8Array(await Packer.toArrayBuffer(crearDocumentoWord(capitulos, escenas, op)));
}
