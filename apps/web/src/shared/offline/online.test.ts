// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useOnline } from './online';

type Accessor = () => boolean;

const disposes: Array<() => void> = [];

/** Crea un root con `navigator.onLine` fijado y devuelve el accessor y su dispose. */
function montar(onLine: boolean): { online: Accessor; dispose: () => void } {
  vi.stubGlobal('navigator', { onLine });
  let online: Accessor | undefined;
  let dispose: (() => void) | undefined;
  createRoot((d) => {
    dispose = d;
    online = useOnline();
  });
  if (!online || !dispose) throw new Error('createRoot no ejecutó su función');
  disposes.push(dispose);
  return { online, dispose };
}

/** Devuelve la función que se pasó a `addEventListener` para ese tipo; lanza si no hubo. */
function listenerDe(
  spy: { mock: { calls: unknown[][] } },
  tipo: string,
): unknown {
  const llamada = spy.mock.calls.find((args) => args[0] === tipo);
  if (!llamada) throw new Error(`no hubo addEventListener('${tipo}')`);
  return llamada[1];
}

afterEach(() => {
  for (const dispose of disposes.splice(0)) dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useOnline', () => {
  it('arranca con lo que diga navigator.onLine', () => {
    const conRed = montar(true);
    expect(conRed.online()).toBe(true);
    conRed.dispose();

    const sinRed = montar(false);
    expect(sinRed.online()).toBe(false);
    sinRed.dispose();
  });

  it('el evento offline lo pone en false y online lo vuelve a true', () => {
    const { online } = montar(true);
    expect(online()).toBe(true);

    window.dispatchEvent(new Event('offline'));
    expect(online()).toBe(false);

    window.dispatchEvent(new Event('online'));
    expect(online()).toBe(true);
  });

  it('al liberar el root quita sus dos listeners', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');

    const { dispose } = montar(true);
    const onFn = listenerDe(add, 'online');
    const offFn = listenerDe(add, 'offline');

    dispose();

    expect(remove).toHaveBeenCalledWith('online', onFn);
    expect(remove).toHaveBeenCalledWith('offline', offFn);
  });

  it('tras liberar el root, los eventos ya no lo cambian', () => {
    const { online, dispose } = montar(true);
    expect(online()).toBe(true);

    dispose();
    window.dispatchEvent(new Event('offline'));

    expect(online()).toBe(true);
  });
});
