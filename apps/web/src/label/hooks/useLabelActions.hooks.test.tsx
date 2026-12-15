// @vitest-environment happy-dom

import {
  OverlayProvider,
  ReviewProvider,
  useReview,
} from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLabelActions } from './useLabelActions.hooks';

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const wait = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];
const ADMIN = { id: 'r1', name: 'Ana', isAdmin: true, municipality: null };
const PERSON = { id: 'r2', name: 'Luis', isAdmin: false, municipality: null };

let actions!: ReturnType<typeof useLabelActions>;
let writes: { method: string; url: string; body?: string }[] = [];

function Probe() {
  actions = useLabelActions();
  // El catálogo lo carga quien muestra etiquetas; aquí, la prueba.
  void useReview().labels.load();
  return null;
}

async function mount(reviewer = ADMIN) {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer }),
  );
  writes = [];
  const labels = [{ id: 'l1', name: 'Una', groupId: null }];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method !== 'GET') {
        writes.push({ method, url, body: init?.body as string | undefined });
        return new Response('{}');
      }
      if (url.endsWith('/labels')) return new Response(JSON.stringify(labels));
      if (url.endsWith('/label-groups')) return new Response('[]');
      return new Response('[]');
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider>
            <OverlayProvider>
              <Probe />
            </OverlayProvider>
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  await wait(150);
}

const dialog = () =>
  [...document.body.querySelectorAll('dialog[open]')].at(-1) as HTMLElement;
const press = (label: string) =>
  [...dialog().querySelectorAll('button')]
    .find((item) => item.textContent?.trim().startsWith(label))
    ?.click();

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('useLabelActions', () => {
  it('solo quien administra etiquetas puede gestionarlas', async () => {
    await mount(PERSON);
    expect(actions.canManage()).toBe(false);
    document.body.innerHTML = '';
    await mount(ADMIN);
    expect(actions.canManage()).toBe(true);
  });

  it('editar sin cambiar nada guarda sin llamar al servidor', async () => {
    await mount();
    const done = actions.editLabel('l1');
    await wait();
    press('Guardar');
    await wait(300);
    expect(writes).toEqual([]);
    expect((await done)?.id).toBe('l1');
  });

  it('renombrar envía solo el nombre, no el grupo', async () => {
    await mount();
    void actions.editLabel('l1');
    await wait();
    const input = dialog().querySelector('input') as HTMLInputElement;
    input.value = 'Otra';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    press('Guardar');
    await wait(300);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.method).toBe('PATCH');
    expect(JSON.parse(writes[0]?.body ?? '{}')).toEqual({ name: 'Otra' });
  });

  it('borrar pide confirmar: cancelar no toca nada y confirmar borra', async () => {
    await mount();
    const cancelled = actions.removeLabel('l1');
    await wait();
    press('Cancelar');
    expect(await cancelled).toBe(false);
    expect(writes).toEqual([]);
    const confirmed = actions.removeLabel('l1');
    await wait(300);
    press('Eliminar');
    expect(await confirmed).toBe(true);
    expect(writes.map((item) => item.method)).toEqual(['DELETE']);
  });

  it('una etiqueta que no existe no abre nada', async () => {
    await mount();
    expect(await actions.editLabel('nada')).toBeUndefined();
    expect(await actions.removeLabel('nada')).toBe(false);
    expect(document.querySelector('dialog[open]')).toBeNull();
  });
});
