import {
  createMemorySnapshotStore,
  type SnapshotStore,
} from '@enrique/offline-kit/cache';
import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../api/review.api';
import { createDownloadsStore } from './createDownloadsStore';

const IMG_A = '/api/images/aaaaaaaa-0001';
const IMG_B = '/api/images/bbbbbbbb-0002';

/** Un API de mentira que, como el real, deja sus copias en el almacén. */
function setup(scope: { current: string | null } = { current: 'ana' }) {
  const memory = createMemorySnapshotStore({ now: () => 7000 });
  const images: Record<string, string[]> = {
    d1: [IMG_A, IMG_B],
    d2: [IMG_B],
  };
  const api = {
    downloadDocument: vi.fn(async (id: string) => {
      const keys = [
        `doc:${id}:content`,
        `doc:${id}:review`,
        `doc:${id}:tasks`,
        ...(images[id] ?? []).map((src) => `image:${src}`),
      ];
      for (const key of keys) await memory.put(`ana:${key}`, key);
      return { images: images[id] ?? [] };
    }),
    downloadTask: vi.fn(async (id: string) => {
      await memory.put(`ana:task:${id}:comments`, []);
    }),
  };
  const build = (store: SnapshotStore = memory) =>
    createRoot(() =>
      createDownloadsStore({ api, store, scope: () => scope.current }),
    );
  return { api, memory, build, scope };
}

describe('createDownloadsStore', () => {
  it('descargar un documento lo anota con su título y la hora', async () => {
    const { build } = setup();
    const downloads = build();
    expect(downloads.has('document', 'd1')).toBe(false);
    expect(
      await downloads.download('document', 'd1', { title: 'Acta' }),
    ).toEqual({ ok: true });
    expect(downloads.has('document', 'd1')).toBe(true);
    expect(downloads.savedAt('document', 'd1')).toBe(7000);
    expect(downloads.entries()[0]).toMatchObject({
      id: 'd1',
      title: 'Acta',
      images: [IMG_A, IMG_B],
    });
  });

  it('un documento y una tarea con el mismo id no se confunden', async () => {
    const { build } = setup();
    const downloads = build();
    await downloads.download('task', 'x', { title: 'Tarea' });
    expect(downloads.has('task', 'x')).toBe(true);
    expect(downloads.has('document', 'x')).toBe(false);
  });

  it('si la descarga falla no queda anotada y dice por qué', async () => {
    const { build, api } = setup();
    api.downloadDocument.mockRejectedValueOnce(
      new ApiRequestError('network', 0),
    );
    const downloads = build();
    const result = await downloads.download('document', 'd1', { title: 'A' });
    expect(result.ok).toBe(false);
    expect(downloads.has('document', 'd1')).toBe(false);
    expect(downloads.busy('document', 'd1')).toBe(false);
  });

  it('marca «ocupado» mientras descarga', async () => {
    const { build, api } = setup();
    let release: () => void = () => undefined;
    api.downloadDocument.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ images: [] });
        }),
    );
    const downloads = build();
    const pending = downloads.download('document', 'd1', { title: 'A' });
    expect(downloads.busy('document', 'd1')).toBe(true);
    release();
    await pending;
    expect(downloads.busy('document', 'd1')).toBe(false);
  });

  it('quitar borra el documento, su marca y sus imágenes', async () => {
    const { build, memory } = setup();
    const downloads = build();
    await downloads.download('document', 'd1', { title: 'A' });
    await downloads.remove('document', 'd1');
    expect(downloads.has('document', 'd1')).toBe(false);
    expect(await memory.keys()).toEqual([]);
  });

  it('quitar uno no borra la imagen que otro documento descargado usa', async () => {
    const { build, memory } = setup();
    const downloads = build();
    await downloads.download('document', 'd1', { title: 'A' });
    await downloads.download('document', 'd2', { title: 'B' });
    await downloads.remove('document', 'd1');
    const keys = await memory.keys();
    expect(keys).toContain(`ana:image:${IMG_B}`);
    expect(keys).not.toContain(`ana:image:${IMG_A}`);
    expect(keys).toContain('ana:doc:d2:content');
    expect(keys).not.toContain('ana:doc:d1:content');
  });

  it('load recupera lo descargado en una sesión anterior', async () => {
    const { build, memory } = setup();
    await build().download('document', 'd1', { title: 'A' });
    const fresh = build(memory);
    expect(fresh.has('document', 'd1')).toBe(false);
    await fresh.load();
    expect(fresh.has('document', 'd1')).toBe(true);
    expect(fresh.savedAt('document', 'd1')).toBe(7000);
  });

  it('load no mezcla lo de otra persona', async () => {
    const { build, memory } = setup();
    await memory.put('luis:download:document:d9', {
      kind: 'document',
      id: 'd9',
      title: 'De Luis',
      images: [],
    });
    const downloads = build();
    await downloads.load();
    expect(downloads.entries()).toEqual([]);
  });

  it('si el almacén no guarda la marca, no la da por hecha', async () => {
    const { build, memory } = setup();
    const broken: SnapshotStore = {
      ...memory,
      put: async (key, value) => {
        if (key.includes('download:')) throw new Error('cuota');
        await memory.put(key, value);
      },
    };
    const downloads = build(broken);
    const result = await downloads.download('document', 'd1', { title: 'A' });
    expect(result.ok).toBe(false);
    expect(downloads.has('document', 'd1')).toBe(false);
  });

  it('reset olvida lo mostrado sin tocar el almacén', async () => {
    const { build, memory } = setup();
    const downloads = build();
    await downloads.download('document', 'd1', { title: 'A' });
    downloads.reset();
    expect(downloads.entries()).toEqual([]);
    expect((await memory.keys()).length).toBeGreaterThan(0);
  });
});
