import type { Deck } from '@colaboradocs/deck-core';
import type {
  DocumentContent,
  DocumentListItem,
  DraftPublish,
  NewComment,
  PersonRef,
  ReviewSnapshot,
  SpaceInfo,
} from '@colaboradocs/review-core';
import {
  createIndexedDbSnapshotStore,
  createMemorySnapshotStore,
  type SnapshotStore,
} from '@enrique/offline-kit/cache';
import {
  createEffect,
  createSignal,
  type JSX,
  onCleanup,
  untrack,
} from 'solid-js';
import {
  ApiRequestError,
  createReviewApi,
  loginRequest,
} from '../api/review.api';
import type { SheetLayerProps } from '../overlay/overlay.types';
import {
  createSessionStorage,
  type StoredSession,
} from '../session/session.utils';
import { createAccessStore } from './createAccessStore';
import { createAvatarStore } from './createAvatarStore';
import { createDownloadsStore } from './createDownloadsStore';
import { createImagesStore } from './createImagesStore';
import { createLabelsStore } from './createLabelsStore';
import { createPeopleAvatarsStore } from './createPeopleAvatarsStore';
import { createPinsStore } from './createPinsStore';
import { createTasksStore } from './createTasksStore';
import {
  describeDraftError,
  describeLoginError,
  describePublishError,
} from './review.messages';
import { DEFAULT_ROLE_FIELD, formatRole, type RoleField } from './role.utils';

/** Cada cuánto se vuelve a pedir el estado de la revisión mientras la pestaña está visible. */
const POLL_INTERVAL_MS = 30_000;

export type LoginOutcome = { ok: true } | { ok: false; message: string };

export type ReviewStatus = 'idle' | 'loading' | 'ready' | 'error';

type ReviewProviderPersonSheet = (
  props: SheetLayerProps<undefined> & { person: PersonRef },
) => JSX.Element;

export type ReviewStoreOptions = {
  /** Documento abierto ahora (reactivo); null en la home, donde no hay uno. */
  documentId: () => string | null;
  storage: Storage | null;
  /** Rol de las personas (lo define el espacio); reactivo porque llega después de cargar. */
  roleField?: () => RoleField | undefined;
  /** La hoja de persona de la app (ver `ReviewProvider`). */
  personSheet?: () => ReviewProviderPersonSheet | undefined;
  /** Prefijos de sesiones guardadas por documento, a adoptar (ver `createSessionStorage`). */
  legacyPrefixes?: string[];
  /** Da un aviso breve (la capa de avisos); el store solo avisa de lo suyo: sesión vencida, acciones que fallan. */
  notify?: (message: string, tone: 'info' | 'error') => void;
  /** Dónde se guardan las copias para leer sin red. Por omisión, IndexedDB (o memoria si no hay). */
  snapshots?: SnapshotStore;
};

/** IndexedDB si el navegador la tiene y deja abrirla; si no, memoria (se pierde al recargar). */
function defaultSnapshotStore(): SnapshotStore {
  return typeof indexedDB === 'undefined'
    ? createMemorySnapshotStore()
    : createIndexedDbSnapshotStore();
}

export function createReviewStore(options: ReviewStoreOptions) {
  const { documentId, storage, legacyPrefixes } = options;
  const roleField = () => options.roleField?.() ?? DEFAULT_ROLE_FIELD;
  const sessions = createSessionStorage(storage, 'review', legacyPrefixes);
  const [session, setSession] = createSignal<StoredSession | null>(
    sessions.loadSession(),
  );
  const [snapshot, setSnapshot] = createSignal<ReviewSnapshot | null>(null);
  const [documents, setDocuments] = createSignal<DocumentListItem[] | null>(
    null,
  );
  const [status, setStatus] = createSignal<ReviewStatus>('idle');
  // Cuándo se guardó la copia con la que se respondió sin red; null si todo salió del servidor.
  const [copySavedAt, setCopySavedAt] = createSignal<number | null>(null);
  const snapshots = options.snapshots ?? defaultSnapshotStore();
  const notify = options.notify ?? (() => {});

  function logout(message?: string) {
    // Nada de lo descargado queda en el dispositivo de quien ya no tiene sesión.
    void snapshots.clear().catch(() => undefined);
    setCopySavedAt(null);
    downloads.reset();
    avatar.clear();
    peopleAvatars.clear();
    images.clear();
    sessions.clearSession();
    setSession(null);
    setSnapshot(null);
    setStatus('idle');
    if (message) notify(message, 'error');
  }

  const api = createReviewApi({
    documentId,
    getToken: () => session()?.token ?? null,
    onUnauthorized: () =>
      logout('Tu acceso ya no es válido. Ingresa tu PIN de nuevo.'),
    snapshots: {
      store: snapshots,
      scope: () => session()?.reviewer.id ?? null,
      onFallback: setCopySavedAt,
    },
  });

  const avatar = createAvatarStore(api);
  const peopleAvatars = createPeopleAvatarsStore(api);
  const images = createImagesStore(api);
  const access = createAccessStore(api);
  const tasks = createTasksStore(api);
  const downloads = createDownloadsStore({
    api,
    store: snapshots,
    scope: () => session()?.reviewer.id ?? null,
  });
  if (session()) void downloads.load();
  const pins = createPinsStore(api);
  // Un renombre o un borrado toca lo que ya se mostró: tareas y lista de documentos (la de presentaciones la observa `labels.revision`).
  const labels = createLabelsStore(api, () => {
    void tasks.reload();
    void loadDocuments();
  });

  async function refresh() {
    if (!session()) return;
    const requested = documentId();
    // Si la lectura vuelve a caer en la copia local, `onFallback` lo marca de nuevo.
    setCopySavedAt(null);
    try {
      if (requested === null) {
        const fetched = await api.fetchDocuments();
        if (documentId() !== requested) return;
        setDocuments(fetched);
      } else {
        const fetched = await api.fetchReview();
        // Si mientras tanto se abrió otro documento, esta respuesta ya no sirve.
        if (documentId() !== requested) return;
        setSnapshot(fetched);
      }
      setStatus('ready');
    } catch (error) {
      const unauthorized =
        error instanceof ApiRequestError && error.status === 401;
      if (!unauthorized && status() !== 'ready') setStatus('error');
    }
  }

  /** Carga la lista de documentos sin tocar el estado de la pantalla. */
  async function loadDocuments() {
    try {
      setDocuments(await api.fetchDocuments());
    } catch {
      // Si falla, la home la vuelve a pedir; aquí no es crítico.
    }
  }

  /** Corre una acción; si falla, avisa y recarga el estado real del servidor. */
  async function run(action: () => Promise<unknown>, failure: string) {
    try {
      await action();
      return true;
    } catch (error) {
      const unauthorized =
        error instanceof ApiRequestError && error.status === 401;
      const offline =
        error instanceof ApiRequestError && error.code === 'network';
      // Sin red, decirlo: el motivo importa más que qué acción era, y el cambio no se guardó.
      if (offline) notify('Sin conexión: el cambio no se guardó.', 'error');
      else if (!unauthorized) notify(failure, 'error');
      await refresh();
      return false;
    }
  }

  async function login(pin: string): Promise<LoginOutcome> {
    try {
      const response = await loginRequest(pin, sessions.deviceId());
      const stored = { token: response.token, reviewer: response.reviewer };
      sessions.saveSession(stored);
      setSession(stored);
      void downloads.load();
      return { ok: true };
    } catch (error) {
      return { ok: false, message: describeLoginError(error) };
    }
  }

  async function addComment(comment: NewComment) {
    const saved = await run(
      () => api.postComment(comment),
      'No se pudo guardar el comentario.',
    );
    if (saved) await refresh();
    return saved;
  }

  async function deleteComment(commentId: string) {
    const done = await run(
      () => api.deleteComment(commentId),
      'No se pudo eliminar el comentario.',
    );
    if (done) await refresh();
  }

  async function setResolved(commentId: string, resolved: boolean) {
    const done = await run(
      () => api.setResolved(commentId, resolved),
      'No se pudo actualizar el hilo.',
    );
    if (done) await refresh();
  }

  /** Marca o quita el OK propio; se ve al instante y se corrige si el servidor falla. */
  async function toggleApproval(blockId: string) {
    const current = snapshot();
    if (!current) return;
    const mine = current.me.id;
    const approved = current.approvals.some(
      (approval) =>
        approval.blockId === blockId && approval.reviewerId === mine,
    );
    const approvals = approved
      ? current.approvals.filter(
          (approval) =>
            !(approval.blockId === blockId && approval.reviewerId === mine),
        )
      : [
          ...current.approvals,
          { blockId, reviewerId: mine, createdAt: new Date().toISOString() },
        ];
    setSnapshot({
      ...current,
      approvals,
      reviewers: {
        ...current.reviewers,
        [mine]: {
          name: current.me.name,
          municipality: current.me.municipality,
        },
      },
    });
    await run(
      () => (approved ? api.deleteApproval(blockId) : api.putApproval(blockId)),
      'No se pudo guardar tu OK.',
    );
  }

  type PublishOutcome =
    | { ok: true; created?: boolean }
    | { ok: false; message: string; details: string[] };

  /** Sube o reemplaza un documento (admins). Al terminar, recarga la lista. */
  async function publishDocument(
    document: DocumentContent,
  ): Promise<PublishOutcome> {
    try {
      const saved = await api.putDocument(document);
      setDocuments(await api.fetchDocuments());
      return { ok: true, created: saved.created };
    } catch (error) {
      return { ok: false, ...describePublishError(error) };
    }
  }

  type DraftOutcome<T> =
    | { ok: true; value: T }
    | {
        ok: false;
        code: ApiRequestError['code'];
        message: string;
        details: string[];
      };

  async function draftCall<T>(run: () => Promise<T>): Promise<DraftOutcome<T>> {
    try {
      return { ok: true, value: await run() };
    } catch (error) {
      return { ok: false, ...describeDraftError(error) };
    }
  }

  /** Publica el borrador (admins) y recarga la lista de documentos. */
  async function publishDraft(
    id: string,
    options: DraftPublish,
  ): Promise<DraftOutcome<{ created: boolean }>> {
    const outcome = await draftCall(() => api.publishDraft(id, options));
    if (outcome.ok) setDocuments(await api.fetchDocuments());
    return outcome;
  }

  /** Oculta un documento (admins); sus comentarios se conservan. */
  async function archiveDocument(id: string): Promise<PublishOutcome> {
    try {
      await api.archiveDocument(id);
      setDocuments(await api.fetchDocuments());
      return { ok: true };
    } catch (error) {
      return { ok: false, ...describePublishError(error) };
    }
  }

  async function saveSpace(space: SpaceInfo): Promise<PublishOutcome> {
    try {
      await api.putSpace(space);
      return { ok: true };
    } catch (error) {
      return { ok: false, ...describePublishError(error) };
    }
  }

  /** Carga al abrir sesión y sondea mientras la pestaña esté visible. Llamar dentro de un componente. */
  function start() {
    createEffect(() => {
      if (!session()) return;
      // Cambiar de documento (o volver a la home) descarta lo del anterior.
      documentId();
      setSnapshot(null);
      setStatus('loading');
      void refresh();
      // Dentro de un documento también hace falta la lista (p. ej. el enlace de regreso).
      // `untrack`: solo se mira si falta la lista; si este efecto la siguiera, cada vez
      // que la lista cambia reiniciaría la revisión (y la lista se volvería a pedir).
      if (documentId() !== null && untrack(() => documents() === null)) {
        void loadDocuments();
      }
      const timer = setInterval(() => {
        if (document.visibilityState === 'visible') void refresh();
      }, POLL_INTERVAL_MS);
      const onVisible = () => {
        if (document.visibilityState === 'visible') void refresh();
      };
      document.addEventListener('visibilitychange', onVisible);
      onCleanup(() => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', onVisible);
      });
    });
  }

  return {
    session,
    snapshot,
    documents,
    status,
    /** Momento de la copia local con la que se respondió sin red; null si todo vino del servidor. */
    copySavedAt,
    start,
    login,
    logout: () => logout(),
    refresh,
    addComment,
    deleteComment,
    setResolved,
    toggleApproval,
    access,
    tasks,
    /** Lo que la persona descargó para usar sin conexión. */
    downloads,
    pins,
    labels,
    avatar,
    peopleAvatars,
    /** Las imágenes adjuntas de los documentos (ver y subir). */
    images,
    /** La hoja de persona de la app, si la puso; sin ella, quien la use dibuja algo propio. */
    get personSheet() {
      return options.personSheet?.();
    },
    role: {
      get label() {
        return roleField().label;
      },
      format: (value: string) => formatRole(roleField(), value),
    },
    /** El contenido de un documento (lanza si no existe o no hay sesión). */
    fetchContent: (id: string) => api.fetchContent(id),
    /** Presentaciones (decks): lista, un deck con su tema y un archivo suelto. */
    fetchDecks: () => api.fetchDecks(),
    fetchDeck: (id: string) => api.fetchDeck(id),
    fetchFile: (path: string) => api.fetchFile(path),
    fetchThemes: () => api.fetchThemes(),
    putDeck: (deck: Deck) => api.putDeck(deck),
    /** Las etiquetas de un documento o una presentación (admins): la lista completa. */
    putDocumentLabels: async (id: string, labelIds: string[]) => {
      await api.putDocumentLabels(id, labelIds);
      await loadDocuments();
    },
    putDeckLabels: (id: string, labelIds: string[]) =>
      api.putDeckLabels(id, labelIds),
    /** Mis dispositivos con sesión (perfil): lista y cerrar uno. */
    fetchMyDevices: () => api.fetchMyDevices(),
    deleteMyDevice: (id: string) => api.deleteMyDevice(id),
    archiveDeck: (id: string) => api.archiveDeck(id),
    fetchDeckDraft: (id: string) => api.fetchDeckDraft(id),
    saveDeckDraft: (deck: Deck) => api.saveDeckDraft(deck),
    discardDeckDraft: (id: string) => api.discardDeckDraft(id),
    publishDeckDraft: (id: string) => api.publishDeckDraft(id),
    /** Versiones del documento: la actual y las que se reemplazaron. */
    fetchVersions: (id: string) => api.fetchVersions(id),
    /** La ficha de una persona (para la hoja que se abre al tocarla). */
    fetchPerson: (id: string) => api.fetchPerson(id),
    /** La sala de la llamada del documento. */
    fetchCall: (id: string) => api.fetchCall(id),
    loadDocuments,
    /** Los borradores propios (todos, si eres admin). */
    fetchDrafts: () => api.fetchDrafts(),
    /** Los documentos archivados (admins). */
    fetchArchivedDocuments: () => api.fetchArchivedDocuments(),
    publishDocument,
    archiveDocument,
    /** Borrador del documento (admins): null si no hay. */
    fetchDraft: (id: string) => draftCall(() => api.fetchDraft(id)),
    saveDraft: (
      content: DocumentContent,
      expectedRevision: number,
      labelIds?: string[],
    ) => draftCall(() => api.saveDraft(content, expectedRevision, labelIds)),
    documentAccess: (id: string) =>
      draftCall(() => api.fetchDocumentAccess(id)),
    setDocumentEditors: (id: string, personIds: string[], labelIds: string[]) =>
      draftCall(() => api.setDocumentEditors(id, personIds, labelIds)),
    discardDraft: (id: string) => draftCall(() => api.discardDraft(id)),
    publishDraft,
    saveSpace,
  };
}

export type ReviewStore = ReturnType<typeof createReviewStore>;
