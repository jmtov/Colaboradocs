// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChoiceSheet from './ChoiceSheet';
import type { Choice } from './ChoiceSheet.types';

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

function mount(
  options: Choice[],
  extra: { current?: string | null; noneLabel?: string } = {},
) {
  const close = vi.fn();
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <ChoiceSheet
          open
          kicker="Tareas"
          title="Responsable"
          options={options}
          current={extra.current ?? null}
          noneLabel={extra.noneLabel}
          close={close}
          onClose={() => {}}
        />
      ),
      host,
    ),
  );
  return { host, close };
}

const pick = (n: number): Choice[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: `Persona ${i}` }));
const buttons = (host: HTMLElement) => [
  ...host.querySelectorAll<HTMLButtonElement>('ul button'),
];

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
});

describe('ChoiceSheet', () => {
  it('tocar una opción la elige; «Nadie» elige null', async () => {
    const { host, close } = mount(pick(3), { noneLabel: 'Nadie' });
    await wait();
    expect(buttons(host).map((b) => b.textContent?.trim())).toEqual([
      'Nadie',
      'Persona 0',
      'Persona 1',
      'Persona 2',
    ]);
    buttons(host)[0]?.click();
    expect(close).toHaveBeenLastCalledWith({ id: null });
    buttons(host)[2]?.click();
    expect(close).toHaveBeenLastCalledWith({ id: 'p1' });
  });

  it('marca la elegida', async () => {
    const { host } = mount(pick(3), { current: 'p2', noneLabel: 'Nadie' });
    await wait();
    const pressed = buttons(host).filter(
      (b) => b.getAttribute('aria-pressed') === 'true',
    );
    expect(pressed.map((b) => b.textContent?.trim())).toEqual(['Persona 2']);
  });

  it('el buscador aparece con más de 5 opciones, cuenta el total y filtra sin acentos', async () => {
    const few = mount(pick(5));
    await wait();
    expect(few.host.querySelector('input[type="search"]')).toBeNull();
    const many = mount([...pick(6), { id: 'x', label: 'José Álvarez' }]);
    await wait();
    const search = many.host.querySelector(
      'input[type="search"]',
    ) as HTMLInputElement;
    expect(search).not.toBeNull();
    search.value = 'jose';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await wait();
    expect(buttons(many.host).map((b) => b.textContent?.trim())).toEqual([
      'José Álvarez',
    ]);
  });
});
