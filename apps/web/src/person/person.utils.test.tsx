import { describe, expect, it, vi } from 'vitest';
import { namedPersonItems, personItems } from './person.utils';

describe('personItems', () => {
  const people = [
    { id: 'r1', name: 'Ana', municipality: 'La Ceja' },
    { id: 'r2', name: 'Luis', municipality: null },
  ];

  it('«Yo» es quien mira; el municipio va como etiqueta', () => {
    expect(personItems(people, 'r1', undefined)).toMatchObject([
      { id: 'r1', title: 'Yo', description: 'La Ceja', leading: undefined },
      { id: 'r2', title: 'Luis', description: undefined, leading: undefined },
    ]);
  });

  it('quien ya tiene la tarea sale aunque no esté en la lista', () => {
    const task = { assigneeId: 'r9', assigneeName: 'Eva' } as never;
    expect(personItems(people, 'r1', task).at(-1)).toMatchObject({
      id: 'r9',
      title: 'Eva',
    });
  });
});

describe('namedPersonItems', () => {
  const people = [
    { name: 'Ana', municipality: 'La Ceja' },
    { name: 'Luis', municipality: null },
  ];

  it('usa el nombre como id; el municipio y «En el documento» van bajo el nombre', () => {
    expect(namedPersonItems(people, { mentioned: ['Ana', 'Luis'] })).toEqual([
      {
        id: 'Ana',
        title: 'Ana',
        description: 'La Ceja · En el documento',
        leading: undefined,
      },
      {
        id: 'Luis',
        title: 'Luis',
        description: 'En el documento',
        leading: undefined,
      },
    ]);
  });

  it('la imagen va en el slot `leading` de cada fila', () => {
    const avatarOf = vi.fn((id: string | undefined, name: string) => () => (
      <span>{`${id}:${name}`}</span>
    ));
    const items = namedPersonItems(
      [{ id: 'r1', name: 'Ana', municipality: null, avatarAt: 'v1' }],
      { avatarOf },
    );
    expect(avatarOf).toHaveBeenCalledWith('r1', 'Ana', 'v1');
    expect(items[0]?.leading).toBeTypeOf('function');
  });

  it('conserva, al principio, a quien estaba escrito y ya no está registrado', () => {
    const items = namedPersonItems(people, { extra: ['Ana', 'Pedro'] });
    expect(items.map((item) => item.id)).toEqual(['Pedro', 'Ana', 'Luis']);
  });
});
