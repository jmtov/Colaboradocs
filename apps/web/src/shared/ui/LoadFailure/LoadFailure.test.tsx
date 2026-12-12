// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LoadFailure from './LoadFailure';

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

function mount(online: boolean, compact = false) {
  vi.stubGlobal('navigator', { onLine: online });
  const onRetry = vi.fn();
  const host = document.createElement('div');
  document.body.appendChild(host);
  render(
    () => (
      <LoadFailure subject="las tareas" onRetry={onRetry} compact={compact} />
    ),
    host,
  );
  return { host, onRetry };
}

describe('LoadFailure', () => {
  it('con red: «No se pudo cargar» y «Reintentar» vuelve a pedir', () => {
    const { host, onRetry } = mount(true);
    expect(host.querySelector('h2')?.textContent).toBe('No se pudo cargar');
    expect(host.textContent).toContain('No pudimos traer las tareas');
    (host.querySelector('button') as HTMLElement).click();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('sin red: «Sin conexión» y dice qué volverá', () => {
    const { host } = mount(false);
    expect(host.querySelector('h2')?.textContent).toBe('Sin conexión');
    expect(host.textContent).toContain('Verás las tareas cuando vuelva la red');
  });

  it('al volver la red, vuelve a pedir sola', () => {
    const { onRetry } = mount(false);
    window.dispatchEvent(new Event('online'));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('compacto: mismo mensaje, sin encabezado', () => {
    const { host } = mount(true, true);
    expect(host.querySelector('h2')).toBeNull();
    expect(host.textContent).toContain('No pudimos traer las tareas');
  });
});
