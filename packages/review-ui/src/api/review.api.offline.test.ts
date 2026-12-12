import type { DocumentContent, Task } from '@colaboradocs/review-core';
import { createMemorySnapshotStore } from '@enrique/offline-kit/cache';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, createReviewApi } from './review.api';

const TASKS = [{ id: 't1', title: 'Revisar' }] as unknown as Task[];
const CONTENT = { id: 'd1', title: 'Doc' } as unknown as DocumentContent;

afterEach(() => vi.unstubAllGlobals());

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function setup(scope: { current: string | null } = { current: 'ana' }) {
  const store = createMemorySnapshotStore({ now: () => 5000 });
  const onFallback = vi.fn();
  const api = createReviewApi({
    documentId: () => 'd1',
    getToken: () => 'token',
    onUnauthorized: () => undefined,
    snapshots: { store, scope: () => scope.current, onFallback },
  });
  return { api, store, onFallback, scope };
}

describe('API con copias locales', () => {
  it('mis tareas: guarda la copia al leer y la usa sin red', async () => {
    const { api, store, onFallback } = setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(TASKS)));
    expect(await api.fetchMyTasks()).toEqual(TASKS);
    expect((await store.get('ana:tasks:mine'))?.value).toEqual(TASKS);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await api.fetchMyTasks()).toEqual(TASKS);
    expect(onFallback).toHaveBeenCalledWith(5000);
  });

  it('un documento no descargado no deja copia al leerlo', async () => {
    const { api, store } = setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(CONTENT)));
    await api.fetchContent('d1');
    expect(await store.keys()).toEqual([]);
  });

  it('un documento descargado se refresca al leerlo y se lee sin red', async () => {
    const { api, store } = setup();
    await store.put('ana:doc:d1:content', { ...CONTENT, title: 'Viejo' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(CONTENT)));
    await api.fetchContent('d1');
    expect((await store.get('ana:doc:d1:content'))?.value).toEqual(CONTENT);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await api.fetchContent('d1')).toEqual(CONTENT);
  });

  it('sin red y sin copia, el error es de red', async () => {
    const { api } = setup();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(api.fetchContent('d1')).rejects.toMatchObject({
      code: 'network',
    });
  });

  it('un 404 borra la copia (el documento ya no está)', async () => {
    const { api, store } = setup();
    await store.put('ana:doc:d1:content', CONTENT);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: 'not_found' }, 404)),
    );
    await expect(api.fetchContent('d1')).rejects.toBeInstanceOf(
      ApiRequestError,
    );
    expect(await store.keys()).toEqual([]);
  });

  it('un 500 no se tapa con la copia', async () => {
    const { api, store } = setup();
    await store.put('ana:doc:d1:content', CONTENT);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 500)));
    await expect(api.fetchContent('d1')).rejects.toBeInstanceOf(
      ApiRequestError,
    );
    expect(await store.keys()).toEqual(['ana:doc:d1:content']);
  });

  it('las copias de otra persona no se leen', async () => {
    const { api, store } = setup();
    await store.put('luis:tasks:mine', TASKS);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(api.fetchMyTasks()).rejects.toMatchObject({ code: 'network' });
  });

  it('sin sesión no guarda nada', async () => {
    const { api, store } = setup({ current: null });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(TASKS)));
    await api.fetchMyTasks();
    expect(await store.keys()).toEqual([]);
  });

  it('si la sesión cambia mientras llega la respuesta, no se guarda', async () => {
    const scope = { current: 'ana' as string | null };
    const { api, store } = setup(scope);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => {
        scope.current = null; // cerró sesión a mitad de la lectura
        return json(TASKS);
      }),
    );
    expect(await api.fetchMyTasks()).toEqual(TASKS);
    expect(await store.keys()).toEqual([]);
  });

  it('el 401 sigue avisando de la sesión inválida', async () => {
    const onUnauthorized = vi.fn();
    const api = createReviewApi({
      documentId: () => null,
      getToken: () => 'token',
      onUnauthorized,
      snapshots: {
        store: createMemorySnapshotStore(),
        scope: () => 'ana',
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ error: 'unauthorized' }, 401)),
    );
    await expect(api.fetchMyTasks()).rejects.toBeInstanceOf(ApiRequestError);
    expect(onUnauthorized).toHaveBeenCalled();
  });
});
