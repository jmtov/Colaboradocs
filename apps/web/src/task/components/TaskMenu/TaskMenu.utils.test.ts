import { describe, expect, it } from 'vitest';
import { canSetStatusFrom } from './TaskMenu.utils';

describe('canSetStatusFrom', () => {
  it('cualquier tarea con estado se puede mover desde el menú, también una hecha', () => {
    expect(canSetStatusFrom('todo')).toBe(true);
    expect(canSetStatusFrom('doing')).toBe(true);
    expect(canSetStatusFrom('done')).toBe(true);
    expect(canSetStatusFrom(undefined)).toBe(false);
  });
});
