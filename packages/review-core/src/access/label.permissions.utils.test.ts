import { describe, expect, it } from 'vitest';
import { canOnLabel } from './label.permissions.utils';

const admin = { isAdmin: true, isAgent: false };
const agent = { isAdmin: false, isAgent: true };
const person = { isAdmin: false, isAgent: false };

describe('canOnLabel', () => {
  it('un admin puede todo en cualquier etiqueta, sin necesitar un rol', () => {
    expect(canOnLabel(admin, 'label:edit', [])).toBe(true);
    expect(canOnLabel(admin, 'label:assign', [])).toBe(true);
  });

  it('una persona solo puede lo que le dan sus roles en esa etiqueta', () => {
    expect(canOnLabel(person, 'label:edit', [])).toBe(false);
    expect(canOnLabel(person, 'label:edit', ['label:edit'])).toBe(true);
    expect(canOnLabel(person, 'label:assign', ['label:edit'])).toBe(false);
    expect(
      canOnLabel(person, 'label:assign', ['label:edit', 'label:assign']),
    ).toBe(true);
  });

  it('el agente no edita etiquetas por sí mismo', () => {
    expect(canOnLabel(agent, 'label:edit', [])).toBe(false);
  });
});
