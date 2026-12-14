import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useMemo, useState } from "react";
import { guardarArchivo } from "../data/plataforma";
import { nuevoId } from "../data/repo";
import type { Capitulo, Escena } from "../domain/types";
import { aMarkdown, contarPalabras, parsearDoc, type Nodo } from "../export/tiptap";
import { exportarWord } from "../export/word";
import { useAutoguardado, useProyecto } from "../store";

export function ManuscritoView() {
  const { capitulos, escenas, guardar, borrar, info, revision } = useProyecto();
  const [sel, setSel] = useState<string>();
  const [abiertos, setAbiertos] = useState<Record<string, boolean>>({});
  const caps = [...capitulos].sort((a, b) => a.orden - b.orden);
  const deCap = (id: string) => escenas.filter((e) => e.capituloId === id).sort((a, b) => a.orden - b.orden);
  const total = escenas.reduce((s, e) => s + e.palabras, 0);
  const actual = escenas.find((e) => e.id === sel);

  const nuevoCapitulo = async () => {
    const c: Capitulo = { id: nuevoId(), titulo: `Capítulo ${caps.length + 1}`, orden: (caps.at(-1)?.orden ?? -1) + 1 };
    await guardar("capitulos", c);
    setAbiertos((a) => ({ ...a, [c.id]: true }));
  };
  const nuevaEscena = async (cap: Capitulo) => {
    const lista = deCap(cap.id);
    const e: Escena = {
      id: nuevoId(),
      capituloId: cap.id,
      titulo: `Escena ${lista.length + 1}`,
      orden: (lista.at(-1)?.orden ?? -1) + 1,
      contenido: "",
      notas: "",
      palabras: 0,
      actualizado: Date.now(),
    };
    await guardar("escenas", e);
    setAbiertos((a) => ({ ...a, [cap.id]: true }));
    setSel(e.id);
  };
  const moverCap = async (i: number, d: number) => {
    const a = caps[i], b = caps[i + d];
    if (a && b) await Promise.all([guardar("capitulos", { ...a, orden: b.orden }), guardar("capitulos", { ...b, orden: a.orden })]);
  };
  const moverEscena = async (lista: Escena[], i: number, d: number) => {
    const a = lista[i], b = lista[i + d];
    if (a && b) await Promise.all([guardar("escenas", { ...a, orden: b.orden }), guardar("escenas", { ...b, orden: a.orden })]);
  };
  const borrarCap = async (c: Capitulo) => {
    const n = deCap(c.id).length;
    if (!confirm(n ? `¿Borrar "${c.titulo}" y sus ${n} escenas?` : `¿Borrar "${c.titulo}"?`)) return;
    for (const e of deCap(c.id)) await borrar("escenas", e.id);
    await borrar("capitulos", c.id);
  };
  const exportar = async () => {
    const bytes = await exportarWord(capitulos, escenas, { titulo: info.nombre, autor: info.autor });
    await guardarArchivo(`${info.nombre}.docx`, bytes, "docx");
  };

  return (
    <div className={`dos-columnas${actual ? " con-seleccion" : ""}`}>
      <aside className="lista arbol">
        <div className="cabecera-lista">
          <strong>{total.toLocaleString("es")} palabras</strong>
          <button className="secundario" onClick={exportar} disabled={!capitulos.length}>
            Exportar a Word
          </button>
        </div>
        {caps.map((c, i) => {
          const lista = deCap(c.id);
          return (
            <div key={c.id} className="capitulo">
              <div className="fila">
                <button className="icono" onClick={() => setAbiertos((a) => ({ ...a, [c.id]: !a[c.id] }))}>
                  {abiertos[c.id] ? "▾" : "▸"}
                </button>
                <input className="en-linea" value={c.titulo} onChange={(e) => guardar("capitulos", { ...c, titulo: e.target.value })} />
                <span className="menu-fila">
                  <button className="icono" title="Subir" onClick={() => moverCap(i, -1)}>↑</button>
                  <button className="icono" title="Bajar" onClick={() => moverCap(i, 1)}>↓</button>
                  <button className="icono" title="Nueva escena" onClick={() => nuevaEscena(c)}>+</button>
                  <button className="icono" title="Borrar capítulo" onClick={() => borrarCap(c)}>×</button>
                </span>
              </div>
              {abiertos[c.id] && (
                <ul>
                  {lista.map((e, j) => (
                    <li key={e.id} className={e.id === sel ? "activa" : ""} onClick={() => setSel(e.id)}>
                      <span>{e.titulo}</span>
                      <span className="tenue">{e.palabras}</span>
                      <span className="menu-fila">
                        <button className="icono" onClick={(ev) => (ev.stopPropagation(), moverEscena(lista, j, -1))}>↑</button>
                        <button className="icono" onClick={(ev) => (ev.stopPropagation(), moverEscena(lista, j, 1))}>↓</button>
                      </span>
                    </li>
                  ))}
                  {lista.length === 0 && (
                    <li className="tenue" onClick={() => nuevaEscena(c)}>
                      + Añadir escena
                    </li>
                  )}
                </ul>
              )}
            </div>
          );
        })}
        <div className="acciones">
          <button onClick={nuevoCapitulo}>+ Capítulo</button>
        </div>
      </aside>
      <section className="detalle">
        {actual && (
          <button className="volver" onClick={() => setSel(undefined)}>
            ← Capítulos
          </button>
        )}
        {actual ? (
          <EditorEscena key={actual.id + revision} escena={actual} capitulo={capitulos.find((c) => c.id === actual.capituloId)!} onBorrada={() => setSel(undefined)} />
        ) : (
          <p className="vacio">{caps.length ? "Elige una escena para escribir." : "Empieza creando un capítulo."}</p>
        )}
      </section>
    </div>
  );
}

function EditorEscena({ escena, capitulo, onBorrada }: { escena: Escena; capitulo: Capitulo; onBorrada(): void }) {
  const { guardar, borrar, repo } = useProyecto();
  const [titulo, setTitulo] = useState(escena.titulo);
  const [notas, setNotas] = useState(escena.notas);
  const [doc, setDoc] = useState<Nodo>(() => parsearDoc(escena.contenido));
  const [estado, setEstado] = useState("Guardado");

  const editor = useEditor({
    extensions: [StarterKit],
    content: doc,
    onUpdate: ({ editor }) => {
      setDoc(editor.getJSON() as Nodo);
      setEstado("Sin guardar…");
    },
  });

  const cambios = useMemo(() => ({ titulo, notas, doc }), [titulo, notas, doc]);
  useAutoguardado(cambios, async ({ titulo, notas, doc }) => {
    const contenido = JSON.stringify(doc);
    if (titulo === escena.titulo && notas === escena.notas && contenido === escena.contenido) return;
    const nueva: Escena = { ...escena, titulo, notas, contenido, palabras: contarPalabras(doc), actualizado: Date.now() };
    await guardar("escenas", nueva);
    await repo.reflejarEscena?.(capitulo, nueva, aMarkdown(doc)).catch(() => undefined);
    setEstado("Guardado");
  });

  const activo = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive("bold"),
      italic: e?.isActive("italic"),
      strike: e?.isActive("strike"),
      h: e?.isActive("heading", { level: 3 }),
      cita: e?.isActive("blockquote"),
    }),
  });

  return (
    <div className="escena">
      <header>
        <input className="titulo" value={titulo} onChange={(e) => (setTitulo(e.target.value), setEstado("Sin guardar…"))} />
        <span className="tenue">
          {capitulo.titulo} · {contarPalabras(doc)} palabras · {estado}
        </span>
        <button
          className="peligro"
          onClick={async () => {
            if (confirm(`¿Borrar la escena "${escena.titulo}"?`)) {
              await borrar("escenas", escena.id);
              onBorrada();
            }
          }}
        >
          Borrar
        </button>
      </header>
      <div className="barra">
        <button className={activo?.bold ? "on" : ""} onClick={() => editor?.chain().focus().toggleBold().run()}>
          <b>N</b>
        </button>
        <button className={activo?.italic ? "on" : ""} onClick={() => editor?.chain().focus().toggleItalic().run()}>
          <i>K</i>
        </button>
        <button className={activo?.strike ? "on" : ""} onClick={() => editor?.chain().focus().toggleStrike().run()}>
          <s>S</s>
        </button>
        <button className={activo?.h ? "on" : ""} onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}>
          Título
        </button>
        <button className={activo?.cita ? "on" : ""} onClick={() => editor?.chain().focus().toggleBlockquote().run()}>
          Cita
        </button>
        <button onClick={() => editor?.chain().focus().setHorizontalRule().run()}>* * *</button>
        <span className="separa" />
        <button onClick={() => editor?.chain().focus().undo().run()}>Deshacer</button>
        <button onClick={() => editor?.chain().focus().redo().run()}>Rehacer</button>
      </div>
      <div className="cuerpo-escena">
        <EditorContent editor={editor} className="papel" />
        <aside className="notas">
          <h3>Notas de la escena</h3>
          <textarea value={notas} placeholder="Ideas, pendientes, qué debe pasar aquí…" onChange={(e) => (setNotas(e.target.value), setEstado("Sin guardar…"))} />
        </aside>
      </div>
    </div>
  );
}
