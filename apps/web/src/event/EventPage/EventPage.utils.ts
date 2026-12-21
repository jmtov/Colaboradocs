import { type EventGuest, matchesQuery } from '@colaboradocs/review-core';

export type GuestView = 'all' | 'attended' | 'pending';

export function visibleGuests(
  guests: EventGuest[],
  query: string,
  view: GuestView,
): EventGuest[] {
  return guests.filter(
    (guest) =>
      (view === 'all' || Boolean(guest.attendedAt)) &&
      matchesQuery(query, [
        guest.name,
        guest.phone,
        guest.neighborhood,
        guest.municipality,
      ]),
  );
}

/** Una celda de CSV; el apóstrofo evita que Excel la ejecute como fórmula. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** La lista del evento como CSV, con BOM para que Excel lea las tildes. */
export function guestsCsv(guests: EventGuest[]): string {
  const rows = [
    ['Nombre', 'Teléfono', 'Barrio o vereda', 'Municipio', 'Asistió'],
    ...guests.map((guest) => [
      guest.name,
      guest.phone,
      guest.neighborhood,
      guest.municipality,
      guest.attendedAt ? 'Sí' : 'No',
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`;
}
