import type { SpaceInfo } from '@colaboradocs/review-core';
import {
  ApiRequestError,
  fetchSpace,
  useNotify,
  useReview,
} from '@colaboradocs/review-ui';
import {
  createEffect,
  createMemo,
  createResource,
  createSignal,
  on,
} from 'solid-js';
import { createPageTransition } from '@/shared/router/pageTransition';
import {
  documentPath,
  type HomeTab,
  navigate,
  navigationKind,
  pathname,
  resolveRoute,
  skipsPageTransition,
} from '@/shared/router/router';
import { transitionMs } from '@/shared/router/transition.utils';

const DEFAULT_SPACE: SpaceInfo = { name: 'Documentos' };

/** Estado de la ruta de un documento: pide su contenido a la API al abrirlo. */
export function useDocumentRoute(id: () => string) {
  const review = useReview();
  const notify = useNotify();
  const [content, { refetch, mutate }] = createResource(id, (next) =>
    review.fetchContent(next),
  );
  const notFound = () => {
    const error: unknown = content.error;
    return error instanceof ApiRequestError && error.code === 'not_found';
  };
  const multiple = () => (review.documents()?.length ?? 0) > 1;

  /**
   * Trae la publicación nueva sin pasar por la carga: la página solo cambia si el contenido cambió.
   * Si falla, se sigue viendo lo que había; el próximo aviso lo reintenta.
   */
  async function update() {
    const open = id();
    const by = review.documentPublisher();
    if (content.error || !content()) return;
    const fresh = await review.fetchContent(open).catch(() => undefined);
    if (!fresh || id() !== open) return;
    if (JSON.stringify(fresh) === JSON.stringify(content())) return;
    mutate(() => fresh);
    notify.success(
      by ? `${by} actualizó el documento.` : 'El documento se actualizó.',
    );
  }
  createEffect(
    on(review.documentRevision, () => void update(), { defer: true }),
  );

  return { content, refetch, notFound, multiple };
}

/** La lista de la home (documentos, presentaciones y tareas). */
export function useHomeRoute(tab: () => HomeTab) {
  const review = useReview();
  // Un servidor sin presentaciones (404) es como no tener. Cualquier otro fallo (sin red, 5xx) no:
  // la lista queda sin definir y `decksFailed` lo dice, para no mostrar «no hay» cuando no cargó.
  const [decksFailed, setDecksFailed] = createSignal(false);
  const [decks, { refetch: refetchDecks }] = createResource(() =>
    review.fetchDecks().then(
      (list) => {
        setDecksFailed(false);
        return list;
      },
      (error: unknown) => {
        if (error instanceof ApiRequestError && error.status === 404) {
          setDecksFailed(false);
          return [];
        }
        setDecksFailed(true);
        return undefined;
      },
    ),
  );
  // Un renombre o un borrado de etiquetas toca las presentaciones que las llevaban.
  createEffect(
    on(review.labels.revision, () => void refetchDecks(), { defer: true }),
  );
  const [eventsFailed, setEventsFailed] = createSignal(false);
  const [events, { refetch: refetchEvents }] = createResource(() =>
    review.events.list().then(
      (list) => {
        setEventsFailed(false);
        return list;
      },
      () => {
        setEventsFailed(true);
        return undefined;
      },
    ),
  );
  return {
    events,
    eventsFailed,
    refetchEvents,
    documents: () => review.documents(),
    failed: () => review.status() === 'error' && !review.documents(),
    retry: () => void review.refresh(),
    decks,
    decksFailed,
    refetchDecks,
  };
}

/** Estado de la app: espacio, título del documento, transición de páginas y ruta. */
export function useApp() {
  const [space] = createResource(() => fetchSpace().catch(() => DEFAULT_SPACE));
  const name = () => space()?.name ?? DEFAULT_SPACE.name;
  createEffect(() => {
    document.title = name();
  });

  // La ruta que se muestra va un paso por detrás de la URL para poder animar la salida
  // de la página actual antes de mostrar la nueva (ver router/pageTransition.ts).
  const refs = {} as { page: HTMLDivElement };
  const { displayed, phase } = createPageTransition({
    path: pathname,
    duration: () => transitionMs(refs.page),
    // Las redirecciones (p. ej. `/` al único documento) no se animan: serían espera de más.
    instant: () => skipsPageTransition(navigationKind()),
    onSwap: () => window.scrollTo(0, 0),
  });
  const route = createMemo(() => resolveRoute(displayed()));
  // El documento de la ruta, para leerlo o para editarlo: la revisión es la misma.
  const documentId = () => {
    const current = route();
    return current.kind === 'document' || current.kind === 'edit'
      ? current.id
      : undefined;
  };
  const viewId = () => {
    const current = route();
    return current.kind === 'document' ? current.id : undefined;
  };
  const editId = () => {
    const current = route();
    return current.kind === 'edit' ? current.id : undefined;
  };

  /** Qué tab de la home se muestra (documentos, presentaciones o tareas), si la ruta es una de ellas. */
  const homeTab = (): HomeTab | undefined => {
    switch (route().kind) {
      case 'home':
        return 'documents';
      case 'decks':
        return 'decks';
      case 'tasks':
        return 'tasks';
      case 'labels':
        return 'labels';
      case 'events':
        return 'events';
      default:
        return undefined;
    }
  };

  const deckId = () => {
    const current = route();
    return current.kind === 'deck' ? current.id : undefined;
  };

  const deckEditId = () => {
    const current = route();
    return current.kind === 'deck-edit' ? current.id : undefined;
  };

  const labelId = () => {
    const current = route();
    return current.kind === 'label' ? current.id : undefined;
  };

  const eventId = () => {
    const current = route();
    return current.kind === 'event' ? current.id : undefined;
  };

  const settingsPage = () => {
    const current = route();
    return current.kind === 'settings' ? current.page : undefined;
  };

  return {
    refs,
    space,
    name,
    phase,
    route,
    documentId,
    viewId,
    editId,
    deckId,
    deckEditId,
    labelId,
    eventId,
    settingsPage,
    homeTab,
  };
}
