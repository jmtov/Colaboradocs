/**
 * La descripción de una tarea: un subconjunto del JSON de TipTap (el editor básico: negrita, cursiva,
 * enlaces, listas y encabezados). El Worker la valida contra esta forma exacta; nada fuera de ella se guarda.
 */
export type RichMark =
  | { type: 'bold' }
  | { type: 'italic' }
  | { type: 'link'; attrs: { href: string } };

export type RichText = { type: 'text'; text: string; marks?: RichMark[] };
export type RichBreak = { type: 'hardBreak' };
export type RichInline = RichText | RichBreak;

export type RichParagraph = { type: 'paragraph'; content?: RichInline[] };
export type RichListItem = {
  type: 'listItem';
  content: (RichParagraph | RichList)[];
};
export type RichList = {
  type: 'bulletList' | 'orderedList';
  content: RichListItem[];
};
/** Un encabezado de sección («Criterio de aceptación»): nivel 3 o 4, el 2 es el título de la hoja. */
export type RichHeading = {
  type: 'heading';
  attrs: { level: 3 | 4 };
  content?: RichInline[];
};

export type RichBlock = RichParagraph | RichHeading | RichList;

export type RichDoc = { type: 'doc'; content: RichBlock[] };
