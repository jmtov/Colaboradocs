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

  it('si el navegador sabe que no hay red, lee la copia sin intentar el fetch', async () => {
    const { api, store } = setup();
    await store.put('ana:doc:d1:content', CONTENT);
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(json({ ...CONTENT, title: 'Nuevo' }));
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal('navigator', { onLine: false });
    expect(await api.fetchContent('d1')).toEqual(CONTENT);
    expect(fetchSpy).not.toHaveBeenCalled();

    vi.stubGlobal('navigator', { onLine: true });
    expect((await api.fetchContent('d1')).title).toBe('Nuevo');
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it('abrir con red refresca lo descargado (revisión y tareas), y lo no descargado no deja copia', async () => {
    const { api, store } = setup();
    const OLD = {
      me: { id: 'ana' },
      comments: [],
      approvals: [],
      reviewers: {},
    };
    const NEW = { ...OLD, comments: [{ id: 'c1' }] };
    await store.put('ana:doc:d1:review', OLD);
    await store.put('ana:doc:d1:tasks', []);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).endsWith('/review') ? json(NEW) : json(TASKS),
      ),
    );
    await api.fetchReview();
    await api.fetchDocumentTasks('d1');
    expect((await store.get('ana:doc:d1:review'))?.value).toEqual(NEW);
    expect((await store.get('ana:doc:d1:tasks'))?.value).toEqual(TASKS);

    // Otro documento, no descargado: se lee, pero no se guarda.
    const other = createReviewApi({
      documentId: () => 'd2',
      getToken: () => 'token',
      onUnauthorized: () => undefined,
      snapshots: { store, scope: () => 'ana', onFallback: vi.fn() },
    });
    await other.fetchReview();
    await other.fetchDocumentTasks('d2');
    expect(await store.get('ana:doc:d2:review')).toBeNull();
    expect(await store.get('ana:doc:d2:tasks')).toBeNull();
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

describe('API: descargar para leer sin red', () => {
  const IMG = '/api/images/0a1b2c3d-4e5f';
  const WITH_IMAGE = {
    id: 'd1',
    title: 'Doc',
    sections: [{ html: `<img src="${IMG}" alt="x">` }],
  };

  /** Responde según la ruta pedida; `fail` hace fallar las que contengan ese texto. */
  function routes(fail?: string) {
    return vi.fn(async (url: string) => {
      if (fail && url.includes(fail)) return json({ error: 'x' }, 500);
      if (url.endsWith('/content')) return json(WITH_IMAGE);
      if (url.endsWith('/review')) return json({ comments: [], approvals: [] });
      if (url.includes('/tasks?document=')) return json(TASKS);
      if (url.endsWith('/comments')) return json([]);
      if (url.startsWith('/api/images/')) {
        return new Response(new Blob(['png'], { type: 'image/png' }));
      }
      return json({}, 404);
    });
  }

  it('guarda contenido, revisión, tareas e imágenes y dice cuáles imágenes', async () => {
    const { api, store } = setup();
    vi.stubGlobal('fetch', routes());
    expect(await api.downloadDocument('d1')).toEqual({ images: [IMG] });
    expect(await store.keys()).toEqual([
      'ana:doc:d1:content',
      'ana:doc:d1:review',
      'ana:doc:d1:tasks',
      `ana:image:${IMG}`,
    ]);
  });

  it('lo descargado se lee entero sin red', async () => {
    const { api } = setup();
    vi.stubGlobal('fetch', routes());
    await api.downloadDocument('d1');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await api.fetchContent('d1')).toEqual(WITH_IMAGE);
    expect(await api.fetchDocumentTasks('d1')).toEqual(TASKS);
    expect((await api.fetchImage(IMG)).size).toBe(3);
  });

  it('si una parte falla, la descarga falla', async () => {
    const { api } = setup();
    vi.stubGlobal('fetch', routes('/review'));
    await expect(api.downloadDocument('d1')).rejects.toBeInstanceOf(
      ApiRequestError,
    );
  });

  it('si el almacén no guarda, la descarga no finge que sí', async () => {
    const { store, onFallback } = setup();
    const full = { ...store, put: () => Promise.reject(new Error('cuota')) };
    const api = createReviewApi({
      documentId: () => 'd1',
      getToken: () => 'token',
      onUnauthorized: () => undefined,
      snapshots: { store: full, scope: () => 'ana', onFallback },
    });
    vi.stubGlobal('fetch', routes());
    await expect(api.downloadDocument('d1')).rejects.toBeInstanceOf(
      ApiRequestError,
    );
  });

  it('descargar una tarea guarda sus comentarios', async () => {
    const { api, store } = setup();
    vi.stubGlobal('fetch', routes());
    await api.downloadTask('t1');
    expect(await store.keys()).toEqual(['ana:task:t1:comments']);
  });
});
