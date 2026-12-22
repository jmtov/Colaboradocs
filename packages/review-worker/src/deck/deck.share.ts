import type { Deck } from '@colaboradocs/deck-core';
import {
  base64ToBytes,
  findDeck,
  findDeckFile,
  findTheme,
  findThemeFile,
  listDeckFilePaths,
} from '@/deck/deck.queries';
import type { ShareResolver } from '@/share/share.route';

/** Una ruta de archivo segura: sin carpetas hacia arriba ni rutas absolutas. */
const FILE_PATTERN = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;

/** El deck sin las notas del orador (que son del equipo), con las rutas de sus archivos. */
function publicDeck(deck: Deck): Deck {
  return {
    ...deck,
    slides: deck.slides.map(({ notes: _notes, ...slide }) => slide),
  };
}

/**
 * Qué ve quien abre el enlace de una presentación: la versión publicada vigente, su tema y sus archivos.
 * Nada de comentarios, etiquetas, borradores, notas ni quién la editó.
 */
export const deckShare: ShareResolver = {
  async load(db, id) {
    const deck = await findDeck(db, id);
    const theme = deck ? await findTheme(db, deck.theme) : null;
    if (!deck || !theme) return null;
    return {
      deck: publicDeck(deck),
      theme,
      files: await listDeckFilePaths(db, id),
    };
  },

  // Las rutas llevan el origen: `deck/<archivo>` o `theme/<fuente>` (solo las del tema de ese deck).
  async file(db, id, path) {
    const deck = await findDeck(db, id);
    if (!deck || !FILE_PATTERN.test(path)) return null;
    const [origin, ...rest] = path.split('/');
    const name = rest.join('/');
    let stored = null;
    if (origin === 'deck') stored = await findDeckFile(db, id, name);
    if (origin === 'theme' && rest.length === 1) {
      stored = await findThemeFile(db, deck.theme, name);
    }
    return stored
      ? { contentType: stored.contentType, bytes: base64ToBytes(stored.data) }
      : null;
  },
};
