import { describe, expect, it } from 'vitest';
import type { SelectItem } from './SelectSheet.types';
import { buildSections, summarizeSelection } from './SelectSheet.utils';

const items: SelectItem[] = [
  { id: 'a', title: 'Redes', groupId: 'g1' },
  { id: 'b', title: 'Salud', groupId: 'g2', description: 'Territorio' },
  { id: 'c', title: 'Sin grupo' },
  { id: 'd', title: 'Grupo borrado', groupId: 'x' },
];
const groups = [
  { id: 'g2', title: 'Segundo' },
  { id: 'g1', title: 'Primero' },
];

describe('buildSections', () => {
  it('sigue el orden de los grupos y deja al final lo sin grupo (o de un grupo que ya no existe)', () => {
    expect(
      buildSections(items, groups, '').map((s) => [
        s.group?.id ?? null,
        s.items.map((i) => i.id),
      ]),
    ).toEqual([
      ['g2', ['b']],
      ['g1', ['a']],
      [null, ['c', 'd']],
    ]);
  });

  it('busca por título y descripción, sin acentos, y descarta las secciones vacías', () => {
    expect(
      buildSections(items, groups, 'TERRITORIO').map((s) => s.group?.id),
    ).toEqual(['g2']);
    expect(buildSections(items, groups, 'zzz')).toEqual([]);
  });

  it('sin grupos, una sola sección', () => {
    expect(buildSections(items, [], '').map((s) => s.group)).toEqual([null]);
  });
});

describe('summarizeSelection', () => {
  it('muestra los primeros y cuenta el resto; vacío, el texto de «nada»', () => {
    expect(summarizeSelection(items, ['a', 'b', 'c'], 2, 'Ninguna')).toBe(
      'Redes, Salud +1',
    );
    expect(summarizeSelection(items, ['a'], 2, 'Ninguna')).toBe('Redes');
    expect(summarizeSelection(items, [], 2, 'Ninguna')).toBe('Ninguna');
    // Un id que ya no está en la lista no cuenta.
    expect(summarizeSelection(items, ['zzz'], 2, 'Ninguna')).toBe('Ninguna');
  });
});
