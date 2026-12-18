export type Reviewer = {
  id: string;
  name: string;
  isAdmin: boolean;
  /** Asistente automático: permisos acotados (ver `permissions.utils.ts`); nunca es admin. */
  isAgent: boolean;
  /** Municipio de la persona; null si no se registró. */
  municipality: string | null;
};

/** Un dispositivo con sesión de la persona (se lista en su perfil). `current`: desde el que se pide. */
export type MyDevice = {
  /** Identificador del dispositivo; sirve para cerrar su sesión. */
  id: string;
  firstSeenAt: string;
  current: boolean;
};

/** Los dispositivos de la persona y cuántos le caben. */
export type MyDevices = {
  devices: MyDevice[];
  max: number;
};

/** Cómo se muestra a un revisor en comentarios y OK. */
/** Una persona tal como se le pasa a la hoja de persona (la que se abre al tocar a alguien); `id` null si no se sabe cuál es. */
export type PersonRef = {
  id: string | null;
  name: string;
  municipality: string | null;
  avatarAt: string | null;
};

export type ReviewerLabel = {
  name: string;
  municipality: string | null;
  /** Versión de su imagen de perfil (para pedirla); sin ella, no tiene. */
  avatarAt?: string | null;
};

/** Lo que comparten un comentario de documento y uno de tarea: con esto se arman los hilos. */
export type ThreadComment = {
  id: string;
  /** null en un comentario raíz; id del comentario al que responde si no. */
  parentId: string | null;
  authorId: string;
  authorName: string;
  authorMunicipality: string | null;
  /** null cuando se eliminó. */
  text: string | null;
  createdAt: string;
  /** Cuándo se editó por última vez; sin esto o null, nunca. */
  editedAt?: string | null;
  resolved: boolean;
  /** Cuándo y quién lo marcó resuelto; null si está abierto (el nombre, también si es anterior a guardarlo). */
  resolvedAt?: string | null;
  resolvedByName?: string | null;
};

export type ReviewComment = ThreadComment & {
  blockId: string;
  /** Primeras palabras del bloque al comentar: sirve para reconocer huérfanos. */
  blockExcerpt: string;
};

export type BlockApproval = {
  blockId: string;
  reviewerId: string;
  /** Cuándo dio el OK (ISO). */
  createdAt: string;
};

export type ReviewSnapshot = {
  me: Reviewer;
  comments: ReviewComment[];
  approvals: BlockApproval[];
  /** Nombre y municipio de cada revisor, para mostrar quién comentó o dio OK. */
  reviewers: Record<string, ReviewerLabel>;
};

export type LoginRequest = {
  pin: string;
  deviceId: string;
};

export type LoginResponse = {
  token: string;
  reviewer: Reviewer;
};

export type NewComment = {
  blockId: string;
  parentId: string | null;
  text: string;
  blockExcerpt: string;
};

export type ApiErrorCode =
  | 'invalid_pin'
  | 'device_limit'
  | 'too_many_attempts'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'name_taken'
  | 'conflict'
  | 'draft_stale'
  | 'invalid_request'
  | 'too_large';

export type ApiError = {
  error: ApiErrorCode;
  /** Qué estaba mal, para mostrárselo a quien subió el documento. */
  details?: string[];
  /** Con `conflict`: cómo está ahora lo que se quiso cambiar (p. ej. la tarea vigente), para decidir con ella a la vista. */
  current?: unknown;
};

/** Una persona en la pantalla de accesos (solo para admins). */
export type ManagedReviewer = {
  id: string;
  name: string;
  /** El rol de la persona (p. ej., su municipio). */
  municipality: string | null;
  isAdmin: boolean;
  /** Dispositivos que ya usaron su PIN, y cuántos permite. */
  devices: number;
  maxDevices: number;
  /** Cuándo cambió su imagen (para pedirla y cachearla); sin imagen, null. */
  avatarAt: string | null;
  /**
   * Quien consulta no puede quitarle el acceso, cambiarle el nivel, regenerar
   * su PIN ni restablecer sus dispositivos: es ella misma, quien la hizo admin
   * (o quien lo hizo a quien la hizo, etc.) o un admin creado por CLI.
   */
  locked: boolean;
};

export type NewReviewer = {
  name: string;
  municipality: string;
  isAdmin: boolean;
};

/** Cambios sobre una persona; lo que no viene no se toca. */
export type ReviewerPatch = {
  name?: string;
  municipality?: string;
  isAdmin?: boolean;
};

/** Respuesta al crear una persona o regenerar su PIN: el PIN solo se ve esta vez. */
export type IssuedPin = {
  reviewer: ManagedReviewer;
  /** Con formato XXXX-XXXX. */
  pin: string;
};

/** Actividad de un documento, para la home. */
export type DocumentSummary = {
  /** Hilos sin resolver (comentarios raíz con texto). */
  openThreads: number;
  /** Comentarios con texto, respuestas incluidas. */
  comments: number;
  /** OK dados, sumando todas las personas. */
  approvals: number;
  /** Último comentario u OK; null si aún no hay actividad. */
  lastActivityAt: string | null;
};

/** De qué es un comentario. Una entidad nueva se suma aquí y en `comment/comment.entities.ts`. */
export type CommentEntityKind = 'document' | 'task';

/** La cosa comentada, como la necesita quien no sabe qué es: un nombre y a dónde ir. */
export type CommentEntity = {
  kind: CommentEntityKind;
  id: string;
  title: string;
  /** Ruta en la web. */
  path: string;
};

/** Un comentario de cualquier cosa. */
export type FeedComment = {
  id: string;
  parentId: string | null;
  authorName: string;
  /** null cuando se eliminó. */
  text: string | null;
  /** La parte comentada (el párrafo de un documento); null si es de la cosa entera. */
  excerpt: string | null;
};

/** Comentarios nuevos de todo (`GET /api/comments?since=`). */
export type CommentFeed = {
  /** Va en el `since` de la siguiente consulta. */
  cursor: number;
  comments: (FeedComment & { entity: CommentEntity })[];
};

/** El hilo de un comentario (`GET /api/comments/:id/thread`), la raíz primero. */
export type CommentThreadData = {
  entity: CommentEntity;
  comments: FeedComment[];
};

/**
 * Aviso por el canal en vivo: dice qué cambió, sin contenido. Quien lo recibe vuelve a pedirlo por
 * la API, que es donde se deciden los permisos.
 */
export type LiveEvent = {
  /** `tasks` no es de un documento: llega con `documentId` vacío. */
  type: 'comments' | 'approvals' | 'document' | 'tasks';
  documentId: string;
  /** Quién publicó (solo en los avisos de `document`), para decirlo. */
  actorName?: string;
};

/** Alguien conectado ahora. El agente solo cuenta si hay una sesión suya escuchando. */
export type PresentPerson = {
  id: string;
  name: string;
  avatarAt: string | null;
  isAgent: boolean;
};

/** Una persona conectada y los documentos que tiene abiertos (varios con varias pestañas). */
export type OnlinePerson = PresentPerson & { documentIds: string[] };

/** Quiénes están conectados, visto por quien lo recibe (sin contarlo a él). */
export type PresenceEvent = {
  type: 'presence';
  online: OnlinePerson[];
};

/** Lo que una conexión en vivo cuenta de sí misma. */
export type LiveStatus =
  /** Qué está viendo; `away` con la app en segundo plano. */
  | { type: 'view'; documentId: string | null; away: boolean }
  /** Solo del agente: si hay una sesión que reciba sus comentarios. */
  | { type: 'listening'; listening: boolean };
