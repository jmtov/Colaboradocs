import type { NewComment, Task, TaskPatch } from '@colaboradocs/review-core';
import {
  createIndexedDbOutboxStore,
  createMemoryOutboxStore,
  createOutbox,
  type OutboxEntry,
  type OutboxStore,
  type Verdict,
} from '@enrique/offline-kit/outbox';
import { createSignal } from 'solid-js';
import { ApiRequestError, type ReviewApi } from '../api/review.api';
import { describeSyncRejection } from './review.messages';

/** Lo que se puede hacer sin red y enviar después. Cada operación lleva todo lo que hace falta para enviarse sola, aunque haya otra pantalla abierta. */
export type SyncOp =
  | {
      kind: 'task.patch';
      taskId: string;
      patch: TaskPatch;
      /** La versión de la tarea que vio quien cambia; `null` si no hay que comprobarla (ver `queue`). */
      version: number | null;
      /** Cómo se llamaba la tarea al cambiarla: para reconocerla en la bandeja de lo que no se pudo enviar. */
      label?: string;
    }
  | { kind: 'task.comment'; taskId: string; text: string; label?: string }
  | {
      kind: 'block.comment';
      documentId: string;
      comment: NewComment;
      /** El título del documento. */
      label?: string;
    }
  | {
      kind: 'block.approval';
      documentId: string;
      blockId: string;
      /** `true` pone el OK propio y `false` lo quita. */
      approved: boolean;
      /** El título del documento. */
      label?: string;
    };

export type SyncEntry = OutboxEntry<SyncOp>;

/** Sobre qué cae una operación: lo que sigue sobre lo mismo espera si esta se rechaza. Los comentarios son independientes. */
export function groupOf(op: SyncOp): string | undefined {
  switch (op.kind) {
    case 'task.patch':
      return `task:${op.taskId}`;
    case 'block.approval':
      return `approval:${op.documentId}:${op.blockId}`;
    default:
      return undefined;
  }
}

/** IndexedDB si el navegador la tiene; si no, memoria (se pierde al recargar). */
export function defaultOutboxStore(): OutboxStore {
  return typeof indexedDB === 'undefined'
    ? createMemoryOutboxStore()
    : createIndexedDbOutboxStore();
}

function browserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

type SyncOptions = {
  api: ReviewApi;
  store: OutboxStore;
  /** Quién entró; `null` si nadie (no se envía nada). */
  scope: () => string | null;
  /** Se llama tras enviar bien una operación, para que la pantalla vuelva a leer lo suyo. */
  onSent?: (entry: SyncEntry) => void;
  /** Generador de ids; se cambia en las pruebas. */
  newId?: () => string;
};

/**
 * Lo que se hizo sin red y espera para enviarse: la cola del kit (`outbox`) con lo propio de esta app —
 * cómo se envía cada operación, qué significa cada error del servidor y cuándo se vacía (al volver la red
 * o la app a primer plano).
 */
export function createSyncStore(options: SyncOptions) {
  const { api } = options;
  const newId = options.newId ?? (() => crypto.randomUUID());

  function send(entry: OutboxEntry<SyncOp>): Promise<unknown> {
    const op = entry.payload;
    const write = { idempotencyKey: entry.id };
    switch (op.kind) {
      case 'task.patch':
        return api.patchTask(op.taskId, op.patch, {
          ...write,
          ...(op.version === null ? {} : { expectedVersion: op.version }),
        });
      case 'task.comment':
        return api.postTaskComment(op.taskId, op.text, write);
      case 'block.comment':
        return api.postComment(op.comment, {
          ...write,
          documentId: op.documentId,
        });
      case 'block.approval':
        return op.approved
          ? api.putApproval(op.blockId, { documentId: op.documentId })
          : api.deleteApproval(op.blockId, { documentId: op.documentId });
    }
  }

  /** Sin red, con el servidor caído o con la sesión vencida se reintenta; lo demás es un «no» que espera a la persona. */
  function judge(error: unknown, entry: OutboxEntry<SyncOp>): Verdict {
    if (!(error instanceof ApiRequestError)) return { outcome: 'retry' };
    if (
      error.code === 'network' ||
      error.status >= 500 ||
      error.status === 401
    ) {
      return { outcome: 'retry' };
    }
    const reason = describeSyncRejection(error, entry.payload.kind);
    if (error.code === 'conflict') {
      return { outcome: 'conflict', reason, detail: error.current };
    }
    return { outcome: 'rejected', reason };
  }

  const outbox = createOutbox<SyncOp>({
    store: options.store,
    scope: options.scope,
    send,
    judge,
    onSent: (entry) => options.onSent?.(entry as SyncEntry),
    newId,
    // Al guardar una operación se intenta enviar, salvo que el navegador sepa que no hay red (se vacía al volver).
    autoFlush: false,
  });

  const [entries, setEntries] = createSignal<SyncEntry[]>([]);
  outbox.subscribe(() => setEntries(outbox.entries()));

  const waiting = (entry: SyncEntry) =>
    entry.status === 'pending' || entry.status === 'sending';
  const stuck = (entry: SyncEntry) =>
    entry.status === 'rejected' || entry.status === 'conflict';

  /** ¿Hay algo de ese grupo en la cola (esperando o sin resolver)? Si lo hay, lo nuevo sobre lo mismo también se encola para no adelantarse. */
  function hasGroup(group: string | undefined): boolean {
    if (group === undefined) return false;
    return entries().some((entry) => groupOf(entry.payload) === group);
  }

  let connected = false;
  let stopWatching: () => void = () => undefined;

  function watch(): () => void {
    if (typeof window === 'undefined') return () => undefined;
    const flush = () => void outbox.flush();
    const onVisible = () => {
      if (document.visibilityState === 'visible') flush();
    };
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', flush);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }

  return {
    entries,
    /** Una clave nueva para una operación (sirve también para el primer intento directo: el reenvío no se repite). */
    newId,
    /** Esperando turno o en camino. */
    waiting: () => entries().filter(waiting),
    /** Rechazadas o en conflicto: esperan a la persona. */
    stuck: () => entries().filter(stuck),
    hasGroup,
    /**
     * Guarda la operación para enviarla cuando se pueda. Un cambio de tarea lleva la versión que vio quien
     * cambia solo si es el primero sobre esa tarea en la cola: los siguientes van encima del suyo (si no,
     * el servidor lo tomaría por un conflicto con su propio cambio anterior).
     */
    async queue(op: SyncOp, id?: string): Promise<SyncEntry> {
      const group = groupOf(op);
      const next: SyncOp =
        op.kind === 'task.patch' && hasGroup(group)
          ? { ...op, version: null }
          : op;
      const entry = (await outbox.enqueue({
        kind: next.kind,
        payload: next,
        ...(group === undefined ? {} : { group }),
        ...(id === undefined ? {} : { id }),
      })) as SyncEntry;
      if (!browserOffline()) void outbox.flush();
      return entry;
    },
    /** Carga lo guardado y empieza a vaciar; escucha el regreso de la red. Una sola vez por sesión. */
    async connect() {
      if (connected) return;
      connected = true;
      await outbox.start();
      stopWatching = watch();
      void outbox.flush();
    },
    flush: () => outbox.flush(),
    /**
     * «Sincronizar ahora»: reintenta también lo que el servidor rechazó (puede haber cambiado desde entonces:
     * volvió el permiso, apareció el hilo) y envía lo que espera. Un conflicto no se reintenta solo: lo decide la persona.
     */
    async syncNow() {
      for (const entry of entries()) {
        if (entry.status === 'rejected') await outbox.retry(entry.id);
      }
      await outbox.flush();
    },
    retry: (id: string) => outbox.retry(id),
    /**
     * Un conflicto: la persona decide quedarse con su cambio. Se reenvía sobre la versión que trajo el
     * servidor (la de la tarea vigente); si el servidor no la dijo, se reenvía sin comprobar versión.
     */
    async keepMine(id: string) {
      const entry = entries().find((item) => item.id === id);
      const op = entry?.payload;
      if (!entry || op?.kind !== 'task.patch') {
        await outbox.retry(id);
        return;
      }
      const current = entry.detail as Partial<Task> | undefined;
      const version =
        typeof current?.version === 'number' ? current.version : null;
      await outbox.retry(id, { ...op, version });
    },
    discard: (id: string) => outbox.discard(id),
    /** Cerrar sesión: nada de lo pendiente queda en el dispositivo. */
    async clear() {
      stopWatching();
      stopWatching = () => undefined;
      connected = false;
      await outbox.clear();
    },
  };
}
