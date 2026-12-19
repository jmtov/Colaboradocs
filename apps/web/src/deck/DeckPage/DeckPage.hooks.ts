import {
  type Theme,
  validateDeck,
  validateTheme,
} from '@colaboradocs/deck-core';
import { ApiRequestError, useReview } from '@colaboradocs/review-ui';
import { createResource, createSignal } from 'solid-js';
import { blobToDataUrl, type DeckFiles, themeFontFiles } from './deck.utils';

type FetchFile = (path: string) => Promise<Blob>;

async function loadAll(
  names: string[],
  fetchBlob: (name: string) => Promise<Blob>,
): Promise<Record<string, string>> {
  const entries = await Promise.all(
    names.map(
      async (name) =>
        [name, await blobToDataUrl(await fetchBlob(name))] as const,
    ),
  );
  return Object.fromEntries(entries);
}

/**
 * Baja con el token las fuentes de los temas y los archivos del deck (el navegador no puede
 * pedirlos solo, sin el token) y los devuelve como data URIs, listos para incrustar.
 */
export async function loadDeckFiles(
  fetchFile: FetchFile,
  themes: Theme[],
  deckId: string,
  deckFiles: string[],
): Promise<DeckFiles> {
  const fonts: Record<string, string> = {};
  const [files] = await Promise.all([
    loadAll(deckFiles, (path) => fetchFile(`/decks/${deckId}/files/${path}`)),
    ...themes.map(async (theme) => {
      Object.assign(
        fonts,
        await loadAll(themeFontFiles(theme), (file) =>
          fetchFile(`/themes/${theme.id}/files/${file}`),
        ),
      );
    }),
  ]);
  return { fonts, files };
}

/** Pide el deck con su tema, lo valida y baja las fuentes y los archivos (como data URIs), listo para `<Deck>`. */
export function useDeckPage(id: () => string) {
  const review = useReview();
  const [loaded, { refetch }] = createResource(id, async (deckId) => {
    const bundle = await review.fetchDeck(deckId);
    // `<Deck>` no valida (el editor también dibuja decks a medias); el visor sí, como el documento autónomo.
    // Los avisos (p. ej. una imagen con dirección no permitida) no impiden verlo: el renderizador omite lo dudoso.
    const issues = [
      ...validateTheme(bundle.theme),
      ...validateDeck(bundle.deck, bundle.theme),
    ].filter((issue) => !issue.warning);
    if (issues.length) {
      throw new Error(
        `Deck no válido:\n${issues.map((i) => `- ${i.path}: ${i.message}`).join('\n')}`,
      );
    }
    const files = await loadDeckFiles(
      review.fetchFile,
      [bundle.theme],
      deckId,
      bundle.files,
    );
    return { deck: bundle.deck, theme: bundle.theme, files };
  });
  const notFound = () => {
    const error: unknown = loaded.error;
    return error instanceof ApiRequestError && error.code === 'not_found';
  };
  return { deck: loaded, refetch, notFound };
}

const BAR_HIDDEN_KEY = 'review:deck-bar-hidden';

function readBarHidden(): boolean {
  try {
    return localStorage.getItem(BAR_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

/** Si la barra superior está oculta (para proyectar sin ella); se recuerda en este navegador. */
export function useBarHidden() {
  const [hidden, setHidden] = createSignal(readBarHidden());
  function set(next: boolean) {
    setHidden(next);
    try {
      localStorage.setItem(BAR_HIDDEN_KEY, next ? '1' : '0');
    } catch {
      // sin almacenamiento: se oculta igual, pero no se recuerda
    }
  }
  return { hidden, hide: () => set(true), show: () => set(false) };
}
