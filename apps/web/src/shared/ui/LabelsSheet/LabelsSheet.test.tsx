// @vitest-environment happy-dom
import { OverlayProvider, useOverlay } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LabelsSheet from './LabelsSheet';

const admin = { value: true };
const created: { name: string; groupId: string | null }[] = [];
const createdGroups: string[] = [];
const [catalog, setCatalog] = createSignal([
  { id: 'a', name: 'Redes', groupId: null as string | null },
]);
const [groups, setGroups] = createSignal<{ id: string; name: string }[]>([]);

vi.mock('@colaboradocs/review-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@colaboradocs/review-ui')>()),
  useReview: () => ({
    snapshot: () => null,
    session: () => ({ reviewer: { isAdmin: admin.value, isAgent: false } }),
    flash: () => undefined,
    labels: {
      labels: catalog,
      groups,
      create: async (name: string, groupId: string | null) => {
        created.push({ name, groupId });
        setCatalog((list) => [...list, { id: 'n', name, groupId }]);
        return { ok: true };
      },
      createGroup: async (name: string) => {
        createdGroups.push(name);
        setGroups((list) => [...list, { id: 'g', name }]);
        return { ok: true };
      },
    },
  }),
}));

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

async function open() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  let result: string[] | undefined;
  function Launcher() {
    const overlay = useOverlay();
    return (
      <button
        type="button"
        id="open"
        onClick={async () => {
          result = await overlay.sheet(LabelsSheet, {
            kicker: 'Tareas',
            labels: catalog(),
            groups: groups(),
            current: [],
          });
        }}
      >
        abrir
      </button>
    );
  }
  disposers.push(
    render(
      () => (
        <OverlayProvider>
          <Launcher />
        </OverlayProvider>
      ),
      host,
    ),
  );
  host.querySelector<HTMLButtonElement>('#open')?.click();
  await wait(80);
  return () => result;
}

const press = (text: string) =>
  [...document.body.querySelectorAll('button')]
    .filter((item) => item.textContent?.trim().startsWith(text))
    .at(-1)
    ?.click();

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  created.length = 0;
  createdGroups.length = 0;
  admin.value = true;
});

describe('LabelsSheet: crear desde el selector', () => {
  it('un admin crea una etiqueta y queda elegida', async () => {
    const result = await open();
    press('Nueva etiqueta');
    await wait(80);
    const input = [
      ...document.body.querySelectorAll<HTMLInputElement>('dialog[open] input'),
    ].at(-1);
    if (!input) throw new Error('falta el campo del nombre');
    input.value = 'Prensa';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    press('Crear etiqueta');
    await wait(120);
    expect(created).toEqual([{ name: 'Prensa', groupId: null }]);
    const names = [...document.body.querySelectorAll('label')].map((item) =>
      item.textContent?.trim(),
    );
    expect(names).toContain('Prensa');
    expect(
      [...document.body.querySelectorAll('label')]
        .find((item) => item.textContent?.trim() === 'Prensa')
        ?.querySelector('input')?.checked,
    ).toBe(true);
    press('Guardar');
    await wait(80);
    expect(result()).toEqual(['n']);
  });

  it('un admin crea un grupo desde el selector', async () => {
    await open();
    press('Nuevo grupo');
    await wait(80);
    const input = [
      ...document.body.querySelectorAll<HTMLInputElement>('dialog[open] input'),
    ].at(-1);
    if (!input) throw new Error('falta el campo del nombre');
    input.value = 'Territorio';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    press('Crear grupo');
    await wait(120);
    expect(createdGroups).toEqual(['Territorio']);
  });

  it('quien no administra etiquetas no ve los botones de crear', async () => {
    admin.value = false;
    await open();
    expect(document.body.textContent).not.toContain('Nueva etiqueta');
    expect(document.body.textContent).not.toContain('Nuevo grupo');
  });
});
