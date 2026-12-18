import { describe, expect, it } from 'vitest';
import type { DocumentKind, DocumentListItem } from './document.types';
import {
  countKinds,
  documentDate,
  filterDocuments,
  kindOf,
  matchesQuery,
  sortDocuments,
  summarizePeople,
} from './document-groups.utils';

const item = (
  id: string,
  type: DocumentKind,
  updated = '2026-11-01',
): DocumentListItem => ({
  id,
  title: id,
  description: null,
  version: '0.1',
  updated,
  type,
  date: null,
  owner: null,
  attendees: null,
  openThreads: 0,
  comments: 0,
  approvals: 0,
  lastActivityAt: null,
  labels: [],
});

const doc = (
  id: string,
  type: DocumentKind,
  extra: Partial<DocumentListItem> = {},
): DocumentListItem => ({ ...item(id, type), ...extra });

describe('sortDocuments', () => {
  it('una sola lista: el último editado primero, sin agrupar por tipo', () => {
    const sorted = sortDocuments([
      item('otro-viejo', 'other', '2026-09-01'),
      item('acta-vieja', 'minutes', '2026-10-01'),
      item('ini-media', 'initiative', '2026-11-05'),
      item('guia-nueva', 'guide', '2026-11-25'),
      item('acta-nueva', 'minutes', '2026-11-20'),
    ]);
    expect(sorted.map((i) => i.id)).toEqual([
      'guia-nueva',
      'acta-nueva',
      'ini-media',
      'acta-vieja',
      'otro-viejo',
    ]);
  });

  it('a igual fecha, por título', () => {
    const sorted = sortDocuments([
      item('b', 'guide', '2026-11-01'),
      item('a', 'other', '2026-11-01'),
      item('c', 'initiative', '2026-11-01'),
    ]);
    expect(sorted.map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('ordena por `updated`, no por la fecha de elaboración (`date`)', () => {
    const sorted = sortDocuments([
      doc('vieja-publicada-ayer', 'minutes', {
        date: '2026-10-01',
        updated: '2026-11-24',
      }),
      doc('sin-fecha', 'minutes', { updated: '2026-11-10' }),
      doc('nueva', 'minutes', { date: '2026-11-20', updated: '2026-11-21' }),
    ]);
    expect(sorted.map((i) => i.id)).toEqual([
      'vieja-publicada-ayer',
      'nueva',
      'sin-fecha',
    ]);
  });

  it('no cambia la lista que recibe', () => {
    const items = [
      item('b', 'guide', '2026-01-01'),
      item('a', 'guide', '2026-02-01'),
    ];
    sortDocuments(items);
    expect(items.map((i) => i.id)).toEqual(['b', 'a']);
  });

  it('un tipo desconocido o ausente cae en «otro»', () => {
    const odd = {
      ...item('x', 'other'),
      type: undefined,
    } as unknown as DocumentListItem;
    expect(kindOf(odd)).toBe('other');
  });
});

describe('documentDate', () => {
  it('usa la fecha y, sin ella, updated', () => {
    expect(documentDate(doc('a', 'minutes', { date: '2026-01-02' }))).toBe(
      '2026-01-02',
    );
    expect(documentDate(doc('b', 'minutes', { updated: '2026-03-04' }))).toBe(
      '2026-03-04',
    );
  });
});

describe('countKinds', () => {
  it('cuenta por tipo y omite los vacíos', () => {
    const counts = countKinds([
      item('a', 'minutes'),
      item('b', 'minutes'),
      item('c', 'initiative'),
    ]);
    expect(counts.map((c) => [c.kind, c.count])).toEqual([
      ['initiative', 1],
      ['minutes', 2],
    ]);
  });
});

describe('filterDocuments', () => {
  const items = [
    doc('1', 'initiative', { title: 'Ejes y participación 2027' }),
    doc('2', 'minutes', {
      title: 'Reunión de comunicaciones',
      attendees: 'Quique, Daniela Montañez',
    }),
    doc('3', 'guide', { title: 'Cómo votar', description: 'Paso a paso' }),
  ];
  const ids = (list: DocumentListItem[]) => list.map((i) => i.id);

  it('sin filtro devuelve todo', () => {
    expect(ids(filterDocuments(items, { query: '  ', kind: null }))).toEqual([
      '1',
      '2',
      '3',
    ]);
  });

  it('filtra por tipo', () => {
    expect(ids(filterDocuments(items, { query: '', kind: 'minutes' }))).toEqual(
      ['2'],
    );
  });

  it('filtra por etiqueta, y el nombre de una etiqueta también se busca', () => {
    const labelled = [
      doc('1', 'other', { labels: [{ id: 'salud', name: 'Salud' }] }),
      doc('2', 'other', { labels: [{ id: 'fin', name: 'Finanzas' }] }),
      doc('3', 'other'),
    ];
    expect(
      ids(filterDocuments(labelled, { query: '', kind: null, labelId: 'fin' })),
    ).toEqual(['2']);
    expect(
      ids(filterDocuments(labelled, { query: 'salud', kind: null })),
    ).toEqual(['1']);
    expect(
      ids(filterDocuments(labelled, { query: '', kind: null, labelId: null })),
    ).toEqual(['1', '2', '3']);
  });

  it('busca sin importar tildes ni mayúsculas, en título, descripción y personas', () => {
    const find = (query: string) =>
      ids(filterDocuments(items, { query, kind: null }));
    expect(find('participacion')).toEqual(['1']);
    expect(find('COMO')).toEqual(['3']);
    expect(find('paso')).toEqual(['3']);
    expect(find('montanez')).toEqual(['2']);
  });

  it('todas las palabras deben coincidir, y el nombre del tipo cuenta', () => {
    expect(
      ids(filterDocuments(items, { query: 'reunion quique', kind: null })),
    ).toEqual(['2']);
    expect(
      ids(filterDocuments(items, { query: 'reunion votar', kind: null })),
    ).toEqual([]);
    expect(ids(filterDocuments(items, { query: 'guía', kind: null }))).toEqual([
      '3',
    ]);
  });

  it('combina tipo y texto', () => {
    expect(
      ids(filterDocuments(items, { query: 'reunion', kind: 'guide' })),
    ).toEqual([]);
  });
});

describe('summarizePeople', () => {
  it('con tres o menos, los muestra todos', () => {
    expect(summarizePeople('Ana, Luis, Eva')).toEqual({
      shown: ['Ana', 'Luis', 'Eva'],
      more: 0,
    });
  });

  it('con más, muestra tres y cuenta el resto', () => {
    expect(summarizePeople('A, B, C, D, E')).toEqual({
      shown: ['A', 'B', 'C'],
      more: 2,
    });
  });

  it('ignora espacios y comas vacías', () => {
    expect(summarizePeople(' A ,, B, ')).toEqual({
      shown: ['A', 'B'],
      more: 0,
    });
  });
});

describe('matchesQuery', () => {
  it('todas las palabras en alguno de los campos, sin tildes ni mayúsculas', () => {
    expect(
      matchesQuery('plan ORIENTE', ['Plan de acción', null, 'Oriente']),
    ).toBe(true);
    expect(matchesQuery('accion', ['Plan de acción'])).toBe(true);
    expect(matchesQuery('plan sur', ['Plan de acción', 'Oriente'])).toBe(false);
  });

  it('una búsqueda vacía o de espacios coincide con todo', () => {
    expect(matchesQuery('', ['x'])).toBe(true);
    expect(matchesQuery('   ', [])).toBe(true);
  });
});
