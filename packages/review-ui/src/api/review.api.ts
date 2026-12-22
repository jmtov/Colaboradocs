import type {
  Deck,
  DeckBundle,
  DeckDraft,
  DeckListItem,
  Theme,
} from '@colaboradocs/deck-core';
import type {
  ApiError,
  ApiErrorCode,
  Candidate,
  CatalogLabel,
  CreatedShareLink,
  DocumentContent,
  DocumentDraft,
  DocumentListItem,
  DocumentVersionItem,
  DraftInfo,
  DraftListItem,
  DraftPublish,
  EventDetail,
  EventGuest,
  EventInput,
  EventListItem,
  EventMaterial,
  GuestPatch,
  Invite,
  IssuedPin,
  Label,
  LabelAssignment,
  LabelDetail,
  LabelDetailsInput,
  LabelGroup,
  LabelPermission,
  LabelRole,
  LoginResponse,
  ManagedReviewer,
  MyDevices,
  NewComment,
  NewGuest,
  NewReviewer,
  NewTask,
  Notifications,
  Person,
  PersonChoice,
  PersonInput,
  PersonLink,
  PersonProfile,
  Pin,
  PublicEvent,
  ResourceAccess,
  ResourceType,
  ReviewComment,
  ReviewerPatch,
  ReviewSnapshot,
  ShareKind,
  ShareLink,
  SpaceInfo,
  Task,
  TaskComment,
  TaskPatch,
  TaskPerson,
} from '@colaboradocs/review-core';
import { documentImageSrcs } from '@colaboradocs/review-core';
import {
  readThrough,
  type SnapshotStore,
  scopedKey,
} from '@enrique/offline-kit/cache';

export class ApiRequestError extends Error {
  readonly code: ApiErrorCode | 'network';
  readonly status: number;
  /** Qué estaba mal, cuando el servidor lo explica (p. ej. un documento inválido). */
  readonly details: string[];
  /** Con `conflict`: cómo está ahora lo que se quiso cambiar (p. ej. la tarea vigente). */
  readonly current: unknown;

  constructor(
    code: ApiErrorCode | 'network',
    status: number,
    details: string[] = [],
    current?: unknown,
  ) {
    super(code);
    this.code = code;
    this.status = status;
    this.details = details;
    this.current = current;
  }
}

/** Lo que una escritura que puede esperar en la cola necesita saber de más. */
export type WriteOptions = {
  /** Clave de idempotencia: un reenvío con la misma no repite el cambio. */
  idempotencyKey?: string;
  /** El documento sobre el que escribe; sin esto, el abierto ahora (una operación encolada se envía cuando puede haber otro abierto). */
  documentId?: string;
};

export type ApiOptions = {
  /** Documento abierto ahora; null en la home (no hay documento). */
  documentId: () => string | null;
  getToken: () => string | null;
  /** Se llama cuando el servidor responde 401 a una petición con token. */
  onUnauthorized: () => void;
  /** Copias locales para leer sin red. Sin esto, el API solo lee del servidor. */
  snapshots?: {
    store: SnapshotStore;
    /** Quién es la persona (separa sus copias de las de otra); null = no hay sesión, no se guarda nada. */
    scope: () => string | null;
    /** La respuesta salió de la copia local (sin red); trae el momento de la copia. */
    onFallback?: (savedAt: number) => void;
  };
};

const BASE = '/api';

async function readError(response: Response): Promise<ApiRequestError> {
  try {
    const body = (await response.json()) as Partial<ApiError>;
    return new ApiRequestError(
      body.error ?? 'invalid_request',
      response.status,
      body.details ?? [],
      body.current,
    );
  } catch {
    return new ApiRequestError('invalid_request', response.status);
  }
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${BASE}${path}`, init);
  } catch {
    throw new ApiRequestError('network', 0);
  }
}

/** Nombre y rol del espacio. Público: se pide antes de ingresar. */
export async function fetchSpace(): Promise<SpaceInfo> {
  const response = await send('/space', {});
  if (!response.ok) throw await readError(response);
  return (await response.json()) as SpaceInfo;
}

/** El evento abierto a inscripción, o `null` si no la tiene (sin sesión). */
export async function fetchPublicEvent(
  id: string,
): Promise<PublicEvent | null> {
  const response = await send(`/public/events/${encodeURIComponent(id)}`, {});
  if (response.status === 404) return null;
  if (!response.ok) throw await readError(response);
  return (await response.json()) as PublicEvent;
}

export async function sendSignup(
  eventId: string,
  person: PersonInput,
): Promise<void> {
  const response = await send(
    `/public/events/${encodeURIComponent(eventId)}/signups`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ person, consent: true }),
    },
  );
  if (!response.ok) throw await readError(response);
}

/** El evento de un enlace personal, o `null` si ya no sirve. */
export async function fetchInvite(token: string): Promise<Invite | null> {
  const response = await send('/public/invite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw await readError(response);
  return (await response.json()) as Invite;
}

/** La presentación de un enlace (sin sesión), o `null` si ya no sirve (vencido, anulado o inventado). */
export async function fetchSharedDeck(token: string): Promise<{
  deck: Deck;
  theme: Theme;
  files: string[];
} | null> {
  const response = await send(`/public/share/${encodeURIComponent(token)}`, {});
  if (response.status === 404) return null;
  if (!response.ok) throw await readError(response);
  const body = (await response.json()) as {
    content: { deck: Deck; theme: Theme; files: string[] };
  };
  return body.content;
}

/** Un archivo de la presentación de un enlace: `deck/<ruta>` o `theme/<fuente>`. */
export async function fetchSharedFile(
  token: string,
  path: string,
): Promise<Blob> {
  const response = await send(
    `/public/share/${encodeURIComponent(token)}/files/${path}`,
    {},
  );
  if (!response.ok) throw await readError(response);
  return await response.blob();
}

export async function loginRequest(
  pin: string,
  deviceId: string,
): Promise<LoginResponse> {
  const response = await send('/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, deviceId }),
  });
  if (!response.ok) throw await readError(response);
  return (await response.json()) as LoginResponse;
}

export function createReviewApi(options: ApiOptions) {
  function documentPath() {
    const id = options.documentId();
    if (!id) throw new ApiRequestError('invalid_request', 0);
    return `/documents/${id}`;
  }

  /** La cabecera que hace seguro reenviar una escritura (ver `Idempotency-Key` en el README del worker). */
  function idempotencyHeaders(write: WriteOptions): Record<string, string> {
    return write.idempotencyKey
      ? { 'Idempotency-Key': write.idempotencyKey }
      : {};
  }

  /** Dónde cuelga una escritura de documento: el que se dijo, o el abierto ahora. */
  function documentBase(write: WriteOptions): string | undefined {
    return write.documentId ? `/documents/${write.documentId}` : undefined;
  }

  async function request(path: string, init: RequestInit = {}, base?: string) {
    const token = options.getToken();
    const response = await send(`${base ?? documentPath()}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
    if (response.status === 401) options.onUnauthorized();
    if (!response.ok) throw await readError(response);
    return response;
  }

  /**
   * Una lectura con copia local: sin red devuelve la última que se guardó. `always` guarda cada
   * respuesta; `if-downloaded` solo refresca lo que la persona pidió tener sin conexión.
   */
  function cached<T>(
    key: string,
    keep: 'always' | 'if-downloaded',
    load: () => Promise<T>,
  ): Promise<T> {
    const snapshots = options.snapshots;
    const scope = snapshots?.scope() ?? null;
    if (!snapshots || scope === null) return load();
    return readThrough({
      store: snapshots.store,
      key: scopedKey(scope, key),
      keep,
      // Si el navegador ya sabe que no hay red, ni se intenta: esperar a que el `fetch` falle tarda.
      // (`onLine === true` no asegura nada, por eso solo se actúa con `false`.)
      load: () =>
        isBrowserOffline()
          ? Promise.reject(new ApiRequestError('network', 0))
          : load(),
      isOffline: (error) =>
        error instanceof ApiRequestError && error.code === 'network',
      isGone: (error) =>
        error instanceof ApiRequestError &&
        (error.status === 404 || error.status === 403),
      onFallback: snapshots.onFallback,
      // Si se cerró la sesión (o entró otra persona) mientras llegaba la respuesta, no se guarda.
      stillValid: () => snapshots.scope() === scope,
    });
  }

  // Lo que se lee de un documento, una tarea o una imagen: lo usan la lectura normal (con copia
  // solo si ya se descargó) y la descarga (que la crea).
  async function loadReview(id: string) {
    const response = await request('/review', {}, `/documents/${id}`);
    return (await response.json()) as ReviewSnapshot;
  }
  async function loadContent(id: string) {
    const response = await request(`/${id}/content`, {}, '/documents');
    return (await response.json()) as DocumentContent;
  }
  async function loadDocumentTasks(documentId: string) {
    const response = await request(
      `?document=${encodeURIComponent(documentId)}`,
      {},
      '/tasks',
    );
    return (await response.json()) as Task[];
  }
  async function loadTaskComments(taskId: string) {
    const response = await request(`/${taskId}/comments`, {}, '/tasks');
    return (await response.json()) as TaskComment[];
  }
  async function loadImage(src: string) {
    const response = await request('', {}, src.replace(/^\/api/, ''));
    return await response.blob();
  }

  /** Que la copia recién guardada esté de verdad: un almacén lleno falla en silencio al guardar. */
  async function assertSaved(keys: string[]) {
    const snapshots = options.snapshots;
    const scope = snapshots?.scope() ?? null;
    if (!snapshots || scope === null) throw new ApiRequestError('network', 0);
    for (const key of keys) {
      const found = await snapshots.store
        .get(scopedKey(scope, key))
        .catch(() => null);
      if (!found) throw new ApiRequestError('network', 0);
    }
  }

  return {
    async fetchReview(): Promise<ReviewSnapshot> {
      const id = options.documentId();
      if (!id) throw new ApiRequestError('invalid_request', 0);
      return cached(`doc:${id}:review`, 'if-downloaded', () => loadReview(id));
    },
    /**
     * Guarda para leer sin red un documento: contenido, revisión, tareas e imágenes. Devuelve las
     * direcciones de las imágenes (para poder quitarlas luego). Lanza si algo no se pudo guardar.
     */
    async downloadDocument(id: string): Promise<{ images: string[] }> {
      const content = await cached(`doc:${id}:content`, 'always', () =>
        loadContent(id),
      );
      const images = documentImageSrcs(content);
      await Promise.all([
        cached(`doc:${id}:review`, 'always', () => loadReview(id)),
        cached(`doc:${id}:tasks`, 'always', () => loadDocumentTasks(id)),
        ...images.map((src) =>
          cached(`image:${src}`, 'always', () => loadImage(src)),
        ),
      ]);
      await assertSaved([
        `doc:${id}:content`,
        `doc:${id}:review`,
        `doc:${id}:tasks`,
        ...images.map((src) => `image:${src}`),
      ]);
      return { images };
    },
    /** Guarda para leer sin red los comentarios de una tarea. */
    async downloadTask(id: string): Promise<void> {
      await cached(`task:${id}:comments`, 'always', () => loadTaskComments(id));
      await assertSaved([`task:${id}:comments`]);
    },
    async fetchDocuments(): Promise<DocumentListItem[]> {
      return cached('documents', 'always', async () => {
        const response = await request('', {}, '/documents');
        return (await response.json()) as DocumentListItem[];
      });
    },
    /** Los archivados: solo admins (403 para el resto). */
    async fetchArchivedDocuments(): Promise<DocumentListItem[]> {
      const response = await request('?archived=1', {}, '/documents');
      return (await response.json()) as DocumentListItem[];
    },
    /** Los borradores: los propios, o todos si eres admin. */
    async fetchDrafts(): Promise<DraftListItem[]> {
      const response = await request('/drafts', {}, '/admin');
      return (await response.json()) as DraftListItem[];
    },
    async fetchContent(id: string): Promise<DocumentContent> {
      return cached(`doc:${id}:content`, 'if-downloaded', () =>
        loadContent(id),
      );
    },
    /** Eventos que ve quien pregunta: un admin, todos; el resto, los que marca. */
    async fetchEvents(): Promise<EventListItem[]> {
      const response = await request('', {}, '/events');
      return (await response.json()) as EventListItem[];
    },
    async fetchEvent(id: string): Promise<EventDetail> {
      const response = await request(`/${id}`, {}, '/events');
      return (await response.json()) as EventDetail;
    },
    async addGuest(id: string, guest: NewGuest): Promise<EventDetail> {
      const response = await request(
        `/${id}/guests`,
        { method: 'POST', body: JSON.stringify(guest) },
        '/events',
      );
      return (await response.json()) as EventDetail;
    },
    async patchGuest(
      id: string,
      personId: string,
      patch: GuestPatch,
    ): Promise<EventDetail> {
      const response = await request(
        `/${id}/guests/${personId}`,
        { method: 'PATCH', body: JSON.stringify(patch) },
        '/events',
      );
      return (await response.json()) as EventDetail;
    },
    async createEvent(input: EventInput): Promise<{ id: string }> {
      const response = await request(
        '/events',
        { method: 'POST', body: JSON.stringify(input) },
        '/admin',
      );
      return (await response.json()) as { id: string };
    },
    async updateEvent(id: string, input: EventInput): Promise<void> {
      await request(
        `/events/${id}`,
        { method: 'PATCH', body: JSON.stringify(input) },
        '/admin',
      );
    },
    async deleteEvent(id: string): Promise<void> {
      await request(`/events/${id}`, { method: 'DELETE' }, '/admin');
    },
    async fetchMyPerson(): Promise<Person | null> {
      const response = await request('/person', {}, '/me');
      return (await response.json()) as Person | null;
    },

    async saveMyPerson(person: PersonInput, consent: boolean) {
      const response = await request(
        '/person',
        { method: 'PUT', body: JSON.stringify({ person, consent }) },
        '/me',
      );
      return (await response.json()) as Person;
    },

    async deleteMyPerson(): Promise<void> {
      await request('/person', { method: 'DELETE' }, '/me');
    },

    async fetchPersonOf(reviewerId: string): Promise<PersonLink> {
      const response = await request(
        `/people/by-reviewer/${encodeURIComponent(reviewerId)}`,
        {},
        '/admin',
      );
      return (await response.json()) as PersonLink;
    },

    async savePersonOf(
      reviewerId: string,
      person: PersonInput,
      consent: boolean,
    ) {
      const response = await request(
        `/people/by-reviewer/${encodeURIComponent(reviewerId)}`,
        { method: 'PUT', body: JSON.stringify({ person, consent }) },
        '/admin',
      );
      return (await response.json()) as PersonLink;
    },

    async choosePerson(reviewerId: string, choice: PersonChoice) {
      const response = await request(
        `/people/by-reviewer/${encodeURIComponent(reviewerId)}/choose`,
        { method: 'POST', body: JSON.stringify(choice) },
        '/admin',
      );
      return (await response.json()) as PersonLink;
    },

    async setSignupOpen(eventId: string, open: boolean) {
      const response = await request(
        `/events/${encodeURIComponent(eventId)}/signup`,
        { method: 'PUT', body: JSON.stringify({ open }) },
        '/admin',
      );
      return (await response.json()) as EventDetail;
    },

    async approveSignup(eventId: string, signupId: string, personId?: string) {
      const response = await request(
        `/${eventId}/signups/${signupId}/approve`,
        { method: 'POST', body: JSON.stringify({ personId }) },
        '/events',
      );
      return (await response.json()) as EventDetail;
    },

    async rejectSignup(eventId: string, signupId: string) {
      const response = await request(
        `/${eventId}/signups/${signupId}`,
        { method: 'DELETE' },
        '/events',
      );
      return (await response.json()) as EventDetail;
    },

    async fetchInviteToken(eventId: string, personId: string) {
      const response = await request(
        `/${eventId}/guests/${personId}/invite`,
        {},
        '/events',
      );
      return ((await response.json()) as { token: string }).token;
    },

    async revokeInvite(eventId: string, personId: string): Promise<void> {
      await request(
        `/${eventId}/guests/${personId}/invite`,
        { method: 'DELETE' },
        '/events',
      );
    },

    async attachMaterial(eventId: string, material: EventMaterial) {
      const response = await request(
        `/events/${encodeURIComponent(eventId)}/materials`,
        { method: 'POST', body: JSON.stringify(material) },
        '/admin',
      );
      return (await response.json()) as EventDetail;
    },

    async detachMaterial(eventId: string, { kind, id }: EventMaterial) {
      const response = await request(
        `/events/${encodeURIComponent(eventId)}/materials/${kind}/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        '/admin',
      );
      return (await response.json()) as EventDetail;
    },

    async inviteFromEvent(
      id: string,
      fromEventId: string,
    ): Promise<EventDetail> {
      const response = await request(
        `/events/${id}/invite`,
        { method: 'POST', body: JSON.stringify({ fromEventId }) },
        '/admin',
      );
      return (await response.json()) as EventDetail;
    },
    async removeGuest(id: string, personId: string): Promise<EventDetail> {
      const response = await request(
        `/events/${id}/guests/${personId}`,
        { method: 'DELETE' },
        '/admin',
      );
      return (await response.json()) as EventDetail;
    },
    /** Guarda una persona todavía sin evento (admins). */
    async createPerson(guest: NewGuest): Promise<Person> {
      const response = await request(
        '/people',
        { method: 'POST', body: JSON.stringify(guest) },
        '/admin',
      );
      return (await response.json()) as Person;
    },
    /** A quién invitar: sin evento (admins), o desde uno (quien marca). */
    async fetchCandidates(eventId?: string): Promise<Candidate[]> {
      const response = eventId
        ? await request(`/${eventId}/candidates`, {}, '/events')
        : await request('/people', {}, '/admin');
      return (await response.json()) as Candidate[];
    },
    /** La lista para descargar; el servidor anota quién la pidió. */
    async exportGuests(id: string): Promise<EventGuest[]> {
      const response = await request(
        `/events/${id}/export`,
        { method: 'POST' },
        '/admin',
      );
      return (await response.json()) as EventGuest[];
    },
    async deletePerson(id: string): Promise<void> {
      await request(`/people/${id}`, { method: 'DELETE' }, '/admin');
    },
    async fetchDecks(): Promise<DeckListItem[]> {
      const response = await request('', {}, '/decks');
      return (await response.json()) as DeckListItem[];
    },
    async fetchShareLinks(kind: ShareKind, id: string): Promise<ShareLink[]> {
      const response = await request(`/${kind}/${id}`, {}, '/shares');
      return (await response.json()) as ShareLink[];
    },
    async createShareLink(
      kind: ShareKind,
      id: string,
      days: number,
    ): Promise<CreatedShareLink> {
      const response = await request(
        `/${kind}/${id}`,
        { method: 'POST', body: JSON.stringify({ days }) },
        '/shares',
      );
      return (await response.json()) as CreatedShareLink;
    },
    async revokeShareLink(
      kind: ShareKind,
      id: string,
      linkId: string,
    ): Promise<void> {
      await request(
        `/${kind}/${id}/${linkId}`,
        { method: 'DELETE' },
        '/shares',
      );
    },
    async fetchDeck(id: string): Promise<DeckBundle> {
      const response = await request(`/${id}`, {}, '/decks');
      return (await response.json()) as DeckBundle;
    },
    async fetchThemes(): Promise<Theme[]> {
      const response = await request('', {}, '/themes');
      return (await response.json()) as Theme[];
    },
    /** Crea o reemplaza una presentación publicada (admins); se valida en el servidor. */
    async putDeck(deck: Deck, labelId?: string): Promise<{ created: boolean }> {
      const label = labelId ? `?labelId=${encodeURIComponent(labelId)}` : '';
      const response = await request(
        `/decks/${deck.id}${label}`,
        { method: 'PUT', body: JSON.stringify(deck) },
        '/admin',
      );
      return (await response.json()) as { created: boolean };
    },
    async archiveDeck(id: string): Promise<void> {
      await request(`/decks/${id}`, { method: 'DELETE' }, '/admin');
    },
    /** El borrador del editor, o null si no hay (admins). */
    async fetchDeckDraft(id: string): Promise<DeckDraft | null> {
      try {
        const response = await request(`/decks/${id}/draft`, {}, '/admin');
        return (await response.json()) as DeckDraft;
      } catch (error) {
        if (error instanceof ApiRequestError && error.code === 'not_found') {
          return null;
        }
        throw error;
      }
    },
    async saveDeckDraft(
      deck: Deck,
      expectedRevision: number,
    ): Promise<{ revision: number }> {
      const response = await request(
        `/decks/${deck.id}/draft`,
        {
          method: 'PUT',
          body: JSON.stringify({ content: deck, expectedRevision }),
        },
        '/admin',
      );
      return (await response.json()) as { revision: number };
    },
    async discardDeckDraft(id: string): Promise<void> {
      await request(`/decks/${id}/draft`, { method: 'DELETE' }, '/admin');
    },
    async publishDeckDraft(
      id: string,
      expectedRevision: number,
    ): Promise<void> {
      await request(
        `/decks/${id}/publish`,
        { method: 'POST', body: JSON.stringify({ expectedRevision }) },
        '/admin',
      );
    },
    /** Un archivo de un tema (`/themes/<id>/files/<file>`) o de un deck (`/decks/<id>/files/<ruta>`). */
    async fetchFile(path: string): Promise<Blob> {
      const response = await request('', {}, path);
      return await response.blob();
    },
    async fetchVersions(id: string): Promise<DocumentVersionItem[]> {
      const response = await request(`/${id}/versions`, {}, '/documents');
      return (await response.json()) as DocumentVersionItem[];
    },
    /** La sala de la llamada del documento (Jitsi). */
    async fetchCall(id: string): Promise<{ url: string }> {
      const response = await request(`/${id}/call`, {}, '/documents');
      return (await response.json()) as { url: string };
    },
    async putDocument(
      document: DocumentContent,
    ): Promise<{ created: boolean }> {
      const response = await request(
        `/documents/${document.id}`,
        { method: 'PUT', body: JSON.stringify(document) },
        '/admin',
      );
      return (await response.json()) as { created: boolean };
    },
    /** Quién edita el documento o la presentación y qué puede hacer quien pregunta; null si no está publicado. */
    async fetchAccess(
      type: ResourceType,
      id: string,
    ): Promise<ResourceAccess | null> {
      try {
        const response = await request(`/${id}/access`, {}, `/${type}s`);
        return (await response.json()) as ResourceAccess;
      } catch (error) {
        if (error instanceof ApiRequestError && error.code === 'not_found') {
          return null;
        }
        throw error;
      }
    },
    /** Deja a esas personas y etiquetas como editoras (quien lo creó o un admin). */
    async setEditors(
      type: ResourceType,
      id: string,
      personIds: string[],
      labelIds: string[],
    ): Promise<void> {
      await request(
        `/${type}s/${id}/editors`,
        { method: 'PUT', body: JSON.stringify({ personIds, labelIds }) },
        '/admin',
      );
    },
    /** El borrador del documento, o null si no hay (admins). */
    async fetchDraft(id: string): Promise<DocumentDraft | null> {
      try {
        const response = await request(`/documents/${id}/draft`, {}, '/admin');
        return (await response.json()) as DocumentDraft;
      } catch (error) {
        if (error instanceof ApiRequestError && error.code === 'not_found') {
          return null;
        }
        throw error;
      }
    },
    async saveDraft(
      content: DocumentContent,
      expectedRevision: number,
      labelIds?: string[],
    ): Promise<DraftInfo> {
      const response = await request(
        `/documents/${content.id}/draft`,
        {
          method: 'PUT',
          body: JSON.stringify({ content, expectedRevision, labelIds }),
        },
        '/admin',
      );
      return (await response.json()) as DraftInfo;
    },
    async discardDraft(id: string): Promise<void> {
      await request(`/documents/${id}/draft`, { method: 'DELETE' }, '/admin');
    },
    async publishDraft(
      id: string,
      options: DraftPublish,
    ): Promise<{ created: boolean }> {
      const response = await request(
        `/documents/${id}/publish`,
        { method: 'POST', body: JSON.stringify(options) },
        '/admin',
      );
      return (await response.json()) as { created: boolean };
    },
    async archiveDocument(id: string): Promise<void> {
      await request(`/documents/${id}`, { method: 'DELETE' }, '/admin');
    },
    async putSpace(space: SpaceInfo): Promise<SpaceInfo> {
      const response = await request(
        '/space',
        { method: 'PUT', body: JSON.stringify(space) },
        '/admin',
      );
      return (await response.json()) as SpaceInfo;
    },
    async postComment(
      comment: NewComment,
      write: WriteOptions = {},
    ): Promise<ReviewComment> {
      const response = await request(
        '/comments',
        {
          method: 'POST',
          body: JSON.stringify(comment),
          headers: idempotencyHeaders(write),
        },
        documentBase(write),
      );
      return (await response.json()) as ReviewComment;
    },
    async editComment(commentId: string, text: string): Promise<void> {
      await request(`/comments/${commentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ text }),
      });
    },
    async deleteComment(commentId: string): Promise<void> {
      await request(`/comments/${commentId}`, { method: 'DELETE' });
    },
    async setResolved(commentId: string, resolved: boolean): Promise<void> {
      await request(`/comments/${commentId}/resolved`, {
        method: 'PUT',
        body: JSON.stringify({ resolved }),
      });
    },
    async putApproval(
      blockId: string,
      write: WriteOptions = {},
    ): Promise<void> {
      await request(
        `/approvals/${blockId}`,
        { method: 'PUT' },
        documentBase(write),
      );
    },
    async deleteApproval(
      blockId: string,
      write: WriteOptions = {},
    ): Promise<void> {
      await request(
        `/approvals/${blockId}`,
        { method: 'DELETE' },
        documentBase(write),
      );
    },

    // Tareas: no cuelgan del documento abierto.
    async fetchMyTasks(): Promise<Task[]> {
      return cached('tasks:mine', 'always', async () => {
        const response = await request('', {}, '/tasks');
        return (await response.json()) as Task[];
      });
    },
    /** Las tareas de todo el equipo: solo para verlas. */
    async fetchTeamTasks(): Promise<Task[]> {
      const response = await request('?scope=team', {}, '/tasks');
      return (await response.json()) as Task[];
    },
    /** Los comentarios de una tarea, del más antiguo al más reciente. */
    async fetchTaskComments(taskId: string): Promise<TaskComment[]> {
      return cached(`task:${taskId}:comments`, 'if-downloaded', () =>
        loadTaskComments(taskId),
      );
    },
    async postTaskComment(
      taskId: string,
      text: string,
      write: WriteOptions = {},
      parentId: string | null = null,
    ): Promise<TaskComment> {
      const response = await request(
        `/${taskId}/comments`,
        {
          method: 'POST',
          body: JSON.stringify(parentId ? { text, parentId } : { text }),
          headers: idempotencyHeaders(write),
        },
        '/tasks',
      );
      return (await response.json()) as TaskComment;
    },
    /** Cambia el texto de un comentario: solo quien lo escribió. */
    async patchTaskComment(
      taskId: string,
      commentId: string,
      text: string,
    ): Promise<TaskComment> {
      const response = await request(
        `/${taskId}/comments/${commentId}`,
        { method: 'PATCH', body: JSON.stringify({ text }) },
        '/tasks',
      );
      return (await response.json()) as TaskComment;
    },
    async setTaskCommentResolved(
      taskId: string,
      commentId: string,
      resolved: boolean,
    ): Promise<void> {
      await request(
        `/${taskId}/comments/${commentId}/resolved`,
        { method: 'PUT', body: JSON.stringify({ resolved }) },
        '/tasks',
      );
    },
    /** Borra un comentario: quien lo escribió o un admin. */
    async deleteTaskComment(taskId: string, commentId: string): Promise<void> {
      await request(
        `/${taskId}/comments/${commentId}`,
        { method: 'DELETE' },
        '/tasks',
      );
    },
    /** Las tareas de una etiqueta (de todo el equipo), en el orden que se le dio a su lista. */
    async fetchLabelTasks(labelId: string): Promise<Task[]> {
      const response = await request(
        `?scope=team&label=${encodeURIComponent(labelId)}`,
        {},
        '/tasks',
      );
      return (await response.json()) as Task[];
    },
    /** Deja la lista de tareas de la etiqueta en ese orden (admin, o `label:tasks` en la etiqueta). */
    async putTaskOrder(labelId: string, taskIds: string[]): Promise<void> {
      await request(
        '/order',
        { method: 'PUT', body: JSON.stringify({ labelId, taskIds }) },
        '/tasks',
      );
    },
    /** Los ids de las etiquetas donde quien pregunta cuida las tareas (`label:tasks`). */
    async fetchManagedLabelIds(): Promise<string[]> {
      const response = await request('/managed-labels', {}, '/tasks');
      return (await response.json()) as string[];
    },
    /** Lo que la persona fijó, el más reciente primero. */
    async fetchPins(): Promise<Pin[]> {
      const response = await request('', {}, '/pins');
      return (await response.json()) as Pin[];
    },
    /** Fija algo (o lo quita con `pinned: false`); devuelve la lista nueva. */
    async setPin(pin: Pin, pinned: boolean): Promise<Pin[]> {
      const response = await request(
        `/${pin.kind}/${encodeURIComponent(pin.id)}`,
        { method: pinned ? 'PUT' : 'DELETE' },
        '/pins',
      );
      return (await response.json()) as Pin[];
    },
    /** El catálogo de etiquetas: el mismo para tareas, documentos y presentaciones. */
    async fetchLabels(): Promise<CatalogLabel[]> {
      const response = await request('', {}, '/labels');
      return (await response.json()) as CatalogLabel[];
    },
    /** Los grupos de etiquetas. */
    async fetchLabelGroups(): Promise<LabelGroup[]> {
      const response = await request('', {}, '/label-groups');
      return (await response.json()) as LabelGroup[];
    },
    // Crear, renombrar, agrupar y borrar etiquetas y grupos es de admins.
    async postLabel(
      name: string,
      groupId: string | null = null,
    ): Promise<CatalogLabel> {
      const response = await request(
        '/labels',
        { method: 'POST', body: JSON.stringify({ name, groupId }) },
        '/admin',
      );
      return (await response.json()) as CatalogLabel;
    },
    /** Cambia el nombre y/o el grupo (`null`: sin grupo); lo que no venga no se toca. */
    async patchLabel(
      id: string,
      change: { name?: string; groupId?: string | null },
    ): Promise<CatalogLabel> {
      const response = await request(
        `/labels/${id}`,
        { method: 'PATCH', body: JSON.stringify(change) },
        '/admin',
      );
      return (await response.json()) as CatalogLabel;
    },
    async deleteLabel(id: string): Promise<void> {
      await request(`/labels/${id}`, { method: 'DELETE' }, '/admin');
    },
    /** Una etiqueta con su descripción, quién tiene qué rol y lo que quien pregunta puede hacer en ella. */
    async fetchLabel(id: string): Promise<LabelDetail> {
      const response = await request('', {}, `/labels/${id}`);
      return (await response.json()) as LabelDetail;
    },
    /** Cambia lo que traiga `change` (descripción, icono, color; `null` lo quita): admins, o quien tenga un rol con `label:edit` en la etiqueta. */
    async patchLabelDetails(
      id: string,
      change: LabelDetailsInput,
    ): Promise<CatalogLabel> {
      const response = await request(
        '',
        { method: 'PATCH', body: JSON.stringify(change) },
        `/labels/${id}`,
      );
      return (await response.json()) as CatalogLabel;
    },
    /** Pone la lista completa de quién tiene qué rol (vacía las quita): admins, o quien tenga `label:assign` ahí. */
    async putLabelAssignments(
      id: string,
      assignments: { roleId: string; personId: string }[],
    ): Promise<LabelAssignment[]> {
      const response = await request(
        '/assignments',
        { method: 'PUT', body: JSON.stringify({ assignments }) },
        `/labels/${id}`,
      );
      return (await response.json()) as LabelAssignment[];
    },
    /** Los roles de etiqueta con los permisos que dan. */
    async fetchLabelRoles(): Promise<LabelRole[]> {
      const response = await request('', {}, '/label-roles');
      return (await response.json()) as LabelRole[];
    },
    // Crear, cambiar y borrar roles de etiqueta es de admins.
    async postLabelRole(
      name: string,
      permissions: LabelPermission[],
    ): Promise<LabelRole> {
      const response = await request(
        '/label-roles',
        { method: 'POST', body: JSON.stringify({ name, permissions }) },
        '/admin',
      );
      return (await response.json()) as LabelRole;
    },
    async patchLabelRole(
      id: string,
      change: { name?: string; permissions?: LabelPermission[] },
    ): Promise<LabelRole> {
      const response = await request(
        `/label-roles/${id}`,
        { method: 'PATCH', body: JSON.stringify(change) },
        '/admin',
      );
      return (await response.json()) as LabelRole;
    },
    async deleteLabelRole(id: string): Promise<void> {
      await request(`/label-roles/${id}`, { method: 'DELETE' }, '/admin');
    },
    async postLabelGroup(name: string): Promise<LabelGroup> {
      const response = await request(
        '/label-groups',
        { method: 'POST', body: JSON.stringify({ name }) },
        '/admin',
      );
      return (await response.json()) as LabelGroup;
    },
    async patchLabelGroup(id: string, name: string): Promise<LabelGroup> {
      const response = await request(
        `/label-groups/${id}`,
        { method: 'PATCH', body: JSON.stringify({ name }) },
        '/admin',
      );
      return (await response.json()) as LabelGroup;
    },
    async deleteLabelGroup(id: string): Promise<void> {
      await request(`/label-groups/${id}`, { method: 'DELETE' }, '/admin');
    },
    /** Los dispositivos con sesión de la persona. */
    async fetchMyDevices(): Promise<MyDevices> {
      const response = await request('', {}, '/me/devices');
      return (await response.json()) as MyDevices;
    },
    /** Mi imagen de perfil; `null` si no tengo. */
    async fetchMyAvatar(): Promise<Blob | null> {
      try {
        const response = await request('', {}, '/me/avatar');
        return await response.blob();
      } catch (error) {
        if (error instanceof ApiRequestError && error.code === 'not_found') {
          return null;
        }
        throw error;
      }
    },
    /** La ficha de una persona: su dato de rol y las etiquetas donde tiene un rol. */
    async fetchPerson(id: string): Promise<PersonProfile> {
      const response = await request(
        '',
        {},
        `/people/${encodeURIComponent(id)}`,
      );
      return (await response.json()) as PersonProfile;
    },
    /** La imagen de perfil de otra persona; `null` si no tiene. */
    async fetchPersonAvatar(id: string): Promise<Blob | null> {
      try {
        const response = await request(
          '',
          {},
          `/people/${encodeURIComponent(id)}/avatar`,
        );
        return await response.blob();
      } catch (error) {
        if (error instanceof ApiRequestError && error.code === 'not_found') {
          return null;
        }
        throw error;
      }
    },
    /** Una imagen adjunta de un documento, por su `src` (`/api/images/<id>`). */
    async fetchImage(src: string): Promise<Blob> {
      return cached(`image:${src}`, 'if-downloaded', () => loadImage(src));
    },
    /** Sube una imagen para un documento (ya reducida); devuelve su `src`. */
    async uploadImage(image: Blob): Promise<{ id: string; src: string }> {
      const response = await request(
        '',
        {
          method: 'POST',
          body: image,
          headers: { 'Content-Type': image.type },
        },
        '/admin/images',
      );
      return (await response.json()) as { id: string; src: string };
    },
    /** Sube mi imagen de perfil (ya reducida). */
    async putMyAvatar(image: Blob): Promise<void> {
      await request(
        '',
        { method: 'PUT', body: image, headers: { 'Content-Type': image.type } },
        '/me/avatar',
      );
    },
    async deleteMyAvatar(): Promise<void> {
      await request('', { method: 'DELETE' }, '/me/avatar');
    },
    async deleteMyDevice(id: string): Promise<void> {
      await request(
        `/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        '/me/devices',
      );
    },
    /** Deja a un documento con exactamente esas etiquetas (admins). */
    async putDocumentLabels(id: string, labelIds: string[]): Promise<Label[]> {
      const response = await request(
        `/documents/${id}/labels`,
        { method: 'PUT', body: JSON.stringify({ labelIds }) },
        '/admin',
      );
      return (await response.json()) as Label[];
    },
    /** Deja a una presentación con exactamente esas etiquetas (admins). */
    async putDeckLabels(id: string, labelIds: string[]): Promise<Label[]> {
      const response = await request(
        `/decks/${id}/labels`,
        { method: 'PUT', body: JSON.stringify({ labelIds }) },
        '/admin',
      );
      return (await response.json()) as Label[];
    },
    async fetchDocumentTasks(documentId: string): Promise<Task[]> {
      return cached(`doc:${documentId}:tasks`, 'if-downloaded', () =>
        loadDocumentTasks(documentId),
      );
    },
    async fetchTaskPeople(): Promise<TaskPerson[]> {
      const response = await request('/people', {}, '/tasks');
      return (await response.json()) as TaskPerson[];
    },
    async postTask(task: NewTask): Promise<Task> {
      const response = await request(
        '',
        { method: 'POST', body: JSON.stringify(task) },
        '/tasks',
      );
      return (await response.json()) as Task;
    },
    /**
     * Cambia una tarea. Con `expectedVersion` (la versión que vio quien cambia), si otra persona la tocó
     * mientras tanto el servidor responde `conflict` con la tarea vigente en `current`; sin ella, el último gana.
     */
    async patchTask(
      id: string,
      patch: TaskPatch,
      write: WriteOptions & { expectedVersion?: number } = {},
    ): Promise<Task> {
      const body =
        write.expectedVersion === undefined
          ? patch
          : { ...patch, expectedVersion: write.expectedVersion };
      const response = await request(
        `/${id}`,
        {
          method: 'PATCH',
          body: JSON.stringify(body),
          headers: idempotencyHeaders(write),
        },
        '/tasks',
      );
      return (await response.json()) as Task;
    },
    async deleteTask(id: string): Promise<void> {
      await request(`/${id}`, { method: 'DELETE' }, '/tasks');
    },

    // Notificaciones y canal en vivo: no cuelgan de un documento.
    async fetchNotifications(): Promise<Notifications> {
      const response = await request('', {}, '/notifications');
      return (await response.json()) as Notifications;
    },
    async markThreadRead(
      documentId: string,
      threadId: string,
      lastCommentId: string,
    ): Promise<void> {
      await request(
        `/threads/${threadId}/read`,
        { method: 'PUT', body: JSON.stringify({ lastCommentId }) },
        `/documents/${documentId}`,
      );
    },
    async markChangeRead(documentId: string, seq: number): Promise<void> {
      await request(
        '/changes/read',
        { method: 'PUT', body: JSON.stringify({ seq }) },
        `/documents/${encodeURIComponent(documentId)}`,
      );
    },
    async markTaskNoticeRead(
      taskId: string,
      kind: 'comment' | 'assignment',
      seq: number,
    ): Promise<void> {
      await request(
        `/tasks/${encodeURIComponent(taskId)}`,
        { method: 'PUT', body: JSON.stringify({ kind, seq }) },
        '/notifications',
      );
    },
    async markAllRead(): Promise<void> {
      await request('/read-all', { method: 'POST' }, '/notifications');
    },
    async liveTicket(): Promise<string> {
      const response = await request('/ticket', { method: 'POST' }, '/live');
      return ((await response.json()) as { ticket: string }).ticket;
    },

    // Accesos (solo admins): no cuelgan de un documento.
    async listPeople(): Promise<ManagedReviewer[]> {
      const response = await request('/reviewers', {}, '/admin');
      return (await response.json()) as ManagedReviewer[];
    },
    async addPerson(person: NewReviewer): Promise<IssuedPin> {
      const response = await request(
        '/reviewers',
        { method: 'POST', body: JSON.stringify(person) },
        '/admin',
      );
      return (await response.json()) as IssuedPin;
    },
    async patchPerson(id: string, patch: ReviewerPatch): Promise<void> {
      await request(
        `/reviewers/${id}`,
        { method: 'PATCH', body: JSON.stringify(patch) },
        '/admin',
      );
    },
    async removePerson(id: string): Promise<void> {
      await request(`/reviewers/${id}`, { method: 'DELETE' }, '/admin');
    },
    async regeneratePin(id: string): Promise<IssuedPin> {
      const response = await request(
        `/reviewers/${id}/pin`,
        { method: 'POST' },
        '/admin',
      );
      return (await response.json()) as IssuedPin;
    },
    async resetDevices(id: string): Promise<void> {
      await request(
        `/reviewers/${id}/devices/reset`,
        { method: 'POST' },
        '/admin',
      );
    },
  };
}

export type ReviewApi = ReturnType<typeof createReviewApi>;
