import type { DocumentEditors } from '@colaboradocs/review-core';

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Lo que dice la fila «Quién puede editar»: sin nadie más, «Solo admins y quien lo creó». */
export function editorsSummary(editors: DocumentEditors): string {
  const parts = [
    editors.people.length > 0
      ? count(editors.people.length, 'persona', 'personas')
      : null,
    editors.labelIds.length > 0
      ? count(editors.labelIds.length, 'etiqueta', 'etiquetas')
      : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' y ') : 'Solo admins y quien lo creó';
}
