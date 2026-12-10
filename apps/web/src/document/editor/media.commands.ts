import type { Editor } from '@tiptap/core';

/** Poner una imagen adjunta en el cursor (como bloque propio). */
export function insertImage(editor: Editor, src: string, alt: string): void {
  editor
    .chain()
    .focus()
    .insertContent({ type: 'documentImage', attrs: { src, alt } })
    .run();
}

/** Una tabla de 3 × 3 con la primera fila de encabezado, con el cursor en su primera celda. */
export function insertTable(editor: Editor): void {
  editor
    .chain()
    .focus()
    .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
    .run();
}

/** Si la primera fila de la tabla del cursor es de encabezado. */
export function headerRowOn(editor: Editor): boolean {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === 'table') {
      return (
        $from.node(depth).firstChild?.firstChild?.type.name === 'tableHeader'
      );
    }
  }
  return false;
}

export function inTable(editor: Editor): boolean {
  return editor.isActive('table');
}

/** Lo que se puede hacer con la tabla donde está el cursor. */
export const TABLE_ACTIONS = [
  'addRow',
  'addColumn',
  'deleteRow',
  'deleteColumn',
  'toggleHeader',
  'deleteTable',
] as const;
export type TableAction = (typeof TABLE_ACTIONS)[number];

export function runTableAction(editor: Editor, action: TableAction): void {
  const chain = editor.chain().focus();
  switch (action) {
    case 'addRow':
      chain.addRowAfter().run();
      break;
    case 'addColumn':
      chain.addColumnAfter().run();
      break;
    case 'deleteRow':
      chain.deleteRow().run();
      break;
    case 'deleteColumn':
      chain.deleteColumn().run();
      break;
    case 'toggleHeader':
      chain.toggleHeaderRow().run();
      break;
    case 'deleteTable':
      chain.deleteTable().run();
      break;
  }
}
