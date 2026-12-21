// @vitest-environment happy-dom

import { menuItem } from '@colaboradocs/review-ui/test/openMenus';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';

const wait = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

const MINE = {
  id: 'g1',
  name: 'Ana',
  phone: '3001234567',
  neighborhood: 'Vereda Uno',
  municipality: 'Pueblo',
  isTeam: true,
};

type Call = { method: string; url: string; body: unknown };

function fakeApi(start: typeof MINE | null = null) {
  const calls: Call[] = [];
  let mine = start;
  let link = {
    person: null as typeof MINE | null,
    duplicates: [] as unknown[],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      const json = (value: unknown, status = 200) =>
        new Response(JSON.stringify(value), { status });
      if (method !== 'GET') calls.push({ method, url, body });
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/documents') return json([]);
      if (url === '/api/me/devices') return json({ devices: [], max: 3 });
      if (url === '/api/me/person') {
        if (method === 'PUT') mine = { ...MINE, ...body.person };
        if (method === 'DELETE') {
          mine = null;
          return new Response(null, { status: 204 });
        }
        return json(mine);
      }
      if (url === '/api/admin/reviewers') {
        return json([
          {
            id: 'p2',
            name: 'Luis Pérez',
            municipality: null,
            isAdmin: false,
            devices: 0,
            maxDevices: 3,
            locked: false,
          },
        ]);
      }
      if (url === '/api/admin/people') {
        return json([
          { personId: 'g9', reviewerId: null, name: 'Marta', detail: 'Centro' },
          { personId: 'g3', reviewerId: 'p3', name: 'Carla', detail: null },
        ]);
      }
      if (url === '/api/admin/people/by-reviewer/p2') return json(link);
      if (url === '/api/admin/people/by-reviewer/p2/choose') {
        link = {
          person: { ...MINE, id: body.keep, name: 'Marta' },
          duplicates: body.drop
            ? []
            : [{ id: 'g7', name: 'Otra', neighborhood: 'Alto' }],
        };
        return json(link);
      }
      return json({ error: 'not_found' }, 404);
    }),
  );
  return calls;
}

function mount(path: string, isAdmin = false) {
  window.history.replaceState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  const me = {
    id: 'r1',
    name: 'Ana',
    isAdmin,
    isAgent: false,
    municipality: null,
  };
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: me }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  return host;
}

const find = (selector: string, text: string, root: ParentNode = document) => {
  const found = [...root.querySelectorAll<HTMLElement>(selector)].find((item) =>
    item.textContent?.trim().startsWith(text),
  );
  if (!found) throw new Error(`falta «${text}»`);
  return found;
};
const button = (text: string, root?: ParentNode) => find('button', text, root);
const dialog = () => {
  const open = [...document.querySelectorAll<HTMLElement>('dialog[open]')];
  const last = open.at(-1);
  if (!last) throw new Error('no hay hoja abierta');
  return last;
};

beforeEach(() => {
  localStorage.setItem('review:howto-dismissed', '1');
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('datos de contacto', () => {
  it('en el perfil se agregan con autorización y sin ella no se envían', async () => {
    const calls = fakeApi();
    const host = mount('/configuracion');
    await wait(400);
    button('Agregar datos', host).click();
    await wait(400);
    const [name, phone, neighborhood, municipality] = [
      ...dialog().querySelectorAll<HTMLInputElement>(
        'input:not([type="checkbox"])',
      ),
    ];
    expect(name?.value).toBe('Ana');
    for (const [input, value] of [
      [phone, '3001234567'],
      [neighborhood, 'Vereda Uno'],
      [municipality, 'Pueblo'],
    ] as const) {
      if (!input) throw new Error('falta un campo');
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await wait();
    button('Guardar', dialog()).click();
    await wait(200);
    expect(calls).toHaveLength(0);
    dialog().querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();
    await wait();
    button('Guardar', dialog()).click();
    await wait(300);
    expect(calls[0]).toMatchObject({
      method: 'PUT',
      url: '/api/me/person',
      body: { consent: true, person: { phone: '3001234567' } },
    });
    expect(host.textContent).toContain('Vereda Uno');
  });

  it('en el perfil se borran, tras confirmar', async () => {
    const calls = fakeApi(MINE);
    const host = mount('/configuracion');
    await wait(400);
    button('Borrar mis datos', host).click();
    await wait(300);
    expect(calls).toHaveLength(0);
    button('Borrar', dialog()).click();
    await wait(300);
    expect(calls.map((call) => call.method)).toEqual(['DELETE']);
    expect(host.textContent).toContain('Agregar datos');
  });

  it('un admin enlaza una persona guardada y decide con un teléfono repetido', async () => {
    const calls = fakeApi();
    const host = mount('/configuracion/accesos', true);
    await wait(400);
    menuItem('Editar', host)?.click();
    await wait(400);
    button('Enlazar persona guardada', dialog()).click();
    await wait(400);
    // Solo quienes no tienen acceso.
    expect(dialog().textContent).not.toContain('Carla');
    button('Marta', dialog()).click();
    await wait(400);
    expect(calls.at(-1)?.body).toEqual({ keep: 'g9' });
    button('Dejar estos datos', dialog()).click();
    await wait(300);
    expect(calls.at(-1)?.body).toEqual({ keep: 'g9', drop: 'g7' });
  });
});
