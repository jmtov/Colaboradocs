// @vitest-environment happy-dom

import {
  OverlayProvider,
  type PersonSheetProps,
  ReviewProvider,
  useOverlay,
} from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PersonFormSheet from './PersonFormSheet';

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

let result: unknown;
let saved: unknown;
let outcome: { ok: boolean; message?: string } = { ok: true };

const person = {
  id: 'p1',
  name: 'Ana',
  municipality: 'La Ceja',
  isAdmin: false,
  devices: 0,
  maxDevices: 3,
  avatarAt: null,
  locked: false,
};

function Launcher(props: { municipality: string | null; create?: boolean }) {
  const overlay = useOverlay();
  return (
    <button
      type="button"
      id="open"
      onClick={async () => {
        result = await overlay.sheet(PersonFormSheet, {
          person: props.create
            ? undefined
            : { ...person, municipality: props.municipality },
          roleLabel: 'Municipio',
          onSave: async (value: Parameters<PersonSheetProps['onSave']>[0]) => {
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

async function open(municipality: string | null = 'La Ceja', create = false) {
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
              <Launcher municipality={municipality} create={create} />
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
const inputs = () => [...dialog().querySelectorAll('input')];
const submit = () =>
  [...dialog().querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === 'Guardar',
  ) as HTMLButtonElement;
const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('PersonFormSheet: agregar', () => {
  it('es el mismo formulario, vacío y con Administrador', async () => {
    await open(null, true);
    expect(dialog().textContent).toContain('Agregar persona');
    expect(inputs().map((i) => i.type)).toEqual(['text', 'text', 'checkbox']);
    expect(dialog().textContent).toContain('Administrador');
    expect(dialog().textContent).not.toContain('PIN');
  });

  it('guarda con isAdmin y cierra con true', async () => {
    await open(null, true);
    type(inputs()[0] as HTMLInputElement, 'Luis');
    type(inputs()[1] as HTMLInputElement, 'Guarne');
    (inputs()[2] as HTMLInputElement).click();
    [...dialog().querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Agregar')
      ?.click();
    await wait(300);
    expect(saved).toEqual({
      name: 'Luis',
      municipality: 'Guarne',
      isAdmin: true,
    });
    expect(result).toBe(true);
  });
});

describe('PersonFormSheet: editar', () => {
  it('ofrece Administrador con el valor de hoy y lo manda solo si cambió', async () => {
    await open();
    expect(inputs().map((i) => i.type)).toEqual(['text', 'text', 'checkbox']);
    expect(dialog().textContent).toContain('Administrador');
    expect((inputs()[2] as HTMLInputElement).checked).toBe(false);
    (inputs()[2] as HTMLInputElement).click();
    submit().click();
    await wait(300);
    expect(saved).toEqual({
      name: 'Ana',
      municipality: 'La Ceja',
      isAdmin: true,
    });
  });
});

describe('PersonFormSheet', () => {
  it('arranca con lo que tiene la persona y el rol con su nombre', async () => {
    await open();
    expect(dialog().textContent).toContain('Editar a Ana');
    expect(dialog().textContent).toContain('Municipio');
    expect(
      inputs()
        .filter((i) => i.type === 'text')
        .map((i) => i.value),
    ).toEqual(['Ana', 'La Ceja']);
  });

  it('guarda nombre y rol limpios y cierra con true', async () => {
    await open();
    type(inputs()[0] as HTMLInputElement, '  Ana   María ');
    type(inputs()[1] as HTMLInputElement, 'Rionegro');
    submit().click();
    await wait(300);
    expect(saved).toEqual({ name: 'Ana María', municipality: 'Rionegro' });
    expect(result).toBe(true);
  });

  it('sin nombre o sin rol: el botón no se deshabilita, marca los campos y no guarda', async () => {
    await open(null);
    type(inputs()[0] as HTMLInputElement, '');
    expect(submit().disabled).toBe(false);
    submit().click();
    await wait();
    expect(saved).toBeUndefined();
    const invalid = [...dialog().querySelectorAll('[data-invalid]')].map(
      (el) => el.textContent,
    );
    expect(invalid.join(' ')).toContain('Escribe el nombre.');
    expect(invalid.join(' ')).toContain('Escribe municipio.');
    expect(result).toBe('sin resultado');
  });

  it('si guardar falla, muestra el motivo y sigue abierta', async () => {
    await open();
    outcome = { ok: false, message: 'Ya hay alguien con ese nombre.' };
    type(inputs()[0] as HTMLInputElement, 'Luis');
    submit().click();
    await wait();
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(
      'Ya hay alguien',
    );
    expect(result).toBe('sin resultado');
    expect((inputs()[0] as HTMLInputElement).value).toBe('Luis');
  });
});
