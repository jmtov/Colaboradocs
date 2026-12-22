import type { Deck } from '@colaboradocs/deck-core';
import type {
  DocumentContent,
  DocumentListItem,
  DraftPublish,
  EventInput,
  EventMaterial,
  GuestPatch,
  LiveStatus,
  NewComment,
  NewGuest,
  PersonChoice,
  PersonInput,
  PersonRef,
  PresenceEvent,
  ResourceType,
  ReviewSnapshot,
  ShareKind,
  SpaceInfo,
} from '@colaboradocs/review-core';
import {
  createIndexedDbSnapshotStore,
  createMemorySnapshotStore,
  type SnapshotStore,
} from '@enrique/offline-kit/cache';
import type { OutboxStore } from '@enrique/offline-kit/outbox';
import type { SheetLayerProps } from '@enrique/ui';
import {
  createEffect,
  createMemo,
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
import {
  createSessionStorage,
  type StoredSession,
} from '../session/session.utils';
import { createAccessStore } from './createAccessStore';
import { createAvatarStore } from './createAvatarStore';
import { createDownloadsStore } from './createDownloadsStore';
import { createImagesStore } from './createImagesStore';
import { createLabelsStore } from './createLabelsStore';
import { createNotificationsStore } from './createNotificationsStore';
import { createPeopleAvatarsStore } from './createPeopleAvatarsStore';
import { createPinsStore } from './createPinsStore';
import {
  createSyncStore,
  defaultOutboxStore,
  groupOf,
  type SyncEntry,
  type SyncOp,
} from './createSyncStore';
import { createTasksStore } from './createTasksStore';
import { connectLive } from './live.utils';
import { applyPendingToReview } from './pendingReview.utils';
import {
  describeDraftError,
  describeLoginError,
  describePublishError,
} from './review.messages';
import type { PersonAvatarRender } from './role.utils';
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
  /** La foto junto a cada comentario (ver `ReviewProvider`). */
  personAvatar?: () => PersonAvatarRender | undefined;
  /** Prefijos de sesiones guardadas por documento, a adoptar (ver `createSessionStorage`). */
  legacyPrefixes?: string[];
  /** Da un aviso breve (la capa de avisos); el store solo avisa de lo suyo: sesión vencida, acciones que fallan. */
  notify?: (message: string, tone: 'info' | 'error') => void;
  /** Dónde se guardan las copias para leer sin red. Por omisión, IndexedDB (o memoria si no hay). */
  snapshots?: SnapshotStore;
  /** Dónde espera lo que se hizo sin red. Por omisión, IndexedDB (o memoria si no hay). */
  outbox?: OutboxStore;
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
  const [rawSnapshot, setSnapshot] = createSignal<ReviewSnapshot | null>(null);
  const [documents, setDocuments] = createSignal<DocumentListItem[] | null>(
    null,
  );
  const [status, setStatus] = createSignal<ReviewStatus>('idle');
  // Cuándo se guardó la copia con la que se respondió sin red; null si todo salió del servidor.
  const [copySavedAt, setCopySavedAt] = createSignal<number | null>(null);
  const snapshots = options.snapshots ?? defaultSnapshotStore();
  const notify = options.notify ?? (() => {});

  /**
   * `keepPending`: la sesión venció sin que la persona la cerrara; lo que esperaba en la cola se conserva
   * (es suyo y se envía al volver a entrar). Al cerrarla a propósito, no queda nada en el dispositivo.
   */
  function logout(message?: string, keepPending = false) {
    // Nada de lo descargado queda en el dispositivo de quien ya no tiene sesión.
    void snapshots.clear().catch(() => undefined);
    if (!keepPending) void sync.clear().catch(() => undefined);
    setCopySavedAt(null);
    downloads.reset();
    notifications.reset();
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
      logout('Tu acceso ya no es válido. Ingresa tu PIN de nuevo.', true),
    snapshots: {
      store: snapshots,
      scope: () => session()?.reviewer.id ?? null,
      onFallback: setCopySavedAt,
    },
  });

  // Se envió algo de lo que esperaba: lo que ya se mostró se vuelve a leer del servidor.
  function onSent(entry: SyncEntry) {
    const op = entry.payload;
    if (op.kind === 'task.patch' || op.kind === 'task.comment') {
      void tasks.reload();
    } else if (op.documentId === documentId()) void refresh();
  }

  const sync = createSyncStore({
    api,
    store: options.outbox ?? defaultOutboxStore(),
    scope: () => session()?.reviewer.id ?? null,
    onSent,
  });
  /** El documento tal como queda con lo que espera en la cola. */
  const snapshot = () =>
    applyPendingToReview(rawSnapshot(), documentId(), sync.waiting());
  if (session()) void sync.connect();

  const avatar = createAvatarStore(api);
  const peopleAvatars = createPeopleAvatarsStore(api);
  const images = createImagesStore(api);
  const access = createAccessStore(api);
  const tasks = createTasksStore(api, sync);
  const downloads = createDownloadsStore({
    api,
    store: snapshots,
    scope: () => session()?.reviewer.id ?? null,
  });
  if (session()) void downloads.load();
  const pins = createPinsStore(api);
  const notifications = createNotificationsStore(api);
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

  /** Avisa por qué falló una acción y recarga el estado real del servidor. */
  async function reportFailure(error: unknown, failure: string) {
    const unauthorized =
      error instanceof ApiRequestError && error.status === 401;
    const offline =
      error instanceof ApiRequestError && error.code === 'network';
    // Sin red, decirlo: el motivo importa más que qué acción era, y el cambio no se guardó.
    if (offline) notify('Sin conexión: el cambio no se guardó.', 'error');
    else if (!unauthorized) notify(failure, 'error');
    await refresh();
  }

  /** Corre una acción; si falla, avisa y recarga el estado real del servidor. */
  async function run(action: () => Promise<unknown>, failure: string) {
    try {
      await action();
      return true;
    } catch (error) {
      await reportFailure(error, failure);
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
      void sync.connect().then(() => sync.flush());
      return { ok: true };
    } catch (error) {
      return { ok: false, message: describeLoginError(error) };
    }
  }

  /** El título del documento, para reconocerlo en la bandeja de lo que no se pudo enviar. */
  function documentLabel(id: string): { label?: string } {
    const title = documents()?.find((item) => item.id === id)?.title;
    return title ? { label: title } : {};
  }

  /** Sin red: el navegador lo dice, o la petición no llegó. */
  function isOffline(error: unknown): boolean {
    return error instanceof ApiRequestError && error.code === 'network';
  }

  /** Guarda en la cola una operación del documento abierto; avisa si no se pudo guardar en el dispositivo. */
  async function queueForLater(op: SyncOp, id?: string): Promise<boolean> {
    try {
      await sync.queue(op, id);
      return true;
    } catch {
      notify('No se pudo guardar el cambio en este dispositivo.', 'error');
      return false;
    }
  }

  /** Comenta un bloque. Sin red queda en la cola y se ve ya puesto; se envía al volver. */
  async function addComment(comment: NewComment) {
    const open = documentId();
    if (open === null) return false;
    const op: SyncOp = {
      kind: 'block.comment',
      documentId: open,
      comment,
      ...documentLabel(open),
    };
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (offline) return queueForLater(op);
    const key = sync.newId();
    try {
      await api.postComment(comment, { idempotencyKey: key });
    } catch (error) {
      if (isOffline(error)) return queueForLater(op, key);
      await reportFailure(error, 'No se pudo guardar el comentario.');
      return false;
    }
    await refresh();
    return true;
  }

  /** Devuelve true si se guardó. */
  async function editComment(commentId: string, text: string) {
    const done = await run(
      () => api.editComment(commentId, text),
      'No se pudo editar el comentario.',
    );
    if (done) await refresh();
    return done;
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

  /** Marca o quita el OK propio; se ve al instante y se corrige si el servidor falla. Sin red queda en la cola. */
  async function toggleApproval(blockId: string) {
    // `current` es lo que dijo el servidor; `seen`, eso con lo que espera en la cola (lo que la persona ve).
    const current = rawSnapshot();
    const seen = snapshot();
    const open = documentId();
    if (!current || !seen || open === null) return;
    const mine = current.me.id;
    const approved = seen.approvals.some(
      (approval) =>
        approval.blockId === blockId && approval.reviewerId === mine,
    );
    const op: SyncOp = {
      kind: 'block.approval',
      documentId: open,
      blockId,
      approved: !approved,
      ...documentLabel(open),
    };
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    // Con un OK de este bloque esperando (o sin red) el nuevo se pone detrás; la cola lo muestra ya puesto.
    if (offline || sync.hasGroup(groupOf(op))) {
      await queueForLater(op);
      return;
    }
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
    try {
      await (approved ? api.deleteApproval(blockId) : api.putApproval(blockId));
    } catch (error) {
      if (isOffline(error)) {
        // No llegó: vuelve a lo que dijo el servidor y la cola lo muestra puesto.
        setSnapshot(current);
        await queueForLater(op);
        return;
      }
      await reportFailure(error, 'No se pudo guardar tu OK.');
    }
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
      void notifications.load();
      const update = () => {
        if (document.visibilityState !== 'visible') return;
        void refresh();
        void notifications.load();
      };
      // El sondeo queda de respaldo del canal en vivo.
      const timer = setInterval(update, POLL_INTERVAL_MS);
      const onVisible = update;
      document.addEventListener('visibilitychange', onVisible);
      onCleanup(() => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', onVisible);
      });
    });
  }

  /** Tener el documento abierto es haber visto su publicación. */
  function seeOpenDocument() {
    createEffect(() => {
      const change = notifications
        .data()
        ?.changes.find((c) => c.unread && c.documentId === documentId());
      if (change) untrack(() => void notifications.markChangeRead(change));
    });
  }

  // El id de un bloque sale de su texto: al publicar un cambio, el servidor pasa sus comentarios a
  // otro. Aquí se anota la mudanza (vista en los comentarios) para quien se quedó con el id viejo.
  const commentBlocks = new Map<string, string>();
  const blockMoves = createMemo(
    (moves: Map<string, string>) => {
      const snapshot = rawSnapshot();
      // Sin revisión se está cambiando de documento, y los ids de bloque pueden repetirse entre dos.
      if (!snapshot) {
        moves.clear();
        commentBlocks.clear();
      }
      for (const { id, blockId } of snapshot?.comments ?? []) {
        const before = commentBlocks.get(id);
        if (before && before !== blockId) {
          moves.set(before, blockId);
          // Si el texto volvió a ser el de antes, ese id deja de estar mudado.
          moves.delete(blockId);
        }
        commentBlocks.set(id, blockId);
      }
      return moves;
    },
    new Map<string, string>(),
    { equals: false },
  );

  /** El id que tiene hoy un bloque. */
  function currentBlockId(blockId: string): string {
    const moves = blockMoves();
    let current = blockId;
    const visited = new Set<string>();
    while (!visited.has(current)) {
      visited.add(current);
      current = moves.get(current) ?? current;
    }
    return current;
  }

  // Sube cuando el documento abierto pudo cambiar: quien muestra su contenido lo vuelve a pedir.
  const [documentRevision, setDocumentRevision] = createSignal(0);
  let publisher: string | undefined;
  const bumpDocument = (by?: string) => {
    publisher = by;
    setDocumentRevision((value) => value + 1);
  };

  const [presence, setPresence] = createSignal<PresenceEvent | null>(null);

  /** Una conexión por sesión: cambiar de documento no la rehace. */
  function startLive() {
    // Solo cuando la instancia ya contestó las notificaciones: así se sabe que lo soporta.
    const available = createMemo(
      () => session() !== null && notifications.data() !== null,
    );
    const [send, setSend] = createSignal<(status: LiveStatus) => void>();
    const [away, setAway] = createSignal(document.visibilityState === 'hidden');
    const onVisibility = () => setAway(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    onCleanup(() =>
      document.removeEventListener('visibilitychange', onVisibility),
    );
    createEffect(() => {
      send()?.({ type: 'view', documentId: documentId(), away: away() });
    });
    createEffect(() => {
      if (!available()) return;
      const catchUp = () => {
        bumpDocument();
        void refresh();
        void notifications.load();
      };
      onCleanup(() => {
        setSend(undefined);
        setPresence(null);
      });
      onCleanup(
        untrack(() =>
          connectLive({
            ticket: api.liveTicket,
            onOpen: (next) => {
              setSend(() => next);
              catchUp();
            },
            onPresence: setPresence,
            onClose: () => {
              setSend(undefined);
              setPresence(null);
            },
            onEvent: (event) => {
              if (event.documentId === documentId()) {
                if (event.type === 'document') bumpDocument(event.actorName);
                void refresh();
              }
              if (event.type === 'tasks') tasks.noteChange();
              // Un comentario nuevo o una publicación nueva.
              if (event.type !== 'approvals') void notifications.load();
            },
          }),
        ),
      );
    });
  }

  return {
    session,
    snapshot,
    documents,
    status,
    /** Momento de la copia local con la que se respondió sin red; null si todo vino del servidor. */
    copySavedAt,
    start: () => {
      start();
      startLive();
      seeOpenDocument();
    },
    login,
    logout: () => logout(),
    refresh,
    /** Lo sin leer y sin resolver de todos los documentos. */
    notifications,
    /** Quiénes están conectados; null sin canal en vivo. */
    presence,
    /** Lo que se hizo sin red y espera para enviarse (o no se pudo enviar). */
    sync,
    documentRevision,
    /** Quién publicó en el último aviso; sin dato si no vino de uno (una reconexión). */
    documentPublisher: () => publisher,
    currentBlockId,
    addComment,
    editComment,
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
    get personAvatar() {
      return options.personAvatar?.();
    },
    role: {
      get label() {
        return roleField().label;
      },
      format: (value: string) => formatRole(roleField(), value),
    },
    /** El contenido de un documento (lanza si no existe o no hay sesión). */
    fetchContent: (id: string) => api.fetchContent(id),
    /** Eventos y asistencia: sin copia sin conexión; los errores llegan como `ApiRequestError`. */
    events: {
      list: () => api.fetchEvents(),
      get: (id: string) => api.fetchEvent(id),
      create: (input: EventInput) => api.createEvent(input),
      update: (id: string, input: EventInput) => api.updateEvent(id, input),
      remove: (id: string) => api.deleteEvent(id),
      addGuest: (id: string, guest: NewGuest) => api.addGuest(id, guest),
      patchGuest: (id: string, personId: string, patch: GuestPatch) =>
        api.patchGuest(id, personId, patch),
      removeGuest: (id: string, personId: string) =>
        api.removeGuest(id, personId),
      myPerson: () => api.fetchMyPerson(),
      saveMyPerson: (person: PersonInput, consent: boolean) =>
        api.saveMyPerson(person, consent),
      deleteMyPerson: () => api.deleteMyPerson(),
      personOf: (reviewerId: string) => api.fetchPersonOf(reviewerId),
      savePersonOf: (
        reviewerId: string,
        person: PersonInput,
        consent: boolean,
      ) => api.savePersonOf(reviewerId, person, consent),
      choosePerson: (reviewerId: string, choice: PersonChoice) =>
        api.choosePerson(reviewerId, choice),
      setSignupOpen: (id: string, open: boolean) => api.setSignupOpen(id, open),
      approveSignup: (id: string, signupId: string, personId?: string) =>
        api.approveSignup(id, signupId, personId),
      rejectSignup: (id: string, signupId: string) =>
        api.rejectSignup(id, signupId),
      inviteToken: (id: string, personId: string) =>
        api.fetchInviteToken(id, personId),
      revokeInvite: (id: string, personId: string) =>
        api.revokeInvite(id, personId),
      attachMaterial: (id: string, material: EventMaterial) =>
        api.attachMaterial(id, material),
      detachMaterial: (id: string, material: EventMaterial) =>
        api.detachMaterial(id, material),
      inviteFrom: (id: string, fromEventId: string) =>
        api.inviteFromEvent(id, fromEventId),
      candidates: (eventId?: string) => api.fetchCandidates(eventId),
      createPerson: (guest: NewGuest) => api.createPerson(guest),
      exportGuests: (id: string) => api.exportGuests(id),
      deletePerson: (id: string) => api.deletePerson(id),
    },
    /** Enlaces para ver algo sin PIN: quien edita el recurso los crea, lista y anula. */
    shares: {
      list: (kind: ShareKind, id: string) => api.fetchShareLinks(kind, id),
      create: (kind: ShareKind, id: string, days: number) =>
        api.createShareLink(kind, id, days),
      revoke: (kind: ShareKind, id: string, linkId: string) =>
        api.revokeShareLink(kind, id, linkId),
    },
    /** Presentaciones (decks): lista, un deck con su tema y un archivo suelto. */
    fetchDecks: () => api.fetchDecks(),
    fetchDeck: (id: string) => api.fetchDeck(id),
    fetchFile: (path: string) => api.fetchFile(path),
    fetchThemes: () => api.fetchThemes(),
    putDeck: (deck: Deck, labelId?: string) => api.putDeck(deck, labelId),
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
    saveDeckDraft: (deck: Deck, expectedRevision: number) =>
      api.saveDeckDraft(deck, expectedRevision),
    discardDeckDraft: (id: string) => api.discardDeckDraft(id),
    publishDeckDraft: (id: string, expectedRevision: number) =>
      api.publishDeckDraft(id, expectedRevision),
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
    resourceAccess: (type: ResourceType, id: string) =>
      draftCall(() => api.fetchAccess(type, id)),
    setEditors: (
      type: ResourceType,
      id: string,
      personIds: string[],
      labelIds: string[],
    ) => draftCall(() => api.setEditors(type, id, personIds, labelIds)),
    discardDraft: (id: string) => draftCall(() => api.discardDraft(id)),
    publishDraft,
    saveSpace,
  };
}

export type ReviewStore = ReturnType<typeof createReviewStore>;
