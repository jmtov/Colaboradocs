import type { DocumentSection } from '@colaboradocs/review-core';
import type { Editor } from '@tiptap/core';

export type DocumentEditorProps = {
  /** Las secciones al abrir. Solo se leen al montar: el editor es el dueño del texto. */
  sections: DocumentSection[];
  /** Cada cambio entrega todas las secciones en el formato del documento. */
  onChange: (sections: DocumentSection[]) => void;
  /** Se llama con el id de la sección cuyo botón de ajustes se tocó. */
  onSettings?: (id: string) => void;
  /** Se llama al tocar una cita («[2, 3]»): su posición en el documento y su texto. */
  onEditCitation?: (pos: number, text: string) => void;
  /** Las personas del documento (cómo se escribe -> nombre registrado), para marcarlas en el texto. */
  getPeople?: () => Record<string, string>;
  /** Se llama al tocar un nombre de persona: su clave y el nombre registrado. */
  onEditPerson?: (key: string, name: string) => void;
  /** Se llama al tocar el botón de ajustes que sale sobre la tabla del cursor. */
  onEditTable?: () => void;
  /** Para quien necesite comandos (barra de herramientas, panel, tests). */
  onReady?: (editor: Editor) => void;
};
