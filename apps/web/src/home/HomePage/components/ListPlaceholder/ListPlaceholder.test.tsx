// @vitest-environment happy-dom
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ListPlaceholder from './ListPlaceholder';

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

function mount(failed: () => boolean, onRetry = vi.fn()) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <ListPlaceholder
          failed={failed()}
          subject="los documentos"
          onRetry={onRetry}
        />
      ),
      host,
    ),
  );
  return { host, onRetry };
}

describe('ListPlaceholder', () => {
  it('mientras llega, dibuja tarjetas vacías y avisa que carga', () => {
    const { host } = mount(() => false);
    expect(
      host.querySelector('[role="status"][aria-label="Cargando"]'),
    ).not.toBeNull();
    expect(host.querySelectorAll('li')).toHaveLength(6);
  });

  it('con red, un fallo dice que no se pudo cargar y «Reintentar» vuelve a pedir', () => {
    vi.stubGlobal('navigator', { onLine: true });
    const { host, onRetry } = mount(() => true);
    expect(host.textContent).toContain('No pudimos traer los documentos');
    (host.querySelector('button') as HTMLElement).click();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('sin red, lo dice así', () => {
    vi.stubGlobal('navigator', { onLine: false });
    const { host } = mount(() => true);
    expect(host.textContent).toContain(
      'Verás los documentos cuando vuelva la red',
    );
  });

  it('al volver la red, con la lista caída, la pide sola', () => {
    vi.stubGlobal('navigator', { onLine: false });
    const { onRetry } = mount(() => true);
    window.dispatchEvent(new Event('online'));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('al volver la red, si no había fallo, no pide nada', () => {
    vi.stubGlobal('navigator', { onLine: false });
    const [failed] = createSignal(false);
    const { onRetry } = mount(failed);
    window.dispatchEvent(new Event('online'));
    expect(onRetry).not.toHaveBeenCalled();
  });
});
