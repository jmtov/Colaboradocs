import type { Deck as DeckData, Theme } from '@colaboradocs/deck-core';
import {
  deckEngineConfig,
  deckRootHtml,
  deckStyles,
  renderSlides,
} from '@colaboradocs/deck-render';
import { type DeckFiles, inlineFiles } from '@/deck/DeckPage/deck.utils';

/** Carpeta ficticia de las fuentes en el CSS: `inlineFiles` la cambia por data URIs. */
const FONTS_PATH = 'fonts';

/** Lo que el motor recibe además de callbacks (modo base, botón de tema, zona de controles…). */
export type DeckEngineConfig = ReturnType<typeof deckEngineConfig>;

/**
 * El deck listo para montarse inline: un `<style>` (fuentes, tema, base y registro) y la raíz con sus
 * slides, con las fuentes y los archivos incrustados como data URIs; y la configuración del motor.
 * No valida: el editor también dibuja un deck a medias.
 */
export function buildDeckMarkup(
  deck: DeckData,
  theme: Theme,
  loaded: DeckFiles,
  options: { preview?: boolean } = {},
): { html: string; config: DeckEngineConfig } {
  const render = {
    fontsPath: FONTS_PATH,
    ...(options.preview && { preview: true }),
  };
  // En la web se virtualiza (solo las slides cercanas llevan contenido); el documento autónomo no.
  const config = deckEngineConfig(deck, theme, { ...render, virtualize: true });
  const { css } = deckStyles(deck, theme, render);
  const root = deckRootHtml(renderSlides(deck, render), {
    preview: options.preview,
    themeToggle: config.themeToggle,
  });
  return {
    html: inlineFiles(`<style>${css}</style>\n${root}`, loaded),
    config,
  };
}

/** El HTML de una slide (por su índice) con los archivos incrustados, para reemplazarla en el carril. */
export function buildSlideHtml(
  deck: DeckData,
  index: number,
  loaded: DeckFiles,
  options: { preview?: boolean } = {},
): string {
  const html = renderSlides(deck, options.preview ? { preview: true } : {});
  return inlineFiles(html[index] ?? '', loaded);
}
