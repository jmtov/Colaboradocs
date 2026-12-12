// @vitest-environment happy-dom

import { createMemorySnapshotStore } from '@enrique/offline-kit/cache';
import { createMemoryOutboxStore } from '@enrique/offline-kit/outbox';
import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReviewStore } from './createReviewStore';

afterEach(() => vi.unstubAllGlobals());

const SESSION = JSON.stringify({
  token: 'token',
  reviewer: { id: 'ana', name: 'Ana', isAdmin: false },
});

function memoryStorage(initial: Record<string, string>): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
  };
}

function setup() {
  const snapshots = createMemorySnapshotStore();
  const dispose: { run: () => void } = { run: () => undefined };
  const store = createRoot((run) => {
    dispose.run = run;
    return createReviewStore({
      documentId: () => null,
      storage: memoryStorage({ 'review:session': SESSION }),
      snapshots,
    });
  });
  return { store, snapshots, dispose };
}

describe('createReviewStore: copias locales', () => {
  it('guarda mis tareas con el id de quien entró y las usa sin red', async () => {
    const { store, snapshots, dispose } = setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify([]), { status: 200 })),
    );
    await store.tasks.load();
    expect(await snapshots.keys()).toEqual(['ana:tasks:mine']);
    expect(store.copySavedAt()).toBeNull();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await store.tasks.load();
    expect(store.copySavedAt()).toEqual(expect.any(Number));
    dispose.run();
  });

  it('al volver la red, la siguiente lectura quita el aviso de copia', async () => {
    const { store, snapshots, dispose } = setup();
    await snapshots.put('ana:documents', []);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await store.refresh();
    expect(store.copySavedAt()).toEqual(expect.any(Number));

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify([]), { status: 200 })),
    );
    await store.refresh();
    expect(store.copySavedAt()).toBeNull();
    dispose.run();
  });

  it('un comentario sin red queda en la cola, sin aviso de error; con otro fallo, el aviso de la acción', async () => {
    const notify = vi.fn();
    const dispose: { run: () => void } = { run: () => undefined };
    const store = createRoot((run) => {
      dispose.run = run;
      return createReviewStore({
        documentId: () => 'd1',
        storage: memoryStorage({ 'review:session': SESSION }),
        snapshots: createMemorySnapshotStore(),
        outbox: createMemoryOutboxStore(),
        notify,
      });
    });
    const comment = { blockId: 'b1', text: 'Hola' } as Parameters<
      typeof store.addComment
    >[0];

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await store.addComment(comment)).toBe(true);
    expect(notify).not.toHaveBeenCalled();
    expect(store.sync.waiting().map((entry) => entry.kind)).toEqual([
      'block.comment',
    ]);

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response('{"error":"boom"}', { status: 500 })),
    );
    expect(await store.addComment(comment)).toBe(false);
    expect(notify).toHaveBeenLastCalledWith(
      'No se pudo guardar el comentario.',
      'error',
    );
    dispose.run();
  });

  it('cerrar sesión borra todas las copias', async () => {
    const { store, snapshots, dispose } = setup();
    await snapshots.put('ana:doc:d1:content', { id: 'd1' });
    store.logout();
    await vi.waitFor(async () => expect(await snapshots.keys()).toEqual([]));
    expect(store.session()).toBeNull();
    dispose.run();
  });

  it('un 401 también borra las copias', async () => {
    const { store, snapshots, dispose } = setup();
    await snapshots.put('ana:tasks:mine', []);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'unauthorized' }), {
          status: 401,
        }),
      ),
    );
    await store.tasks.load();
    await vi.waitFor(async () => expect(await snapshots.keys()).toEqual([]));
    dispose.run();
  });

  it('al abrir con sesión recupera lo descargado, y al cerrarla lo olvida', async () => {
    const snapshots = createMemorySnapshotStore();
    await snapshots.put('ana:download:document:d1', {
      kind: 'document',
      id: 'd1',
      title: 'Acta',
      images: [],
    });
    const dispose: { run: () => void } = { run: () => undefined };
    const store = createRoot((run) => {
      dispose.run = run;
      return createReviewStore({
        documentId: () => null,
        storage: memoryStorage({ 'review:session': SESSION }),
        snapshots,
      });
    });
    await vi.waitFor(() =>
      expect(store.downloads.has('document', 'd1')).toBe(true),
    );
    store.logout();
    expect(store.downloads.has('document', 'd1')).toBe(false);
    dispose.run();
  });
});
