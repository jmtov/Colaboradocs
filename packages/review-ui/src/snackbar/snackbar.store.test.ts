import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSnackbarStore } from './snackbar.store';

const make = () => createRoot(() => createSnackbarStore());

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createSnackbarStore', () => {
  it('muestra un aviso y lo quita solo, antes si es de éxito que si es un error', () => {
    const store = make();
    store.success('Listo');
    store.error('Falló');
    expect(store.items().map((item) => [item.message, item.tone])).toEqual([
      ['Listo', 'success'],
      ['Falló', 'error'],
    ]);
    vi.advanceTimersByTime(4_000);
    expect(store.items().map((item) => item.message)).toEqual(['Falló']);
    vi.advanceTimersByTime(2_000);
    expect(store.items()).toEqual([]);
  });

  it('repetir el mismo aviso renueva su tiempo en vez de duplicarlo', () => {
    const store = make();
    store.show('Hola');
    vi.advanceTimersByTime(3_000);
    store.show('Hola');
    vi.advanceTimersByTime(3_000);
    expect(store.items()).toHaveLength(1);
    vi.advanceTimersByTime(1_000);
    expect(store.items()).toEqual([]);
  });

  it('caben tres; al llegar otro sale el más viejo', () => {
    const store = make();
    for (const text of ['a', 'b', 'c', 'd']) store.show(text);
    expect(store.items().map((item) => item.message)).toEqual(['b', 'c', 'd']);
  });

  it('se puede quitar a mano', () => {
    const store = make();
    store.show('x');
    const id = store.items()[0]?.id ?? -1;
    store.dismiss(id);
    expect(store.items()).toEqual([]);
  });
});
