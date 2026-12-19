import {
  type Deck,
  type FontFile,
  resolveStyle,
  safeCssValue,
  safeFileName,
  safeFontFamily,
  safeFontWeight,
  safeRelativePath,
  styleToCss,
  type Theme,
  validateDeck,
  validateTheme,
} from '@colaboradocs/deck-core';
import { HAND_RAISE_CSS, handRaise } from '../components/hand-raise.utils';
import { ENGINE_JS } from '../engine/standalone.generated';
import { esc } from '../html.utils';
import { mergeRegistries, type Registry } from '../render.types';
import { renderSlide, slideContext } from '../slides/slide.utils';
import { STRINGS_ES, type Strings } from '../strings.constants';
import { BASE_CSS } from '../styles/base.constants';
import { escapeForScript } from './document.utils.helpers';
import { PRINT_CSS } from './print.constants';
import { deckRootHtml } from './root.utils';

/** Componentes que todo tema trae. */
export const BASE_REGISTRY: Registry = {
  components: { 'hand-raise': handRaise },
  css: HAND_RAISE_CSS,
};

export interface RenderOptions {
  registry?: Registry;
  strings?: Partial<Strings>;
  /** Ruta (relativa al HTML) de las fuentes. */
  fontsPath?: string;
  /** Para la galería: el deck acepta mensajes que cambian las variantes de la slide actual. */
  preview?: boolean;
  /** El editor dibuja también un deck a medias (con problemas de validación). */
  skipValidation?: boolean;
}

export interface RenderedDeck {
  html: string;
  /** Archivos de fuente que el HTML pide, para que quien escribe el resultado los copie. */
  fonts: FontFile[];
}

const FONTS_PATH_DEFAULT = 'assets/fonts';

/** Una fuente con nombre, peso o archivo inseguro se omite: el texto cae a la siguiente de la pila. */
function safeFonts(fonts: FontFile[]): FontFile[] {
  return fonts.filter(
    (f) =>
      safeFontFamily(f.family) &&
      safeFontWeight(f.weight) &&
      safeFileName(f.file),
  );
}

function fontFaces(fonts: FontFile[], path: string): string {
  const folder = safeRelativePath(path) ?? FONTS_PATH_DEFAULT;
  return fonts
    .map(
      (f) =>
        `@font-face { font-family: "${f.family}"; src: url("${folder}/${f.file}") format("woff2"); font-weight: ${f.weight}; font-style: normal; font-display: swap; }`,
    )
    .join('\n');
}

/** Raíz del deck: a ella cuelga todo el CSS (ver `BASE_CSS`). */
export const DECK_ROOT_SELECTOR = '.deck-root';

const registryFor = (options: RenderOptions): Registry =>
  mergeRegistries(BASE_REGISTRY, options.registry ?? { components: {} });

const stringsFor = (options: RenderOptions): Strings => ({
  ...STRINGS_ES,
  ...options.strings,
});

/** El HTML de cada slide, sin validar: quien llama (el editor) decide qué hacer con un deck a medias. */
export function renderSlides(
  deck: Deck,
  options: RenderOptions = {},
): string[] {
  const registry = registryFor(options);
  const strings = stringsFor(options);
  return deck.slides.map((slide, i) =>
    renderSlide(
      slide,
      i + 1,
      deck.slides.length,
      slideContext({ strings, registry, preview: options.preview }),
    ),
  );
}

/**
 * El CSS del deck y las fuentes que pide: `@font-face`, el tema colgado de `.deck-root` (`styleToCss` con
 * `scope`), `BASE_CSS` y el CSS del registro. Es todo lo que una página necesita para montar el deck
 * inline (un solo `<style>`); `renderDeck` suma encima lo global del documento suelto.
 */
export function deckStyles(
  deck: Deck,
  theme: Theme,
  options: RenderOptions = {},
): { css: string; fonts: FontFile[] } {
  const resolved = resolveStyle(theme, deck.variant, deck.style);
  const fonts = safeFonts(resolved.fonts);
  const css = [
    fontFaces(fonts, options.fontsPath ?? FONTS_PATH_DEFAULT),
    styleToCss({ ...resolved, fonts }, theme.baseMode, {
      scope: DECK_ROOT_SELECTOR,
    }),
    BASE_CSS,
    registryFor(options).css ?? '',
  ].join('\n');
  return { css, fonts };
}

/** Las opciones con que se crea el motor para este deck (modo base, botón de tema, zona de controles, cuentas regresivas). */
export function deckEngineConfig(
  deck: Deck,
  theme: Theme,
  options: Pick<RenderOptions, 'preview'> = {},
): {
  baseMode: Theme['baseMode'];
  themeToggle: boolean;
  preview?: boolean;
  topZone?: number;
  countdownMaxHours?: number;
} {
  const engine = deck.engine ?? {};
  return {
    baseMode: theme.baseMode,
    themeToggle: engine.themeToggle ?? true,
    ...(options.preview && { preview: true }),
    ...(engine.topZonePx !== undefined && { topZone: engine.topZonePx }),
    ...(engine.countdownMaxHours !== undefined && {
      countdownMaxHours: engine.countdownMaxHours,
    }),
  };
}

/**
 * Lo único global del documento autónomo: que `html`, `body` y la raíz llenen la ventana, y el fondo de
 * la página (el que se ve al rebotar el scroll o bajo la barra de estado) del mismo color que la slide, en
 * claro y en oscuro. Se calcula del tema porque `body` queda fuera de la raíz y no ve sus variables.
 */
function documentCss(
  resolved: ReturnType<typeof resolveStyle>,
  baseMode: Theme['baseMode'],
): string {
  const other = baseMode === 'light' ? 'dark' : 'light';
  const bg = (mode: 'light' | 'dark') => safeCssValue(resolved.colors[mode].bg);
  const base = bg(baseMode);
  const alt = bg(other);
  return [
    'html, body { margin: 0; height: 100%; }',
    // Suelto, la raíz es la página: el área segura la da el teléfono. Inline, la raíz hereda la de la página.
    `${DECK_ROOT_SELECTOR} { --safe-top: env(safe-area-inset-top, 0px); --safe-right: env(safe-area-inset-right, 0px); --safe-bottom: env(safe-area-inset-bottom, 0px); --safe-left: env(safe-area-inset-left, 0px); }`,
    `body { ${base ? `background: ${base}; ` : ''}overflow: hidden; }`,
    alt
      ? `body:has(${DECK_ROOT_SELECTOR}[data-theme="${other}"]) { background: ${alt}; }`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Deck + tema → un HTML autocontenido (CSS, motor y datos dentro; las fuentes y los assets
 * se piden por ruta relativa). Función pura: no lee ni escribe archivos.
 *
 * El deck va dentro de una raíz `.deck-root` (la misma que se monta inline en la web); el documento solo
 * añade lo global que una página suelta necesita: `html`/`body` a pantalla completa, impresión y el script
 * del motor con su adaptador temporal (hash y mensajes del iframe).
 */
export function renderDeck(
  deck: Deck,
  theme: Theme,
  options: RenderOptions = {},
): RenderedDeck {
  const issues = options.skipValidation
    ? []
    : [...validateTheme(theme), ...validateDeck(deck, theme)];
  if (issues.length) {
    throw new Error(
      `Deck no válido:\n${issues.map((i) => `- ${i.path}: ${i.message}`).join('\n')}`,
    );
  }
  const { css: deckCss, fonts } = deckStyles(deck, theme, options);
  const config = deckEngineConfig(deck, theme, options);
  const slides = renderSlides(deck, options);
  const css = [
    deckCss,
    documentCss(resolveStyle(theme, deck.variant, deck.style), theme.baseMode),
    PRINT_CSS,
  ].join('\n');
  const root = deckRootHtml(slides, {
    strings: options.strings,
    preview: options.preview,
    themeToggle: config.themeToggle,
  });
  const html = `<!doctype html>
<html lang="${esc(deck.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(deck.title)}</title>
<style>
${css}
</style>
</head>
<body>
${root}
<script>window.DECK_CONFIG = ${escapeForScript(JSON.stringify(config))};</script>
<script>${ENGINE_JS}</script>
</body>
</html>
`;
  return { html, fonts };
}
