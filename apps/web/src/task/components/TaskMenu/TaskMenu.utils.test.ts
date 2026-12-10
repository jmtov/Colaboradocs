import { describe, expect, it } from 'vitest';
import { canSetStatusFrom } from './TaskMenu.utils';

describe('canSetStatusFrom', () => {
  it('por hacer y en curso se pueden mover desde el menú; una hecha se reabre con la marca', () => {
    expect(canSetStatusFrom('todo')).toBe(true);
    expect(canSetStatusFrom('doing')).toBe(true);
    expect(canSetStatusFrom('done')).toBe(false);
    expect(canSetStatusFrom(undefined)).toBe(false);
  });
});
