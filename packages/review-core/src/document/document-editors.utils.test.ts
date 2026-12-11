import { describe, expect, it } from 'vitest';
import { validateEditorsInput } from './document-editors.utils';

describe('validateEditorsInput', () => {
  it('acepta las dos listas, sin repetidos, y vacías', () => {
    expect(
      validateEditorsInput({ personIds: ['a', 'a', 'b'], labelIds: ['x'] }),
    ).toEqual({ ok: true, value: { personIds: ['a', 'b'], labelIds: ['x'] } });
    expect(validateEditorsInput({ personIds: [], labelIds: [] }).ok).toBe(true);
  });

  it('rechaza lo que no es una lista de ids', () => {
    expect(validateEditorsInput(null).ok).toBe(false);
    expect(validateEditorsInput({ personIds: 'a', labelIds: [] }).ok).toBe(
      false,
    );
    expect(validateEditorsInput({ personIds: [], labelIds: ['A B'] }).ok).toBe(
      false,
    );
    expect(validateEditorsInput({ personIds: [] }).ok).toBe(false);
  });

  it('tope de 30 entre personas y etiquetas', () => {
    const many = Array.from({ length: 16 }, (_, i) => `p${i}`);
    const more = Array.from({ length: 15 }, (_, i) => `l${i}`);
    expect(validateEditorsInput({ personIds: many, labelIds: more }).ok).toBe(
      false,
    );
    expect(
      validateEditorsInput({ personIds: many.slice(0, 15), labelIds: more }).ok,
    ).toBe(true);
  });
});
