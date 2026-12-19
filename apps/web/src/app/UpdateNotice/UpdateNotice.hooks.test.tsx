// @vitest-environment happy-dom
import { OverlayProvider } from '@enrique/ui';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUpdateNotice } from './UpdateNotice.hooks';

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

function Watcher(props: { available: () => boolean; apply: () => void }) {
  useUpdateNotice(props.available, props.apply);
  return null;
}
function mount(available: () => boolean, apply = vi.fn()) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <OverlayProvider>
          <Watcher available={available} apply={apply} />
        </OverlayProvider>
      ),
      host,
    ),
  );
  return apply;
}
const notice = () => document.querySelector('[role="status"]');
const click = (label: string) =>
  (
    document.querySelector(`button[aria-label="${label}"]`) as HTMLElement
  ).click();

describe('useUpdateNotice', () => {
  it('sin versión nueva no muestra nada', () => {
    mount(() => false);
    expect(notice()).toBeNull();
  });

  it('con versión nueva avisa, y «Actualizar» aplica', () => {
    const apply = mount(() => true);
    expect(notice()?.textContent).toContain('Hay una versión nueva');
    click('Actualizar');
    expect(apply).toHaveBeenCalledOnce();
  });

  it('cerrarlo no aplica y no vuelve a salir', async () => {
    const [update, setUpdate] = createSignal(true);
    const apply = mount(update);
    click('Cerrar');
    setUpdate(false);
    setUpdate(true);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(notice()).toBeNull();
    expect(apply).not.toHaveBeenCalled();
  });

  it('aparece cuando llega la versión nueva', () => {
    const [update, setUpdate] = createSignal(false);
    mount(update);
    expect(notice()).toBeNull();
    setUpdate(true);
    expect(notice()).not.toBeNull();
  });
});
