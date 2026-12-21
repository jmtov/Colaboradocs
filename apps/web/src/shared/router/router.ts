import { createSignal } from 'solid-js';

/** Las secciones de Configuración: el perfil es de todas las personas; accesos y etiquetas, solo de admins. */
export type SettingsPageName = 'profile' | 'access' | 'labels';

const SETTINGS_PATHS: Record<SettingsPageName, string> = {
  profile: '/configuracion',
  access: '/configuracion/accesos',
  labels: '/configuracion/etiquetas',
};

/** Rutas de antes de Configuración: se llevan a la nueva al entrar, para no romper enlaces guardados. */
const LEGACY_PATHS: Record<string, string> = {
  '/accesos': SETTINGS_PATHS.access,
};

/** A dónde lleva una ruta de antes (`/accesos`); `undefined` si no es una de ellas. */
export function legacyRedirect(pathname: string): string | undefined {
  return LEGACY_PATHS[pathname.replace(/\/+$/, '') || '/'];
}

/** «Mis tareas»: las de quien entró, en todos los documentos. */
export const TASKS_PATH = '/tareas';

/** Las tareas de todo el equipo: la misma página con `?vista=equipo` (no es otra ruta). */
export const TASKS_TEAM_PATH = `${TASKS_PATH}?vista=equipo`;

/** De quién son las tareas que muestra `/tareas`: las propias (sin parámetro) o las del equipo. */
export function tasksScopeFromSearch(search: string): 'mine' | 'team' {
  return new URLSearchParams(search).get('vista') === 'equipo'
    ? 'team'
    : 'mine';
}

/** La lista de presentaciones: un tab de la home, junto a los documentos (`/`) y las tareas. */
export const DECKS_PATH = '/presentaciones';

/** Las etiquetas: el último tab de la home (la gestión está en Configuración). */
export const LABELS_PATH = '/etiquetas';

/** Los eventos: un tab de la home. */
export const EVENTS_PATH = '/eventos';

export function eventPath(id: string): string {
  return `${EVENTS_PATH}/${encodeURIComponent(id)}`;
}

/** Los tabs de la home. */
export type HomeTab = 'documents' | 'decks' | 'tasks' | 'events' | 'labels';

export type Route =
  | { kind: 'home' }
  | { kind: 'decks' }
  | { kind: 'document'; id: string }
  | { kind: 'edit'; id: string }
  | { kind: 'deck'; id: string }
  | { kind: 'deck-edit'; id: string }
  | { kind: 'tasks' }
  | { kind: 'labels' }
  | { kind: 'events' }
  | { kind: 'event'; id: string }
  | { kind: 'label'; id: string }
  | { kind: 'settings'; page: SettingsPageName }
  | { kind: 'missing' };

/** `/` es la home (los documentos), `/presentaciones` y `/tareas` sus otros dos tabs, `/d/<id>` un documento, `/d/<id>/editar` su editor, `/p/<id>` una presentación y `/p/<id>/editar` su editor y y `/configuracion` (con `/accesos` y `/etiquetas` debajo) la configuración, y `/etiquetas/<id>` la página de una etiqueta. Lo demás no existe. */
export function resolveRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { kind: 'home' };
  if (path === TASKS_PATH) return { kind: 'tasks' };
  if (path === DECKS_PATH) return { kind: 'decks' };
  if (path === LABELS_PATH) return { kind: 'labels' };
  if (path === EVENTS_PATH) return { kind: 'events' };
  const event = /^\/eventos\/([a-z0-9-]+)$/.exec(path);
  if (event) return { kind: 'event', id: event[1] ?? '' };
  for (const [page, settingsPath] of Object.entries(SETTINGS_PATHS)) {
    if (path === settingsPath) {
      return { kind: 'settings', page: page as SettingsPageName };
    }
  }
  const label = /^\/etiquetas\/([^/]+)$/.exec(path);
  if (label) {
    try {
      return { kind: 'label', id: decodeURIComponent(label[1] ?? '') };
    } catch {
      return { kind: 'missing' };
    }
  }
  const deck = /^\/p\/([^/]+)(\/editar)?$/.exec(path);
  if (deck) {
    try {
      const id = decodeURIComponent(deck[1] ?? '');
      return deck[2] ? { kind: 'deck-edit', id } : { kind: 'deck', id };
    } catch {
      return { kind: 'missing' };
    }
  }
  const match = /^\/d\/([^/]+)(\/editar)?$/.exec(path);
  if (!match) return { kind: 'missing' };
  try {
    const id = decodeURIComponent(match[1] ?? '');
    return match[2] ? { kind: 'edit', id } : { kind: 'document', id };
  } catch {
    return { kind: 'missing' };
  }
}

/** La ruta con la slide a la que ir (desde 1): `/p/charla?slide=4`. */
export function withSlide(path: string, slide: number): string {
  return `${path}?slide=${slide}`;
}

/** La slide (desde 1) que pide la URL (`?slide=4`); `undefined` si no hay o no es un número válido. */
export function slideFromSearch(search: string): number | undefined {
  const value = Number(new URLSearchParams(search).get('slide'));
  return Number.isInteger(value) && value >= 1 ? value : undefined;
}

export function settingsPath(page: SettingsPageName): string {
  return SETTINGS_PATHS[page];
}

export function documentPath(id: string): string {
  return `/d/${encodeURIComponent(id)}`;
}

/** La página de una etiqueta: su descripción, quién la cuida y lo que lleva. */
export function labelPath(id: string): string {
  return `/etiquetas/${encodeURIComponent(id)}`;
}

/** Las partes de la página de una etiqueta (sus tabs); la primera es la de entrada. */
export type LabelSection = 'documents' | 'decks' | 'tasks' | 'events';

const LABEL_SECTION_PARAMS: Record<LabelSection, string> = {
  documents: 'documentos',
  decks: 'presentaciones',
  tasks: 'tareas',
  events: 'eventos',
};

/** La parte de la etiqueta que pide la URL (`?seccion=tareas`); los documentos si no hay o no es una conocida. */
export function labelSectionFromSearch(search: string): LabelSection {
  const value = new URLSearchParams(search).get('seccion');
  const found = (
    Object.entries(LABEL_SECTION_PARAMS) as [LabelSection, string][]
  ).find(([, param]) => param === value);
  return found ? found[0] : 'documents';
}

/** El enlace a una parte de la etiqueta: los documentos son la ruta sola; las otras, con `?seccion=`. */
export function labelSectionPath(id: string, section: LabelSection): string {
  return section === 'documents'
    ? labelPath(id)
    : `${labelPath(id)}?seccion=${LABEL_SECTION_PARAMS[section]}`;
}

/** Las partes de la página de un documento (sus tabs); la primera es la de entrada. */
export type DocumentSection = 'content' | 'tasks';

/** La parte del documento que pide la URL (`?seccion=tareas`); el contenido si no hay o no es una conocida. */
export function documentSectionFromSearch(search: string): DocumentSection {
  return new URLSearchParams(search).get('seccion') === 'tareas'
    ? 'tasks'
    : 'content';
}

/** El enlace a una parte del documento: el contenido es la ruta sola; las tareas, con `?seccion=tareas`. */
export function documentSectionPath(
  id: string,
  section: DocumentSection,
): string {
  return section === 'content'
    ? documentPath(id)
    : `${documentPath(id)}?seccion=tareas`;
}

/** Una presentación. */
export function deckPath(id: string): string {
  return `/p/${encodeURIComponent(id)}`;
}

/** El editor de una presentación (solo admins). */
export function deckEditPath(id: string): string {
  return `${deckPath(id)}/editar`;
}

/** El editor de un documento (solo admins). */
export function editPath(id: string): string {
  return `${documentPath(id)}/editar`;
}

/**
 * Cómo se llegó a la ruta actual: la transición de página no anima las redirecciones (`replace`)
 * ni el cambio de tab (`tab`, que sí deja entrada en el historial).
 */
export type NavigationKind = 'push' | 'replace' | 'tab' | 'pop';

// Una ruta de antes se reemplaza (sin dejar entrada en el historial) por la nueva antes de leer la dirección.
const legacy = legacyRedirect(window.location.pathname);
if (legacy) {
  window.history.replaceState(
    window.history.state,
    '',
    `${legacy}${window.location.search}${window.location.hash}`,
  );
}

const [pathname, setPathname] = createSignal(window.location.pathname);
const [search, setSearch] = createSignal(window.location.search);
const [navigationKind, setNavigationKind] = createSignal<NavigationKind>('pop');
window.addEventListener('popstate', () => {
  setNavigationKind('pop');
  setPathname(window.location.pathname);
  setSearch(window.location.search);
});

export { navigationKind, pathname, search };

/** Si llegar así a la ruta se muestra sin la transición de página: las redirecciones y el cambio de tab. */
export function skipsPageTransition(kind: NavigationKind): boolean {
  return kind === 'replace' || kind === 'tab';
}

function navigationKindOf(options: {
  replace?: boolean;
  tab?: boolean;
}): NavigationKind {
  if (options.replace) return 'replace';
  if (options.tab) return 'tab';
  return 'push';
}

/**
 * Va a otra ruta sin recargar. Con `replace` no deja entrada en el historial
 * (redirecciones). No desplaza la página: eso lo hace la transición de página
 * cuando cambia el contenido (si no, la página que sale saltaría arriba mientras se desvanece).
 */
export function navigate(
  to: string,
  options: { replace?: boolean; tab?: boolean } = {},
) {
  if (to === window.location.pathname + window.location.search) return;
  if (options.replace) window.history.replaceState(null, '', to);
  else window.history.pushState(null, '', to);
  setNavigationKind(navigationKindOf(options));
  setPathname(window.location.pathname);
  setSearch(window.location.search);
}
