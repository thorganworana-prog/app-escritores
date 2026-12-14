import { describe, expect, it } from "vitest";
import { aMarkdown, contarPalabras, parsearDoc } from "./tiptap";
import { exportarWord } from "./word";

const doc = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Era la " }, { type: "text", text: "última", marks: [{ type: "italic" }] }, { type: "text", text: " noche." }] },
    { type: "horizontalRule" },
    { type: "paragraph", content: [{ type: "text", text: "Kael ", marks: [{ type: "bold" }] }, { type: "text", text: "llegó." }] },
  ],
};

describe("exportación", () => {
  it("pasa el texto a Markdown", () => {
    expect(aMarkdown(doc)).toBe("Era la *última* noche.\n\n---\n\n**Kael **llegó.");
  });

  it("cuenta palabras ignorando separadores", () => {
    expect(contarPalabras(doc)).toBe(6);
  });

  it("acepta texto plano antiguo", () => {
    expect(aMarkdown(parsearDoc("Hola\nmundo"))).toBe("Hola\n\nmundo");
  });

  it("genera un .docx válido (un zip)", async () => {
    const bytes = await exportarWord(
      [{ id: "c1", titulo: "Capítulo 1", orden: 0 }],
      [{ id: "e1", capituloId: "c1", titulo: "Inicio", orden: 0, contenido: JSON.stringify(doc), notas: "", palabras: 6, actualizado: 0 }],
      { titulo: "Mi novela", autor: "Miguel" },
    );
    expect(bytes.length).toBeGreaterThan(1000);
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
  });
});
