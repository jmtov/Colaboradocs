// @vitest-environment happy-dom
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UpdateNotice from './UpdateNotice';

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

function mount(available: () => boolean, apply = vi.fn()) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(() => <UpdateNotice available={available} apply={apply} />, host),
  );
  return apply;
}
const notice = () => document.querySelector('[role="status"]');
const click = (label: string) =>
  (
    [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes(label),
    ) as HTMLElement
  ).click();

describe('UpdateNotice', () => {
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

  it('«Luego» lo oculta sin aplicar', () => {
    const apply = mount(() => true);
    click('Luego');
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
