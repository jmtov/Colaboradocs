import { describe, expect, it } from 'vitest';
import { labelsLine } from './Card.utils';

const catalog = [
  { id: 'a', name: 'Comunicaciones', groupId: 'g1' },
  { id: 'b', name: 'Diciembre', groupId: 'g2' },
  { id: 'c', name: 'Salud', groupId: 'g1' },
  { id: 'd', name: 'Suelta', groupId: null },
].map((l) => ({ ...l, description: null, icon: null, color: null }));
const groups = [
  { id: 'g1', name: 'Ejes' },
  { id: 'g2', name: 'Ciclos' },
];
const pick = (...ids: string[]) =>
  catalog
    .filter((l) => ids.includes(l.id))
    .map(({ id, name }) => ({ id, name }));

describe('labelsLine', () => {
  it('agrupa por grupo, en el orden del catálogo, y deja las sueltas al final', () => {
    expect(labelsLine(pick('d', 'b', 'c', 'a'), catalog, groups)).toBe(
      'Ejes: Comunicaciones, Salud – Ciclos: Diciembre – Suelta',
    );
  });

  it('sin catálogo cargado, solo los nombres', () => {
    expect(labelsLine(pick('a', 'b'), [], [])).toBe(
      'Comunicaciones – Diciembre',
    );
  });
});
