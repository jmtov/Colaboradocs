// @vitest-environment happy-dom

import {
  itemLabel,
  menuItem,
  menuItems,
  menuTriggers,
  openMenu,
} from '@colaboradocs/review-ui/test/openMenus';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';
import { visibleText } from '@/shared/test/pickOption';

const admin = {
  id: 'r1',
  name: 'Ana',
  isAdmin: true,
  isAgent: false,
  municipality: null,
};

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

type Role = { id: string; name: string; permissions: string[] };
type Call = { method: string; url: string; body: unknown };

function fakeApi(initial: Role[], withLabel = false) {
  const calls: Call[] = [];
  let roles = [...initial];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      if (method !== 'GET') {
        calls.push({
          method,
          url,
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
        });
      }
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/documents') return json([]);
      if (url === '/api/tasks') return json([]);
      if (url === '/api/labels') {
        return json(
          withLabel
            ? [{ id: 'l1', name: 'Salud', groupId: null, description: null }]
            : [],
        );
      }
      if (url === '/api/tasks/people') {
        return json([
          { id: 'p1', name: 'Marta', municipality: null, avatarAt: null },
        ]);
      }
      if (url === '/api/labels/l1' && method === 'GET') {
        return json({
          id: 'l1',
          name: 'Salud',
          groupId: null,
          description: null,
          assignments: [],
          canEdit: true,
          canAssign: true,
        });
      }
      if (url === '/api/labels/l1/assignments' && method === 'PUT') {
        return json([]);
      }
      if (url === '/api/labels/l1' && method === 'PATCH') {
        return json({
          id: 'l1',
          name: 'Salud',
          groupId: null,
          description: 'x',
        });
      }
      if (url === '/api/label-groups') return json([]);
      if (url === '/api/label-roles') return json(roles);
      if (url === '/api/admin/label-roles' && method === 'POST') {
        const body = JSON.parse(String(init?.body));
        const created = { id: 'nuevo', ...body };
        roles = [...roles, created];
        return json(created, 201);
      }
      if (url.startsWith('/api/admin/label-roles/') && method === 'PATCH') {
        const id = url.split('/').at(-1);
        const change = JSON.parse(String(init?.body));
        roles = roles.map((role) =>
          role.id === id ? { ...role, ...change } : role,
        );
        return json(roles.find((role) => role.id === id));
      }
      if (url.startsWith('/api/admin/label-roles/') && method === 'DELETE') {
        roles = roles.filter((role) => role.id !== url.split('/').at(-1));
        return new Response(null, { status: 204 });
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
  return calls;
}

function mount() {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: admin }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  return host;
}

const buttons = (text: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].filter((item) =>
    item.textContent?.trim().startsWith(text),
  );

beforeEach(() => {
  localStorage.setItem('review:howto-dismissed', '1');
  window.history.replaceState(null, '', '/configuracion/etiquetas');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

/** La opción de ese nombre en el último menú que la tiene. */
function lastMenuItem(label: string, host: HTMLElement) {
  for (const trigger of menuTriggers(host).reverse()) {
    const found = menuItems(openMenu(trigger)).find(
      (item) => itemLabel(item) === label,
    );
    if (found) return found;
  }
}

/** El «Eliminar» de la confirmación abierta (no el del menú que aún está saliendo). */
const confirmButton = () =>
  buttons('Eliminar')
    .filter((item) => !item.closest('[data-part="menu"]'))
    .at(-1);

describe('Configuración: roles de etiqueta', () => {
  it('lista los roles con lo que pueden hacer', async () => {
    fakeApi([
      { id: 'r1', name: 'Responsable', permissions: ['label:edit'] },
      { id: 'r2', name: 'Observa', permissions: [] },
    ]);
    const host = mount();
    await wait(300);
    expect(host.textContent).toContain('Roles de etiqueta');
    expect(host.textContent).toContain('Responsable');
    expect(host.textContent).toContain('Editar la descripción');
    expect(host.textContent).toContain('Solo figura');
  });

  it('sin roles lo dice, y crear uno manda su nombre y permisos', async () => {
    const calls = fakeApi([]);
    const host = mount();
    await wait(300);
    expect(host.textContent).toContain('Todavía no hay roles');
    buttons('Nuevo rol', host)[0]?.click();
    await wait(300);
    const input =
      document.body.querySelector<HTMLInputElement>('dialog[open] input');
    if (!input) throw new Error('falta el campo de la hoja');
    input.value = '  Coordinación ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(20);
    buttons('Crear rol').at(-1)?.click();
    await wait(300);
    expect(calls).toEqual([
      {
        method: 'POST',
        url: '/api/admin/label-roles',
        body: { name: 'Coordinación', permissions: [] },
      },
    ]);
    expect(host.textContent).toContain('Coordinación');
  });

  it('renombrar manda solo el nombre', async () => {
    const calls = fakeApi([
      { id: 'r1', name: 'Vieja', permissions: ['label:edit'] },
    ]);
    const host = mount();
    await wait(300);
    lastMenuItem('Editar', host)?.click();
    await wait(300);
    const input =
      document.body.querySelector<HTMLInputElement>('dialog[open] input');
    expect(input?.value).toBe('Vieja');
    if (!input) throw new Error('falta el campo de la hoja');
    input.value = 'Nueva';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(20);
    buttons('Guardar').at(-1)?.click();
    await wait(300);
    expect(calls).toEqual([
      {
        method: 'PATCH',
        url: '/api/admin/label-roles/r1',
        body: { name: 'Nueva' },
      },
    ]);
  });

  it('eliminar pide confirmar y quita el rol', async () => {
    const calls = fakeApi([{ id: 'r1', name: 'Apoyo', permissions: [] }]);
    const host = mount();
    await wait(300);
    lastMenuItem('Eliminar', host)?.click();
    await wait(300);
    expect(calls).toEqual([]);
    confirmButton()?.click();
    await wait(300);
    expect(calls).toEqual([
      { method: 'DELETE', url: '/api/admin/label-roles/r1', body: undefined },
    ]);
    expect(host.textContent).toContain('Todavía no hay roles');
  });

  it('«Editar» de una etiqueta trae también descripción y responsables, y guarda solo lo que cambió', async () => {
    const calls = fakeApi(
      [{ id: 'r1', name: 'Responsable', permissions: ['label:edit'] }],
      true,
    );
    // Las etiquetas se editan desde la home.
    window.history.replaceState(null, '', '/etiquetas');
    window.dispatchEvent(new PopStateEvent('popstate'));
    const host = mount();
    await wait(300);
    expect(menuItem('Descripción', host)).toBeUndefined();
    expect(menuItem('Responsables', host)).toBeUndefined();
    menuItem('Editar', host)?.click();
    await wait(400);
    const sheet = document.querySelector('dialog[open]');
    const area = sheet?.querySelector<HTMLTextAreaElement>('textarea');
    if (!area) throw new Error('falta la descripción en el drawer');
    area.value = ' Texto nuevo ';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    const rows = [
      ...(sheet?.querySelectorAll<HTMLButtonElement>(
        'button[aria-haspopup="dialog"]',
      ) ?? []),
    ];
    // La fila del rol es la última: antes van Grupo y su selector.
    const row = rows.at(-1);
    if (!row) throw new Error('falta la fila del rol en el drawer');
    row.click();
    await wait(250);
    const options = [...document.querySelectorAll('dialog[open]')].at(-1);
    const marta = [
      ...(options?.querySelectorAll<HTMLElement>('label, button, li') ?? []),
    ].find((item) => visibleText(item).startsWith('Marta'));
    if (!marta) throw new Error('falta Marta en la hoja de selección');
    marta.click();
    await wait(100);
    buttons('Aplicar').at(-1)?.click();
    await wait(250);
    buttons('Guardar').at(-1)?.click();
    await wait(400);
    expect(calls).toEqual([
      {
        method: 'PATCH',
        url: '/api/labels/l1',
        body: { description: 'Texto nuevo' },
      },
      {
        method: 'PUT',
        url: '/api/labels/l1/assignments',
        body: { assignments: [{ roleId: 'r1', personId: 'p1' }] },
      },
    ]);
  });

  it('sin roles, el drawer de la etiqueta no trae responsables', async () => {
    fakeApi([], true);
    // Las etiquetas se editan desde la home.
    window.history.replaceState(null, '', '/etiquetas');
    window.dispatchEvent(new PopStateEvent('popstate'));
    const host = mount();
    await wait(300);
    menuItem('Editar', host)?.click();
    await wait(400);
    const sheet = document.querySelector('dialog[open]');
    expect(sheet?.querySelector('textarea')).not.toBeNull();
    expect(sheet?.textContent).not.toContain('Responsables');
  });
});
