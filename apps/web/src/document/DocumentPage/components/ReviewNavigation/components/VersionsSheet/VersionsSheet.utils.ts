import type { DocumentVersionItem } from '@colaboradocs/review-core';

const day = new Intl.DateTimeFormat('es', { dateStyle: 'medium' });
const hour = new Intl.DateTimeFormat('es', { timeStyle: 'short' });

/** «Publicada el 10 nov 2026 a las 11:24», «Reemplazada el…» o, la última fila, «Creado el…». Quién lo hizo va aparte. */
export function describeVersion(item: DocumentVersionItem): string {
  const date = new Date(item.at);
  const when = Number.isNaN(date.getTime())
    ? ''
    : ` el ${day.format(date)} a las ${hour.format(date)}`;
  let action = item.current ? 'Publicada' : 'Reemplazada';
  if (item.created) action = 'Creado';
  return `${action}${when}`;
}
