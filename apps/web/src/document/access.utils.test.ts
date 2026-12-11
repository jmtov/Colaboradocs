import { describe, expect, it } from 'vitest';
import { credits, whoWhen } from './access.utils';

describe('whoWhen', () => {
  it('junta el nombre y la fecha; sin datos, una raya', () => {
    expect(whoWhen({ name: 'Ana' }, null)).toBe('Ana');
    expect(whoWhen(null, null)).toBe('—');
    expect(whoWhen({ name: 'Ana' }, '2026-12-11T15:30:00Z')).toMatch(
      /^Ana · .*2026/,
    );
  });
});

const base = {
  canEdit: false,
  canManage: false,
  createdBy: { id: 'a', name: 'Ana' },
  createdAt: '2026-12-11T15:30:00Z',
  updatedBy: null,
  updatedAt: null,
  editors: { people: [], labelIds: [] },
};

describe('credits', () => {
  it('dice quién creó o, si hubo un reemplazo, solo quién editó', () => {
    expect(credits(null)).toEqual([]);
    expect(credits(base)).toHaveLength(1);
    expect(credits(base)[0]).toMatch(/^Creado por Ana · /);
    const edited = credits({
      ...base,
      updatedBy: { id: 'l', name: 'Luis' },
      updatedAt: '2026-12-12T09:00:00Z',
    });
    expect(edited).toHaveLength(1);
    expect(edited[0]).toMatch(/^Editado por Luis · /);
  });

  it('si quien lo creó ya no existe, no deja «por» sin nombre', () => {
    const lines = credits({ ...base, createdBy: null });
    expect(lines[0]).toMatch(/^Creado el .*2026/);
    expect(lines[0]).not.toContain(' por ');
  });
});
