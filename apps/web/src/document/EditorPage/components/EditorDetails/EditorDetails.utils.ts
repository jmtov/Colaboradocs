const formatter = new Intl.DateTimeFormat('es', { dateStyle: 'long' });

/** «15 de diciembre de 2026» a partir de AAAA-MM-DD (el día no se corre por la zona horaria). */
export function formatDocumentDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return 'Sin fecha';
  return formatter.format(new Date(year, month - 1, day));
}
