/** Máximo de colores de categoría que define un tema (`--cat-1` … `--cat-10`). */
export const MAX_CATEGORIES = 10;

export const COLOR_MODES = ['light', 'dark'] as const;

/** Colores que todo tema define, en claro y en oscuro. */
export const REQUIRED_COLORS = [
  'bg',
  'ink',
  'accent',
  'accentSurface',
  'onAccent',
] as const;

/**
 * Colores que se derivan de `bg` e `ink` con `color-mix`; un tema puede fijarlos,
 * pero si no, cambiar `bg` o `ink` ajusta todo.
 */
export const DERIVED_COLORS = {
  muted: 'color-mix(in srgb, var(--ink) 62%, var(--bg))',
  faint: 'color-mix(in srgb, var(--ink) 45%, var(--bg))',
  tint: 'color-mix(in srgb, var(--ink) 5%, var(--bg))',
  line: 'color-mix(in srgb, var(--ink) 14%, var(--bg))',
  lineStrong: 'color-mix(in srgb, var(--ink) 32%, var(--bg))',
} as const;

/** Nombre del color en el tema → variable CSS. */
export const COLOR_VARS = {
  bg: '--bg',
  ink: '--ink',
  accent: '--accent',
  accentSurface: '--accent-surface',
  onAccent: '--on-accent',
  muted: '--muted',
  faint: '--faint',
  tint: '--tint',
  line: '--line',
  lineStrong: '--line-strong',
} as const;

/** Lo que tapa el padre de cada lado (`--deck-inset-*`); por omisión, el área segura de la página. */
const INSET = {
  top: 'var(--deck-inset-top, var(--safe-top, 0px))',
  right: 'var(--deck-inset-right, var(--safe-right, 0px))',
  bottom: 'var(--deck-inset-bottom, var(--safe-bottom, 0px))',
  left: 'var(--deck-inset-left, var(--safe-left, 0px))',
} as const;

/** Aire propio de arriba (eyebrow) y de abajo (contador) de la slide. */
const OWN = {
  top: 'clamp(1.5rem, 4.5cqh, 3rem)',
  bottom: 'clamp(.9rem, 2.4cqh, 1.8rem)',
} as const;

/** Ese aire, o el que fije el padre (`--deck-offset-*`) cuando hay barras encima. */
const OFFSET = {
  top: `var(--deck-offset-top, ${OWN.top})`,
  bottom: `var(--deck-offset-bottom, ${OWN.bottom})`,
} as const;

/**
 * Un toque más de aire arriba: el eyebrow baja `EASE_EYEBROW` y el contenido `EASE_EYEBROW` + `FADE_TOP` (el
 * último rem es el que cubre el degradado de arriba de la slide, `::before`), para que, sin desplazarse, ni el
 * eyebrow ni el primer elemento queden atenuados.
 */
const EASE_EYEBROW = '.5rem';
const FADE_TOP = '1rem';

/**
 * Valores de referencia de los tokens que no son color. Toda variable de estilo de un deck sale de
 * esta lista: un tema, una variante, el deck o una slide solo pueden sobrescribir estos nombres.
 * Documentadas en `ESQUEMA.md` («Variables de estilo»): la tabla se vigila con una prueba
 * (`variables.test.ts`), así que añadir o quitar un nombre obliga a actualizarla.
 */
export const TOKEN_DEFAULTS = {
  // Tipografía
  'font-sans': '"Geist", -apple-system, "Helvetica Neue", Arial, sans-serif',
  'font-mono': '"Geist Mono", ui-monospace, "SF Mono", Menlo, monospace',
  'font-title': 'var(--font-sans)',
  'title-weight': '600',
  'title-tracking': '-.04em',
  'title-leading': '1',
  'title-transform': 'none',
  'eyebrow-font': 'var(--font-mono)',
  'eyebrow-transform': 'uppercase',
  'eyebrow-tracking': '.08em',
  /** `none` oculta la etiqueta del modo (Informar, Conversar, Decidir) en el eyebrow; `inline-flex` la muestra. */
  'eyebrow-mode-display': 'inline-flex',
  // Escala (por ancho y por alto del área del deck —unidades de contenedor `cq*`—, para que no se salga en áreas bajas)
  h1: 'clamp(2.8rem, min(7.6cqw, 14cqh), 8rem)',
  'h1-lg': 'clamp(2.4rem, min(5.6cqw, 10cqh), 6rem)',
  'h1-md': 'clamp(2rem, min(4.4cqw, 8cqh), 4.6rem)',
  h2: 'clamp(2.2rem, min(5.2cqw, 9.5cqh), 5.4rem)',
  big: 'clamp(1.4rem, 2.3cqw, 2.4rem)',
  mid: 'clamp(1.1rem, 1.6cqw, 1.6rem)',
  small: 'clamp(.85rem, 1.1cqw, 1.1rem)',
  xs: 'calc(var(--small) * .85)',
  display: 'clamp(7rem, 22cqw, 22rem)',
  date: 'clamp(3.6rem, 7cqw, 7rem)',
  // Tamaño de cada texto, por rol. Todo `font-size` del CSS sale de aquí: para cambiar el de un rol se
  // sobrescribe su token (en el tema, la variante, el deck o la slide). Ojo: un rol toma el valor de la
  // escala donde se declara (la raíz del deck), así que cambiar `--big` en una slide no mueve los roles; cambiar
  // el rol sí. Los `-compact` son los que usa una slide con `density: 'compact'`.
  'text-lede': 'var(--big)',
  'text-mono': 'var(--small)',
  'text-note': 'var(--small)',
  'text-eyebrow': 'var(--small)',
  'text-index': 'var(--small)',
  'text-list': 'var(--big)',
  'text-list-detail': 'var(--mid)',
  'text-list-compact': 'var(--mid)',
  'text-list-detail-compact': 'var(--small)',
  'text-list-md': 'var(--mid)',
  'text-list-md-detail': 'calc(var(--mid) * .85)',
  'text-card-kicker': 'var(--small)',
  'text-card-title': 'var(--big)',
  'text-card-title-compact': 'var(--mid)',
  'text-card-text': 'var(--small)',
  'text-card-footer': 'var(--small)',
  'text-source': 'var(--small)',
  'text-source-label': 'var(--xs)',
  'text-person-role': 'var(--small)',
  'text-person-name': 'var(--big)',
  'text-figure': 'var(--display)',
  'text-figure-unit': 'calc(var(--display) * .26)',
  'text-figure-caption': 'var(--mid)',
  'text-qr-link': 'var(--mid)',
  'text-countdown': 'var(--big)',
  'text-notice': 'var(--small)',
  'text-agenda': 'var(--mid)',
  'text-agenda-time': 'var(--small)',
  'text-agenda-detail': 'var(--xs)',
  'text-event-date': 'var(--big)',
  'text-event-text': 'var(--small)',
  'text-event-title': 'calc(var(--small) * 1.15)',
  'text-datebox-day': 'var(--date)',
  'text-datebox-month': 'var(--mid)',
  'text-chip': 'var(--small)',
  'text-speaker': 'var(--small)',
  'text-hud': 'var(--small)',
  'text-controls': 'var(--small)',
  'text-hand': 'var(--xs)',
  // Forma y línea
  'radius-card': '0',
  'radius-pill': '0',
  'radius-frame': '0',
  'radius-badge': '0',
  'line-w': '1px',
  'line-style': 'solid',
  'rule-w': '6rem',
  'rule-h': '3px',
  // Layout
  // Márgenes de la slide frente a lo que le tapa el padre. Contrato: `--deck-inset-{top,right,bottom,left}`
  // (barras fijas encima de la slide; ya incluyen el área segura) y, opcional, `--deck-offset-{top,bottom}`:
  // el aire propio de arriba/abajo (eyebrow, controles, contador) cuando hay barras encima. Sin offset, valen los
  // márgenes de siempre; con él, reemplaza solo esa parte propia y la franja eyebrow→contenido se conserva.
  'pad-x': `max(clamp(1.5rem, 8cqw, 9rem), ${INSET.left}, ${INSET.right})`,
  'pad-top': `calc(${OFFSET.top} + (clamp(4.5rem, 12cqh, 7rem) - ${OWN.top}) + ${EASE_EYEBROW} + ${FADE_TOP} + ${INSET.top})`,
  'pad-bottom': `calc(${OFFSET.bottom} + (clamp(3.5rem, 8cqh, 5rem) - ${OWN.bottom}) + ${INSET.bottom})`,
  // En pantallas angostas (≤ 860px de ancho del deck) la slide usa estos en lugar de los dos de arriba.
  'pad-top-narrow': `calc(${OFFSET.top} + (4.2rem - ${OWN.top}) + ${EASE_EYEBROW} + ${FADE_TOP} + ${INSET.top})`,
  'pad-bottom-narrow': `calc(${OFFSET.bottom} + (4rem - ${OWN.bottom}) + ${INSET.bottom})`,
  'eyebrow-top': `calc(${OFFSET.top} + ${EASE_EYEBROW} + ${INSET.top})`,
  'controls-top': `calc(var(--deck-offset-top, clamp(1.2rem, 4cqh, 2.6rem)) + ${INSET.top})`,
  'hud-bottom': `calc(${OFFSET.bottom} + ${INSET.bottom})`,
  'progress-h': '3px',
  // Movimiento
  ease: 'cubic-bezier(.16, .84, .24, 1)',
  'ease-io': 'cubic-bezier(.76, 0, .24, 1)',
  'dur-slide': '.8s',
  /** Duración de las transiciones de tamaño, color y espacio (al cambiar de variante o de modo); `0s` las quita. */
  'dur-vary': '.45s',
  // Separación entre las celdas de la cuadrícula (hasta 2 columnas y con más) y cuánto se escala en cada densidad.
  'gap-x': 'clamp(2rem, 6cqw, 7rem)',
  'gap-x-dense': 'clamp(.6rem, 1.2cqw, 1.2rem)',
  'gap-y': 'clamp(.9rem, 2.2cqh, 1.6rem)',
  'gap-scale-compact': '.45',
  'gap-scale-spacious': '1.7',
  /** Alto mínimo de una fila que la slide fija: una fila vacía deja ese espacio. */
  'row-min': 'clamp(2.5rem, 7cqh, 4.5rem)',
  stagger: '80ms',
  'reveal-delay': '240ms',
  'mask-delay': '180ms',
} as const;

export const TOKEN_NAMES = Object.keys(TOKEN_DEFAULTS) as TokenName[];

export type TokenName = keyof typeof TOKEN_DEFAULTS;
export type ColorName = keyof typeof COLOR_VARS;
