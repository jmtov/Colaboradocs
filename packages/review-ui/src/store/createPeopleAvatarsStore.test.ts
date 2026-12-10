// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewApi } from '../api/review.api';
import { createPeopleAvatarsStore } from './createPeopleAvatarsStore';

const IMAGE = new Blob(['x'], { type: 'image/webp' });
const wait = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(
  fetchPersonAvatar = vi.fn(async (): Promise<Blob | null> => IMAGE),
) {
  let count = 0;
  const revoked: string[] = [];
  vi.stubGlobal('URL', {
    createObjectURL: () => `blob:${++count}`,
    revokeObjectURL: (url: string) => revoked.push(url),
  });
  const store = createRoot(() =>
    createPeopleAvatarsStore({ fetchPersonAvatar } as unknown as ReviewApi),
  );
  return { store, fetchPersonAvatar, revoked };
}

afterEach(() => vi.unstubAllGlobals());

describe('createPeopleAvatarsStore', () => {
  it('sin versión (no tiene imagen) o sin persona no pide nada', async () => {
    const { store, fetchPersonAvatar } = setup();
    expect(store.urlFor('p1', null)).toBeNull();
    expect(store.urlFor(null, '2026-12-01')).toBeNull();
    await wait();
    expect(fetchPersonAvatar).not.toHaveBeenCalled();
  });

  it('la pide una sola vez por versión y la entrega al llegar', async () => {
    const { store, fetchPersonAvatar } = setup();
    expect(store.urlFor('p1', 'v1')).toBeNull();
    store.urlFor('p1', 'v1');
    await wait();
    expect(store.urlFor('p1', 'v1')).toBe('blob:1');
    expect(fetchPersonAvatar).toHaveBeenCalledTimes(1);
  });

  it('otra versión se vuelve a pedir y suelta la anterior', async () => {
    const { store, fetchPersonAvatar, revoked } = setup();
    store.urlFor('p1', 'v1');
    await wait();
    store.urlFor('p1', 'v2');
    await wait();
    expect(fetchPersonAvatar).toHaveBeenCalledTimes(2);
    expect(store.urlFor('p1', 'v2')).toBe('blob:2');
    expect(store.urlFor('p1', 'v1')).toBeNull();
    expect(revoked).toEqual(['blob:1']);
  });

  it('si falla, se queda sin imagen y la próxima lectura reintenta; clear suelta todo', async () => {
    const fail = vi
      .fn()
      .mockRejectedValueOnce(new Error('red'))
      .mockResolvedValue(IMAGE);
    const { store, revoked } = setup(fail);
    store.urlFor('p1', 'v1');
    await wait();
    expect(store.urlFor('p1', 'v1')).toBeNull();
    await wait();
    expect(store.urlFor('p1', 'v1')).toBe('blob:1');
    store.clear();
    expect(revoked).toEqual(['blob:1']);
    expect(store.urlFor('p1', 'v1')).toBeNull();
  });
});
