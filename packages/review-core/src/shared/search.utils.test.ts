import { describe, expect, it } from 'vitest';
import { matchesSearch } from './search.utils';

describe('matchesSearch', () => {
  it('sin distinguir mayúsculas ni acentos, con todas las palabras en cualquier orden', () => {
    expect(matchesSearch('María Gómez', 'GOMEZ maria')).toBe(true);
    expect(matchesSearch('María Gómez', 'luis')).toBe(false);
    expect(matchesSearch('María Gómez', '  ')).toBe(true);
  });
});
