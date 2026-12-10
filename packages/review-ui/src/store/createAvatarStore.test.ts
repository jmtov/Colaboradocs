// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewApi } from '../api/review.api';
import { createAvatarStore } from './createAvatarStore';

const IMAGE = new Blob(['x'], { type: 'image/webp' });

function fakeApi(overrides: Record<string, unknown> = {}) {
  return {
    fetchMyAvatar: vi.fn(async () => IMAGE),
    putMyAvatar: vi.fn(async () => undefined),
    deleteMyAvatar: vi.fn(async () => undefined),
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubUrls() {
  let count = 0;
  const revoked: string[] = [];
  vi.stubGlobal('URL', {
    createObjectURL: () => `blob:${++count}`,
    revokeObjectURL: (url: string) => revoked.push(url),
  });
  return revoked;
}

describe('createAvatarStore', () => {
  it('la pide una sola vez y sin imagen queda en null', async () => {
    stubUrls();
    const api = fakeApi();
    const store = createAvatarStore(api as unknown as ReviewApi);
    await store.load();
    await store.load();
    expect(api.fetchMyAvatar).toHaveBeenCalledTimes(1);
    expect(store.url()).toBe('blob:1');

    const none = createAvatarStore(
      fakeApi({
        fetchMyAvatar: vi.fn(async () => null),
      }) as unknown as ReviewApi,
    );
    await none.load();
    expect(none.url()).toBeNull();
  });

  it('si falla la carga, lo intenta de nuevo la próxima vez', async () => {
    stubUrls();
    const fetchMyAvatar = vi
      .fn()
      .mockRejectedValueOnce(new Error('red'))
      .mockResolvedValueOnce(IMAGE);
    const store = createAvatarStore(
      fakeApi({ fetchMyAvatar }) as unknown as ReviewApi,
    );
    await store.load();
    expect(store.url()).toBeNull();
    await store.load();
    expect(store.url()).toBe('blob:1');
  });

  it('subir muestra la nueva y suelta la anterior; quitar la deja en null', async () => {
    const revoked = stubUrls();
    const api = fakeApi();
    const store = createAvatarStore(api as unknown as ReviewApi);
    await store.load();
    expect((await store.save(IMAGE)).ok).toBe(true);
    expect(api.putMyAvatar).toHaveBeenCalledWith(IMAGE);
    expect(store.url()).toBe('blob:2');
    expect(revoked).toEqual(['blob:1']);
    expect((await store.remove()).ok).toBe(true);
    expect(store.url()).toBeNull();
    expect(revoked).toEqual(['blob:1', 'blob:2']);
  });

  it('si falla subir o quitar, devuelve el motivo y deja la imagen como estaba', async () => {
    stubUrls();
    const down = vi.fn(async () => {
      throw new Error('red');
    });
    const store = createAvatarStore(
      fakeApi({
        putMyAvatar: down,
        deleteMyAvatar: down,
      }) as unknown as ReviewApi,
    );
    await store.load();
    expect((await store.save(IMAGE)).ok).toBe(false);
    expect((await store.remove()).ok).toBe(false);
    expect(store.url()).toBe('blob:1');
  });

  it('clear la suelta y permite volver a pedirla', async () => {
    const revoked = stubUrls();
    const api = fakeApi();
    const store = createAvatarStore(api as unknown as ReviewApi);
    await store.load();
    store.clear();
    expect(store.url()).toBeNull();
    expect(revoked).toEqual(['blob:1']);
    await store.load();
    expect(api.fetchMyAvatar).toHaveBeenCalledTimes(2);
  });
});
