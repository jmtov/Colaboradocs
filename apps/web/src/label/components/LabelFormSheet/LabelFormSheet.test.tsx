// @vitest-environment happy-dom

import {
  OverlayProvider,
  ReviewProvider,
  useOverlay,
} from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LabelFormValue } from '../../label.utils';
import LabelFormSheet from './LabelFormSheet';

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

let result: unknown;
let saved: LabelFormValue | undefined;
let outcome: { ok: boolean; message?: string } = { ok: true };

function Launcher() {
  const overlay = useOverlay();
  return (
    <button
      type="button"
      id="open"
      onClick={async () => {
        result = await overlay.sheet(LabelFormSheet, {
          onSave: async (value: LabelFormValue) => {
            saved = value;
            return outcome;
          },
        });
      }}
    >
      abrir
    </button>
  );
}

async function open() {
  result = 'sin resultado';
  saved = undefined;
  outcome = { ok: true };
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
              <Launcher />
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
const submit = () =>
  [...dialog().querySelectorAll('button')].find((b) =>
    b.textContent?.trim().startsWith('Crear etiqueta'),
  ) as HTMLButtonElement;
const type = (value: string) => {
  const input = dialog().querySelector('input') as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('LabelFormSheet', () => {
  it('sin nombre: el botón no está deshabilitado, marca el campo y dice qué falta', async () => {
    await open();
    expect(submit().disabled).toBe(false);
    submit().click();
    await wait();
    expect(saved).toBeUndefined();
    expect(dialog().querySelector('[data-invalid]')?.textContent).toContain(
      'Escribe el nombre de la etiqueta.',
    );
    expect(result).toBe('sin resultado');
  });

  it('con nombre guarda (sin grupo) y cierra con true', async () => {
    await open();
    type('  Comunicaciones ');
    submit().click();
    await wait(300);
    expect(saved).toEqual({
      name: 'Comunicaciones',
      groupId: null,
      description: '',
      icon: null,
      color: null,
      assignments: {},
    });
    expect(result).toBe(true);
  });

  it('si guardar falla, muestra el motivo, sigue abierta y conserva lo escrito', async () => {
    await open();
    outcome = { ok: false, message: 'Ya existe una etiqueta con ese nombre.' };
    type('Repetida');
    submit().click();
    await wait();
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(
      'Ya existe',
    );
    expect(result).toBe('sin resultado');
    expect((dialog().querySelector('input') as HTMLInputElement).value).toBe(
      'Repetida',
    );
  });
});
