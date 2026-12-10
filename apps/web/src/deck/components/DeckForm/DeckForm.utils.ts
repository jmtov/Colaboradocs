import { type Deck, defaultSlide } from '@colaboradocs/deck-core';
import type { FieldErrors } from '@/shared/form/form.types';
import { idProblem } from '@/shared/utils/id.utils';

/** La presentación más chica que el servidor acepta: una slide de portada para empezar. */
export function blankDeck(id: string, title: string, themeId: string): Deck {
  return {
    version: 1,
    id,
    title,
    lang: 'es',
    theme: themeId,
    slides: [defaultSlide('cover')],
  };
}

/** Los campos del formulario de una presentación nueva. */
export type DeckField = 'title' | 'id' | 'theme';

/** Qué falta para crear la presentación: título, un id válido y libre, y un tema. */
export function deckFormErrors(form: {
  title: string;
  id: string;
  themeId: string;
  exists: boolean;
}): FieldErrors<DeckField> {
  if (form.title.trim() === '') {
    return { title: 'Escribe el título de la presentación.' };
  }
  const problem = idProblem(
    form.id,
    form.exists,
    'Ya hay una presentación con ese id.',
  );
  if (problem) return { id: problem };
  if (form.id === '') return { id: 'Escribe el id de la presentación.' };
  return form.themeId === '' ? { theme: 'Elige un tema.' } : {};
}
