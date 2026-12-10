import { describe, expect, it } from 'vitest';
import { initialsOf, squareCrop } from './avatar.utils';

describe('squareCrop', () => {
  it('toma el cuadrado del centro de una foto horizontal o vertical', () => {
    expect(squareCrop(400, 200)).toEqual({ x: 100, y: 0, side: 200 });
    expect(squareCrop(200, 400)).toEqual({ x: 0, y: 100, side: 200 });
    expect(squareCrop(300, 300)).toEqual({ x: 0, y: 0, side: 300 });
  });
});

describe('initialsOf', () => {
  it('las dos primeras palabras, en mayúscula', () => {
    expect(initialsOf('dev quique')).toBe('DQ');
    expect(initialsOf('  Ana   María   Gómez ')).toBe('AM');
    expect(initialsOf('Luis')).toBe('L');
    expect(initialsOf('   ')).toBe('');
  });
});
