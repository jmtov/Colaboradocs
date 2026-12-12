// @vitest-environment happy-dom
import { createSignal, Show } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import OfflineNotice from './OfflineNotice';
import { useHideOfflineNotice } from './OfflineNotice.hooks';

vi.mock('@colaboradocs/review-ui', () => ({
  useReview: () => ({ copySavedAt: () => null }),
}));

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

function mount(savedAt: () => number | null) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <OfflineNotice savedAt={savedAt} />, host));
}
const notice = () => document.querySelector('[role="status"]');

describe('OfflineNotice', () => {
  it('si todo viene del servidor no muestra nada', () => {
    mount(() => null);
    expect(notice()).toBeNull();
  });

  it('con una copia avisa y dice de cuándo es', () => {
    mount(() => new Date(2026, 11, 10, 15, 30).getTime());
    expect(notice()?.textContent).toContain(
      'Sin conexión, mostrando la copia del',
    );
    expect(notice()?.textContent).toContain('2026');
  });

  it('desaparece al volver a leer del servidor', () => {
    const [savedAt, setSavedAt] = createSignal<number | null>(Date.now());
    mount(savedAt);
    expect(notice()).not.toBeNull();
    setSavedAt(null);
    expect(notice()).toBeNull();
  });

  it('se calla mientras una pantalla que no cargó lo pide, y vuelve al salir', () => {
    const [failed, setFailed] = createSignal(true);
    function Failure() {
      useHideOfflineNotice();
      return null;
    }
    const host = document.createElement('div');
    document.body.appendChild(host);
    disposers.push(
      render(
        () => (
          <>
            <OfflineNotice savedAt={() => Date.now()} />
            <Show when={failed()}>
              <Failure />
            </Show>
          </>
        ),
        host,
      ),
    );
    expect(notice()).toBeNull();
    setFailed(false);
    expect(notice()).not.toBeNull();
  });
});
