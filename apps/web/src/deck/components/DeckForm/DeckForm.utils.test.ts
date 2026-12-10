import { validateDeck } from '@colaboradocs/deck-core';
import { neutralTheme } from '@colaboradocs/themes';
import { describe, expect, it } from 'vitest';
import { blankDeck, deckFormErrors } from './DeckForm.utils';

describe('blankDeck', () => {
  it('es un deck que el servidor acepta (válido contra su tema)', () => {
    const deck = blankDeck('mi-charla', 'Mi charla', 'neutral');
    expect(validateDeck(deck, neutralTheme)).toEqual([]);
    expect(deck).toMatchObject({
      id: 'mi-charla',
      title: 'Mi charla',
      theme: 'neutral',
    });
    expect(deck.slides).toHaveLength(1);
  });
});

describe('deckFormErrors', () => {
  const ok = {
    title: 'Charla',
    id: 'charla',
    themeId: 'neutral',
    exists: false,
  };

  it('pide primero el título, luego un id válido y libre, y al final el tema', () => {
    expect(deckFormErrors({ ...ok, title: '', id: '', themeId: '' })).toEqual({
      title: 'Escribe el título de la presentación.',
    });
    expect(deckFormErrors({ ...ok, id: 'Mal Id', themeId: '' })).toEqual({
      id: 'Solo minúsculas, números y guiones.',
    });
    expect(deckFormErrors({ ...ok, exists: true })).toEqual({
      id: 'Ya hay una presentación con ese id.',
    });
    expect(deckFormErrors({ ...ok, themeId: '' })).toEqual({
      theme: 'Elige un tema.',
    });
    expect(deckFormErrors(ok)).toEqual({});
  });
});
