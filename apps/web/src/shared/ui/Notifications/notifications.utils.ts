/** La página donde viven los comentarios de un documento o una presentación (`deck:<id>`). */
export function threadPath(documentId: string): string {
  return documentId.startsWith('deck:')
    ? `/p/${encodeURIComponent(documentId.slice('deck:'.length))}`
    : `/d/${encodeURIComponent(documentId)}`;
}

export function kindLabel(documentId: string): string {
  return documentId.startsWith('deck:')
    ? 'Comentario en presentación'
    : 'Comentario en documento';
}
