// @vitest-environment happy-dom

import {
  OverlayProvider,
  ReviewProvider,
  useOverlay,
} from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickOption } from '@/shared/test/pickOption';
import MentionFormSheet, { type MentionResult } from './MentionFormSheet';

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];
const PEOPLE = [
  { name: 'Ana López', municipality: 'La Ceja' },
  { name: 'Luis Gómez', municipality: null },
];

let result: MentionResult | undefined | 'sin resultado';

function Launcher(props: { current?: string; selected?: string }) {
  const overlay = useOverlay();
  return (
    <button
      type="button"
      id="open"
      onClick={async () => {
        result = await overlay.sheet(MentionFormSheet, {
          people: PEOPLE,
          current: props.current,
          selected: props.selected,
        });
      }}
    >
      abrir
    </button>
  );
}

async function open(props: { current?: string; selected?: string } = {}) {
  result = 'sin resultado';
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('[]', { status: 200 })),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider>
            <OverlayProvider>
              <Launcher {...props} />
            </OverlayProvider>
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  (host.querySelector('#open') as HTMLElement).click();
  await wait();
}

const dialog = () =>
  [...document.body.querySelectorAll('dialog[open]')].at(-1) as HTMLElement;
const button = (label: string) =>
  [...dialog().querySelectorAll('button')].find((item) =>
    item.textContent?.trim().startsWith(label),
  ) as HTMLButtonElement;

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('MentionFormSheet', () => {
  it('sin persona: «Insertar» no se deshabilita, dice qué falta y no cierra', async () => {
    await open();
    expect(button('Insertar').disabled).toBe(false);
    button('Insertar').click();
    await wait();
    expect(dialog().textContent).toContain('Elige a la persona.');
    expect(result).toBe('sin resultado');
  });

  it('al elegir a la persona, «Se escribe» parte de su nombre y se resuelve con ambos', async () => {
    await open();
    await pickOption('Persona', 'Luis');
    const input = dialog().querySelector(
      'input[maxlength]',
    ) as HTMLInputElement;
    expect(input.value).toBe('Luis Gómez');
    button('Insertar').click();
    await wait(300);
    expect(result).toEqual({ name: 'Luis Gómez', text: 'Luis Gómez' });
  });

  it('con texto seleccionado, ese es el texto aunque se cambie de persona', async () => {
    await open({ selected: 'la alcaldesa' });
    await pickOption('Persona', 'Ana');
    button('Insertar').click();
    await wait(300);
    expect(result).toEqual({ name: 'Ana López', text: 'la alcaldesa' });
  });

  it('al editar, «Quitar mención» resuelve con remove y cancelar, sin resultado', async () => {
    await open({ current: 'Ana López' });
    expect(dialog().textContent).toContain('Editar la mención');
    button('Quitar mención').click();
    await wait(300);
    expect(result).toEqual({ remove: true });
    document.body.innerHTML = '';
    await open({ current: 'Ana López' });
    button('Cancelar').click();
    await wait(300);
    expect(result).toBeUndefined();
  });
});
