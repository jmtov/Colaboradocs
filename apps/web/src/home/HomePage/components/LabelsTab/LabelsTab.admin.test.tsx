// @vitest-environment happy-dom

import { menuItem } from '@colaboradocs/review-ui/test/openMenus';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';
import { pickOption } from '@/shared/test/pickOption';

const admin = {
  id: 'r1',
  name: 'Ana',
  isAdmin: true,
  isAgent: false,
  municipality: null,
};
const person = { ...admin, id: 'r2', name: 'Luis', isAdmin: false };

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

type Call = { method: string; url: string; body: unknown };

type FakeLabel = { id: string; name: string; groupId: string | null };
type FakeGroup = { id: string; name: string };

function fakeApi(
  initial: { id: string; name: string; groupId?: string | null }[],
  initialGroups: FakeGroup[] = [],
) {
  const calls: Call[] = [];
  let labels: FakeLabel[] = initial.map((item) => ({
    groupId: null,
    ...item,
  }));
  let groups = [...initialGroups];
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
      if (url === '/api/labels') return json(labels);
      if (url === '/api/label-groups') return json(groups);
      if (url === '/api/admin/labels' && method === 'POST') {
        const body = JSON.parse(String(init?.body));
        const created = {
          id: 'nueva',
          name: body.name,
          groupId: body.groupId ?? null,
        };
        labels = [...labels, created];
        return json(created, 201);
      }
      if (url.startsWith('/api/admin/labels/') && method === 'PATCH') {
        const id = url.split('/').at(-1);
        const change = JSON.parse(String(init?.body));
        labels = labels.map((item) =>
          item.id === id ? { ...item, ...change } : item,
        );
        return json(labels.find((item) => item.id === id));
      }
      if (url.startsWith('/api/admin/labels/') && method === 'DELETE') {
        labels = labels.filter((item) => item.id !== url.split('/').at(-1));
        return new Response(null, { status: 204 });
      }
      if (url === '/api/admin/label-groups' && method === 'POST') {
        const created = {
          id: 'grupo-nuevo',
          name: JSON.parse(String(init?.body)).name,
        };
        groups = [...groups, created];
        return json(created, 201);
      }
      if (url.startsWith('/api/admin/label-groups/') && method === 'PATCH') {
        const id = url.split('/').at(-1) ?? '';
        const name = JSON.parse(String(init?.body)).name;
        groups = groups.map((item) => (item.id === id ? { id, name } : item));
        return json({ id, name });
      }
      if (url.startsWith('/api/admin/label-groups/') && method === 'DELETE') {
        const id = url.split('/').at(-1);
        groups = groups.filter((item) => item.id !== id);
        labels = labels.map((item) =>
          item.groupId === id ? { ...item, groupId: null } : item,
        );
        return new Response(null, { status: 204 });
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
  return calls;
}

function mount(reviewer: typeof admin) {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer }),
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
  window.history.replaceState(null, '', '/etiquetas');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

/** El «Eliminar» de la confirmación abierta (no el del menú que aún está saliendo). */
const confirmButton = () =>
  buttons('Eliminar')
    .filter((item) => !item.closest('[data-part="menu"]'))
    .at(-1);

describe('Home: etiquetas', () => {
  it('un admin ve la lista y «Nueva»; una persona ve la lista sin gestionarla', async () => {
    fakeApi([{ id: 'l1', name: 'Línea uno' }]);
    const host = mount(admin);
    await wait(200);
    expect(host.textContent).toContain('Línea uno');
    expect(buttons('Nueva', host)).toHaveLength(1);
    expect(menuItem('Editar', host)).toBeDefined();
    for (const dispose of disposers.splice(0)) dispose();
    document.body.innerHTML = '';
    const other = mount(person);
    await wait(200);
    expect(other.textContent).toContain('Línea uno');
    expect(buttons('Nueva', other)).toHaveLength(0);
    expect(menuItem('Editar', other)).toBeUndefined();
  });

  it('crea una etiqueta con su nombre y la lista la muestra', async () => {
    const calls = fakeApi([]);
    const host = mount(admin);
    await wait(200);
    expect(host.textContent).toContain('Todavía no hay etiquetas');
    buttons('Nueva etiqueta', host)[0]?.click();
    await wait(300);
    const input =
      document.body.querySelector<HTMLInputElement>('dialog[open] input');
    if (!input) throw new Error('falta el campo de la hoja');
    input.value = '  Línea nueva ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(20);
    buttons('Crear etiqueta').at(-1)?.click();
    await wait(300);
    expect(calls).toEqual([
      {
        method: 'POST',
        url: '/api/admin/labels',
        body: { name: 'Línea nueva', groupId: null },
      },
    ]);
    expect(host.textContent).toContain('Línea nueva');
  });

  it('crear usa el mismo formulario que editar, con descripción', async () => {
    fakeApi([]);
    const host = mount(admin);
    await wait(200);
    menuItem('Nueva etiqueta', host)?.click();
    await wait(300);
    const dialog = document.body.querySelector('dialog[open]');
    expect(dialog?.textContent).toContain('Nombre');
    expect(dialog?.textContent).toContain('Descripción');
  });

  it('renombra con el menú y solo manda el cambio', async () => {
    const calls = fakeApi([{ id: 'l1', name: 'Vieja' }]);
    const host = mount(admin);
    await wait(200);
    menuItem('Editar', host)?.click();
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
        url: '/api/admin/labels/l1',
        body: { name: 'Nueva' },
      },
    ]);
    expect(host.textContent).toContain('Nueva');
    expect(host.textContent).not.toContain('Vieja');
  });

  it('borrar pide confirmar y avisa que lo etiquetado se queda sin ella', async () => {
    const calls = fakeApi([{ id: 'l1', name: 'Una' }]);
    const host = mount(admin);
    await wait(200);
    menuItem('Eliminar', host)?.click();
    await wait(300);
    expect(calls).toEqual([]);
    expect(document.body.textContent).toContain('se quedan sin ella');
    confirmButton()?.click();
    await wait(300);
    expect(calls).toEqual([
      { method: 'DELETE', url: '/api/admin/labels/l1', body: undefined },
    ]);
    expect(host.textContent).not.toContain('Una');
  });

  it('agrupa la lista, crea un grupo y una etiqueta dentro de él', async () => {
    const calls = fakeApi(
      [
        { id: 'l1', name: 'Una', groupId: 'g1' },
        { id: 'l2', name: 'Suelta' },
      ],
      [
        { id: 'g1', name: 'Áreas' },
        { id: 'g2', name: 'Vacío' },
      ],
    );
    const host = mount(admin);
    await wait(200);
    expect([...host.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'Áreas',
      'Vacío',
      'Sin grupo',
    ]);
    expect(host.textContent).toContain('Este grupo no tiene etiquetas');

    menuItem('Nuevo grupo', host)?.click();
    await wait(300);
    const input =
      document.body.querySelector<HTMLInputElement>('dialog[open] input');
    if (!input) throw new Error('falta el campo de la hoja');
    input.value = 'Proyectos';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(20);
    buttons('Crear grupo').at(-1)?.click();
    await wait(300);
    expect(calls).toEqual([
      {
        method: 'POST',
        url: '/api/admin/label-groups',
        body: { name: 'Proyectos' },
      },
    ]);
    expect(host.textContent).toContain('Proyectos');
  });

  it('un grupo vacío solo lo ve un admin', async () => {
    fakeApi(
      [{ id: 'l1', name: 'Una', groupId: 'g1' }],
      [
        { id: 'g1', name: 'Áreas' },
        { id: 'g2', name: 'Vacío' },
      ],
    );
    const other = mount(person);
    await wait(200);
    expect(other.textContent).toContain('Áreas');
    expect(other.textContent).not.toContain('Vacío');
  });

  it('mover una etiqueta de grupo manda solo el grupo; dejarla sin grupo manda null', async () => {
    const calls = fakeApi(
      [{ id: 'l1', name: 'Una', groupId: 'g1' }],
      [
        { id: 'g1', name: 'Áreas' },
        { id: 'g2', name: 'Proyectos' },
      ],
    );
    const host = mount(admin);
    await wait(200);
    const change = async (option: string) => {
      menuItem('Editar', host)?.click();
      await wait(300);
      await pickOption('Grupo', option);
      buttons('Guardar').at(-1)?.click();
      await wait(300);
    };
    await change('Proyectos');
    await change('Sin grupo');
    expect(calls).toEqual([
      { method: 'PATCH', url: '/api/admin/labels/l1', body: { groupId: 'g2' } },
      { method: 'PATCH', url: '/api/admin/labels/l1', body: { groupId: null } },
    ]);
  });

  it('borrar un grupo avisa que sus etiquetas no se borran y las deja sin grupo', async () => {
    const calls = fakeApi(
      [{ id: 'l1', name: 'Una', groupId: 'g1' }],
      [{ id: 'g1', name: 'Áreas' }],
    );
    const host = mount(admin);
    await wait(200);
    menuItem('Eliminar el grupo', host)?.click();
    await wait(300);
    expect(calls).toEqual([]);
    expect(document.body.textContent).toContain('se quedan sin grupo');
    confirmButton()?.click();
    await wait(300);
    expect(calls).toEqual([
      { method: 'DELETE', url: '/api/admin/label-groups/g1', body: undefined },
    ]);
    expect(host.textContent).toContain('Una');
    expect(host.textContent).not.toContain('Áreas');
  });

  it('el buscador aparece con más de 5 etiquetas, filtra por nombre y se puede borrar', async () => {
    fakeApi(
      ['Salud', 'Finanzas', 'Tecnología', 'Plan', 'Legal', 'Prensa'].map(
        (name, index) => ({ id: `l${index}`, name }),
      ),
    );
    const host = mount(admin);
    await wait(200);
    const input = host.querySelector<HTMLInputElement>('input[type="search"]');
    expect(input?.getAttribute('placeholder')).toBe('Buscar etiquetas');
    expect(buttons('Nueva', host)).toHaveLength(1);
    const type = (text: string) => {
      if (!input) throw new Error('falta el buscador');
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const shown = () =>
      [...host.querySelectorAll('li a')].map((item) => item.textContent);
    type('tecnologia');
    await wait(50);
    expect(shown().join(' ')).toContain('Tecnología');
    expect(shown().join(' ')).not.toContain('Salud');
    expect(host.textContent).toContain('1 de 6');
    type('zzz');
    await wait(50);
    expect(host.textContent).toContain('Ninguna etiqueta coincide');
    type('');
    await wait(50);
    expect(shown()).toHaveLength(6);
  });

  it('con 5 etiquetas o menos no hay buscador', async () => {
    fakeApi(
      ['Salud', 'Finanzas', 'Plan', 'Legal', 'Prensa'].map((name, index) => ({
        id: `l${index}`,
        name,
      })),
    );
    const host = mount(admin);
    await wait(200);
    expect(host.querySelector('input[type="search"]')).toBeNull();
    expect(buttons('Nueva', host)).toHaveLength(1);
  });
});
