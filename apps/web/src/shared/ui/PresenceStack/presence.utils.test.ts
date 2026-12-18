import { describe, expect, it } from 'vitest';
import { presenceText } from './presence.utils';

describe('presenceText', () => {
  it('una persona viendo un documento', () => {
    expect(presenceText(['Ana'], 'document')).toBe(
      'Ana está viendo este documento',
    );
  });

  it('varias personas viendo un documento: el verbo va en plural y la lista con «y»', () => {
    expect(presenceText(['Ana', 'Luis'], 'document')).toBe(
      'Ana y Luis están viendo este documento',
    );
  });

  it('una persona conectada: «conectado» en singular', () => {
    expect(presenceText(['Ana'], 'online')).toBe('Ana está conectado');
  });

  it('varias conectadas: plural y coma antes de la última', () => {
    expect(presenceText(['Ana', 'Luis', 'Sara'], 'online')).toBe(
      'Ana, Luis y Sara están conectados',
    );
  });
});
