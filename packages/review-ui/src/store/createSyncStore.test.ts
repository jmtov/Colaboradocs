// @vitest-environment happy-dom
import { createMemoryOutboxStore } from '@enrique/offline-kit/outbox';
import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, type ReviewApi } from '../api/review.api';
import { createSyncStore, groupOf, type SyncOp } from './createSyncStore';

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
});

function fakeApi() {
  return {
    patchTask: vi.fn(async (..._args: unknown[]) => ({})),
    postTaskComment: vi.fn(async (..._args: unknown[]) => ({})),
    postComment: vi.fn(async (..._args: unknown[]) => ({})),
    putApproval: vi.fn(async (..._args: unknown[]) => undefined),
    deleteApproval: vi.fn(async (..._args: unknown[]) => undefined),
  };
}

function setup(scope: { current: string | null } = { current: 'ana' }) {
  const api = fakeApi();
  const store = createMemoryOutboxStore();
  const onSent = vi.fn();
  let counter = 0;
  const sync = createRoot((dispose) => {
    disposers.push(dispose);
    return createSyncStore({
      api: api as unknown as ReviewApi,
      store,
      scope: () => scope.current,
      onSent,
      newId: () => `op-${++counter}`,
    });
  });
  return { sync, api, store, onSent, scope };
}

const patch = (taskId: string, version: number | null = 3): SyncOp => ({
  kind: 'task.patch',
  taskId,
  patch: { done: true },
  version,
});

describe('createSyncStore', () => {
  it('envía cada operación a su ruta, con el id como clave de idempotencia y el documento que dice', async () => {
    const { sync, api } = setup();
    await sync.connect();
    await sync.queue(patch('t1'));
    await sync.queue({ kind: 'task.comment', taskId: 't1', text: 'Hola' });
    await sync.queue({
      kind: 'block.comment',
      documentId: 'doc-1',
      comment: {
        blockId: 'b-1',
        text: 'Ojo',
        blockExcerpt: '',
        parentId: null,
      },
    });
    await sync.queue({
      kind: 'block.approval',
      documentId: 'doc-1',
      blockId: 'b-1',
      approved: true,
    });
    await sync.queue({
      kind: 'block.approval',
      documentId: 'doc-1',
      blockId: 'b-2',
      approved: false,
    });
    await sync.flush();
    expect(api.patchTask).toHaveBeenCalledWith(
      't1',
      { done: true },
      { idempotencyKey: 'op-1', expectedVersion: 3 },
    );
    expect(api.postTaskComment).toHaveBeenCalledWith('t1', 'Hola', {
      idempotencyKey: 'op-2',
    });
    expect(api.postComment).toHaveBeenCalledWith(
      expect.objectContaining({ blockId: 'b-1' }),
      { idempotencyKey: 'op-3', documentId: 'doc-1' },
    );
    expect(api.putApproval).toHaveBeenCalledWith('b-1', {
      documentId: 'doc-1',
    });
    expect(api.deleteApproval).toHaveBeenCalledWith('b-2', {
      documentId: 'doc-1',
    });
    expect(sync.entries()).toEqual([]);
  });

  it('avisa de cada operación enviada', async () => {
    const { sync, onSent } = setup();
    await sync.connect();
    await sync.queue(patch('t1'));
    await sync.flush();
    expect(onSent).toHaveBeenCalledOnce();
    expect(onSent.mock.calls[0]?.[0]).toMatchObject({ id: 'op-1' });
  });

  it('solo el primer cambio de una tarea lleva la versión; los siguientes van encima del suyo', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.patchTask.mockRejectedValue(new ApiRequestError('network', 0));
    await sync.queue(patch('t1', 3));
    await sync.queue({ ...patch('t1', 3), patch: { title: 'Otro' } } as SyncOp);
    await sync.queue(patch('t2', 7));
    const versions = sync
      .entries()
      .map((entry) =>
        entry.payload.kind === 'task.patch' ? entry.payload.version : 'n/a',
      );
    expect(versions).toEqual([3, null, 7]);
  });

  it('sin red o con el servidor caído se queda pendiente y reintenta después, en orden', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.postTaskComment.mockRejectedValue(new ApiRequestError('network', 0));
    await sync.queue({ kind: 'task.comment', taskId: 't1', text: 'Uno' });
    await sync.queue({ kind: 'task.comment', taskId: 't1', text: 'Dos' });
    await sync.flush();
    expect(sync.waiting()).toHaveLength(2);
    // Sin red se detiene en la primera: la segunda no se adelanta.
    expect(
      new Set(api.postTaskComment.mock.calls.map((call) => call[1])),
    ).toEqual(new Set(['Uno']));

    api.postTaskComment.mockRejectedValue(
      new ApiRequestError('invalid_request', 503),
    );
    await sync.flush();
    expect(sync.waiting()).toHaveLength(2);

    api.postTaskComment.mockReset();
    api.postTaskComment.mockResolvedValue({});
    await sync.flush();
    expect(api.postTaskComment.mock.calls.map((call) => call[1])).toEqual([
      'Uno',
      'Dos',
    ]);
    expect(sync.entries()).toEqual([]);
  });

  it('un 409 queda en conflicto con la tarea vigente; un 403, un 404 o un 400 quedan rechazados con su motivo', async () => {
    const { sync, api } = setup();
    await sync.connect();
    const current = { id: 't1', version: 5, title: 'De otra persona' };
    api.patchTask
      .mockRejectedValueOnce(new ApiRequestError('conflict', 409, [], current))
      .mockRejectedValueOnce(new ApiRequestError('forbidden', 403))
      .mockRejectedValueOnce(new ApiRequestError('not_found', 404))
      .mockRejectedValueOnce(
        new ApiRequestError('invalid_request', 400, [
          'El título es muy largo.',
        ]),
      );
    for (const id of ['t1', 't2', 't3', 't4']) await sync.queue(patch(id));
    await sync.flush();
    expect(sync.stuck().map((entry) => [entry.status, entry.reason])).toEqual([
      ['conflict', 'Otra persona cambió la tarea mientras no tenías conexión.'],
      ['rejected', 'Ya no tienes permiso para cambiar esa tarea.'],
      ['rejected', 'Ya no existe esa tarea (se borró o ya no la ves).'],
      ['rejected', 'El título es muy largo.'],
    ]);
    expect(sync.stuck()[0]?.detail).toEqual(current);
    expect(sync.waiting()).toEqual([]);
  });

  it('sincronizar ahora reintenta lo rechazado (y envía lo que espera); un conflicto sigue esperando a la persona', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.patchTask
      .mockRejectedValueOnce(new ApiRequestError('forbidden', 403))
      .mockRejectedValueOnce(new ApiRequestError('conflict', 409, [], {}));
    await sync.queue(patch('t1'));
    await sync.queue(patch('t2'));
    await sync.flush();
    expect(sync.stuck().map((entry) => entry.status)).toEqual([
      'rejected',
      'conflict',
    ]);
    api.patchTask.mockClear();
    await sync.syncNow();
    // El rechazo se reintentó (ahora el servidor sí lo acepta); el conflicto no se tocó.
    expect(api.patchTask).toHaveBeenCalledTimes(1);
    expect(api.patchTask.mock.calls[0]?.[0]).toBe('t1');
    expect(sync.stuck().map((entry) => entry.status)).toEqual(['conflict']);
  });

  it('un 401 no rechaza: la sesión se cierra aparte y la cola se reintenta', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.patchTask.mockRejectedValue(new ApiRequestError('unauthorized', 401));
    await sync.queue(patch('t1'));
    await sync.flush();
    expect(sync.waiting()).toHaveLength(1);
    expect(sync.stuck()).toEqual([]);
  });

  it('tras un rechazo, lo siguiente sobre esa tarea espera; lo de otra tarea sigue', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.patchTask.mockRejectedValueOnce(new ApiRequestError('forbidden', 403));
    await sync.queue(patch('t1'));
    await sync.queue({ ...patch('t1'), patch: { title: 'Después' } } as SyncOp);
    await sync.queue(patch('t2'));
    await sync.flush();
    expect(api.patchTask.mock.calls.map((call) => call[0])).toEqual([
      't1',
      't2',
    ]);
    expect(sync.waiting()).toHaveLength(1);
    expect(sync.hasGroup('task:t1')).toBe(true);
  });

  it('quedarse con mi cambio tras un conflicto lo reenvía sobre la versión vigente', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.patchTask.mockRejectedValueOnce(
      new ApiRequestError('conflict', 409, [], { id: 't1', version: 5 }),
    );
    await sync.queue(patch('t1', 2));
    await sync.flush();
    const [stuck] = sync.stuck();
    if (!stuck) throw new Error('debía haber un conflicto');
    await sync.keepMine(stuck.id);
    await sync.flush();
    expect(api.patchTask).toHaveBeenLastCalledWith(
      't1',
      { done: true },
      { idempotencyKey: stuck.id, expectedVersion: 5 },
    );
    expect(sync.entries()).toEqual([]);
  });

  it('descartar un conflicto lo saca de la cola', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.patchTask.mockRejectedValueOnce(
      new ApiRequestError('conflict', 409, [], {}),
    );
    await sync.queue(patch('t1'));
    await sync.flush();
    await sync.discard(sync.stuck()[0]?.id ?? '');
    expect(sync.entries()).toEqual([]);
  });

  it('al volver la red o la app a primer plano, vacía la cola', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.postTaskComment.mockRejectedValue(new ApiRequestError('network', 0));
    await sync.queue({ kind: 'task.comment', taskId: 't1', text: 'Hola' });
    await sync.flush();
    expect(sync.waiting()).toHaveLength(1);

    api.postTaskComment.mockResolvedValue({});
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(sync.waiting()).toHaveLength(0));

    api.postTaskComment.mockRejectedValue(new ApiRequestError('network', 0));
    await sync.queue({ kind: 'task.comment', taskId: 't1', text: 'Otro' });
    await sync.flush();
    api.postTaskComment.mockResolvedValue({});
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(sync.waiting()).toHaveLength(0));
  });

  it('lo guardado de antes se envía al abrir', async () => {
    const first = setup();
    await first.sync.connect();
    first.api.postTaskComment.mockRejectedValue(
      new ApiRequestError('network', 0),
    );
    await first.sync.queue({
      kind: 'task.comment',
      taskId: 't1',
      text: 'Guardado',
    });
    await first.sync.flush();

    const api = fakeApi();
    const reopened = createRoot((dispose) => {
      disposers.push(dispose);
      return createSyncStore({
        api: api as unknown as ReviewApi,
        store: first.store,
        scope: () => 'ana',
      });
    });
    await reopened.connect();
    await reopened.flush();
    expect(api.postTaskComment).toHaveBeenCalledWith('t1', 'Guardado', {
      idempotencyKey: 'op-1',
    });
  });

  it('lo de otra persona no se envía con esta sesión', async () => {
    const scope = { current: 'ana' as string | null };
    const { sync, api } = setup(scope);
    await sync.connect();
    api.postTaskComment.mockRejectedValue(new ApiRequestError('network', 0));
    await sync.queue({ kind: 'task.comment', taskId: 't1', text: 'De Ana' });
    await sync.flush();
    const before = api.postTaskComment.mock.calls.length;
    scope.current = 'luis';
    api.postTaskComment.mockResolvedValue({});
    await sync.flush();
    expect(api.postTaskComment.mock.calls.length).toBe(before);
  });

  it('cerrar sesión borra la cola y deja de escuchar', async () => {
    const removed = vi.spyOn(window, 'removeEventListener');
    const { sync, api, store } = setup();
    await sync.connect();
    api.postTaskComment.mockRejectedValue(new ApiRequestError('network', 0));
    await sync.queue({ kind: 'task.comment', taskId: 't1', text: 'Hola' });
    await sync.flush();
    const before = api.postTaskComment.mock.calls.length;
    await sync.clear();
    expect(removed).toHaveBeenCalledWith('online', expect.any(Function));
    expect(sync.entries()).toEqual([]);
    expect(await store.list()).toEqual([]);
    api.postTaskComment.mockResolvedValue({});
    window.dispatchEvent(new Event('online'));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(api.postTaskComment.mock.calls.length).toBe(before);
  });

  it('con la app en segundo plano no vacía la cola al cambiar la visibilidad', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.postTaskComment.mockRejectedValue(new ApiRequestError('network', 0));
    await sync.queue({ kind: 'task.comment', taskId: 't1', text: 'Hola' });
    await sync.flush();
    const before = api.postTaskComment.mock.calls.length;
    api.postTaskComment.mockResolvedValue({});
    const visibility = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(api.postTaskComment.mock.calls.length).toBe(before);
    visibility.mockRestore();
  });

  it('un error local (sin id de documento) no se reintenta para siempre: queda rechazado', async () => {
    const { sync, api } = setup();
    await sync.connect();
    api.patchTask.mockRejectedValue(new ApiRequestError('invalid_request', 0));
    await sync.queue(patch('t1'));
    await sync.flush();
    expect(sync.stuck()).toHaveLength(1);
  });

  it('connect solo carga y escucha una vez por sesión', async () => {
    const added = vi.spyOn(window, 'addEventListener');
    const { sync } = setup();
    await sync.connect();
    await sync.connect();
    expect(added.mock.calls.filter(([type]) => type === 'online')).toHaveLength(
      1,
    );
    added.mockRestore();
  });

  it('groupOf: los comentarios son independientes; los cambios y los OK agrupan por objeto', () => {
    expect(groupOf(patch('t1'))).toBe('task:t1');
    expect(
      groupOf({ kind: 'task.comment', taskId: 't1', text: 'x' }),
    ).toBeUndefined();
    expect(
      groupOf({
        kind: 'block.approval',
        documentId: 'd',
        blockId: 'b',
        approved: true,
      }),
    ).toBe('approval:d:b');
  });
});
