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

const ROSA = {
  id: 'g1',
  name: 'Rosa Prueba',
  phone: '3001234567',
  neighborhood: 'Vereda Uno',
  municipality: 'Pueblo',
  isTeam: false,
  attendedAt: null as string | null,
};

type Call = { method: string; url: string; body: unknown };

function fakeApi(options: { conflict?: boolean } = {}) {
  const calls: Call[] = [];
  let event = {
    id: 'e1',
    name: 'Reunión de enero',
    date: '2027-01-05',
    time: '18:00',
    place: 'Sede',
    link: '',
    description: 'Planear el año.',
    labels: [],
    invited: 1,
    attended: 0,
    guests: [ROSA],
    materials: [{ kind: 'deck', id: 'p1' }],
    slug: 'reunion-de-enero',
    signupOpen: true,
    signups: [
      {
        id: 's1',
        name: 'Pedro Nuevo',
        phone: '3009999999',
        neighborhood: 'Centro',
        municipality: 'Pueblo',
        createdAt: '2027-01-01T00:00:00Z',
        known: [{ id: 'g9', name: 'Marta', neighborhood: 'Vereda Dos' }],
      },
    ],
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
      if (url === '/api/decks') {
        const deck = {
          themeId: 'base',
          slides: 1,
          updatedAt: '2026-11-01T00:00:00Z',
          hasDraft: false,
          labels: [],
        };
        return json([
          { ...deck, id: 'p1', title: 'Charla asociada' },
          { ...deck, id: 'p2', title: 'Charla suelta' },
        ]);
      }
      if (url === '/api/events/e1') return json(event);
      if (url === '/api/events/e1/candidates') {
        return json([
          { personId: null, reviewerId: 'r2', name: 'Luis', detail: null },
        ]);
      }
      if (url === '/api/events/e1/guests/g1' && method === 'PATCH') {
        event = {
          ...event,
          attended: 1,
          guests: [{ ...ROSA, attendedAt: '2027-01-05T23:00:00Z' }],
        };
        return json(event);
      }
      if (url === '/api/events/e1/guests' && method === 'POST') {
        if (options.conflict && !body.personId) {
          return json(
            {
              error: 'conflict',
              current: [
                { id: 'g9', name: 'Marta', neighborhood: 'Vereda Dos' },
              ],
            },
            409,
          );
        }
        return json(event);
      }
      if (url === '/api/events/e1/signups/s1/approve') {
        event = { ...event, signups: [] };
        return json(event);
      }
      if (url === '/api/events/e1/guests/g1/invite') {
        return json({ token: 'e1.g1.firma' });
      }
      if (url === '/api/admin/events/e1/export') return json(event.guests);
      if (url.startsWith('/api/admin/events/e1/materials')) return json(event);
      return json({ error: 'not_found' }, 404);
    }),
  );
  return calls;
}

function mount(isAdmin = true) {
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

function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Llena teléfono, barrio y municipio (el nombre, solo si se pide). */
async function fillPerson(name?: string) {
  const inputs = [
    ...dialog().querySelectorAll<HTMLInputElement>(
      'input:not([type="checkbox"])',
    ),
  ];
  const [first, phone, neighborhood, municipality] = inputs;
  if (!first || !phone || !neighborhood || !municipality) {
    throw new Error('faltan campos');
  }
  if (name) type(first, name);
  type(phone, '3019999999');
  type(neighborhood, 'Centro');
  type(municipality, 'Pueblo');
  await wait();
}

const authorize = () =>
  dialog().querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();

beforeEach(() => {
  localStorage.setItem('review:howto-dismissed', '1');
  window.history.replaceState(null, '', '/eventos/e1');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('página de un evento', () => {
  it('muestra los datos, los conteos en los tabs y solo lo asociado', async () => {
    fakeApi();
    const host = mount();
    await wait(400);
    for (const text of [
      'Reunión de enero',
      'Planear el año.',
      '2027-01-05 · 18:00',
      'Sede',
      'Invitadxs (1)',
      'Asistentes (0)',
      'Rosa Prueba',
      'Charla asociada',
    ]) {
      expect(host.textContent).toContain(text);
    }
    expect(host.textContent).not.toContain('Charla suelta');
  });

  it('«Marcar» guarda la asistencia y actualiza el conteo', async () => {
    const calls = fakeApi();
    const host = mount(false);
    await wait(400);
    button('Marcar', host).click();
    await wait(200);
    expect(calls).toContainEqual({
      method: 'PATCH',
      url: '/api/events/e1/guests/g1',
      body: { attended: true },
    });
    expect(host.textContent).toContain('Asistentes (1)');
    // Quien no es admin no asocia materiales.
    expect(host.textContent).not.toContain('Asociar');
  });

  it('alguien del equipo sin datos los completa, y sin autorización no se envía', async () => {
    const calls = fakeApi();
    const host = mount();
    await wait(400);
    button('Agregar', host).click();
    await wait(400);
    expect(dialog().textContent).toContain('Faltan sus datos');
    button('Luis', dialog()).click();
    await wait(400);
    expect(dialog().querySelector('input')?.value).toBe('Luis');
    await fillPerson();
    button('Guardar', dialog()).click();
    await wait(200);
    expect(calls).toHaveLength(0);
    authorize();
    await wait();
    button('Guardar', dialog()).click();
    await wait(200);
    expect(calls[0]?.body).toMatchObject({
      reviewerId: 'r2',
      consent: true,
      attended: true,
      person: { name: 'Luis', phone: '3019999999' },
    });
  });

  it('con un teléfono repetido ofrece a esa persona en vez de duplicarla', async () => {
    const calls = fakeApi({ conflict: true });
    const host = mount();
    await wait(400);
    button('Agregar', host).click();
    await wait(400);
    button('Agregar persona nueva', dialog()).click();
    await wait(400);
    await fillPerson('Otra');
    authorize();
    await wait();
    button('Guardar', dialog()).click();
    await wait(300);
    button('Es Marta', dialog()).click();
    await wait(200);
    expect(calls.at(-1)?.body).toEqual({ personId: 'g9', attended: true });
  });

  it('«Asociar» agrega lo elegido y quita lo desmarcado', async () => {
    const calls = fakeApi();
    const host = mount();
    await wait(400);
    button('Asociar', host).click();
    await wait(400);
    for (const title of ['Charla asociada', 'Charla suelta']) {
      find('label', title, dialog()).querySelector('input')?.click();
    }
    await wait();
    button('Aplicar', dialog()).click();
    await wait(300);
    expect(calls).toEqual([
      {
        method: 'POST',
        url: '/api/admin/events/e1/materials',
        body: { kind: 'deck', id: 'p2' },
      },
      {
        method: 'DELETE',
        url: '/api/admin/events/e1/materials/deck/p1',
        body: undefined,
      },
    ]);
  });

  it('una inscripción pendiente se aprueba como la persona que ya tenía ese teléfono', async () => {
    const calls = fakeApi();
    const host = mount(false);
    await wait(400);
    button('Pendientes (1)', host).click();
    await wait(200);
    expect(host.textContent).toContain('Pedro Nuevo');
    button('Es Marta', host).click();
    await wait(300);
    expect(calls).toContainEqual({
      method: 'POST',
      url: '/api/events/e1/signups/s1/approve',
      body: { personId: 'g9' },
    });
    expect(host.textContent).toContain('Pendientes (0)');
  });

  it('copia el enlace de inscripción con la dirección legible, y el personal tras #', async () => {
    fakeApi();
    const copied: string[] = [];
    vi.stubGlobal('ClipboardItem', undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => void copied.push(text) },
      configurable: true,
    });
    const host = mount();
    await wait(400);
    const choose = async (menu: string, item: string) => {
      host.querySelector<HTMLElement>(`[aria-label="${menu}"]`)?.click();
      await wait(200);
      menuItem(item)?.click();
      await wait(300);
    };
    await choose('Opciones del evento', 'Copiar enlace de inscripción');
    await choose('Opciones de Rosa Prueba', 'Copiar su enlace');
    expect(copied.map((link) => new URL(link))).toMatchObject([
      { pathname: '/inscripcion/reunion-de-enero' },
      { pathname: '/invitacion', hash: '#e1.g1.firma' },
    ]);
  });

  it('un cambio del evento actualiza los materiales sin volver a montarlos', async () => {
    fakeApi();
    const host = mount();
    await wait(400);
    const section = () => host.querySelector('[data-part="collapsible"]');
    const before = section();
    const asked = () =>
      vi.mocked(fetch).mock.calls.filter(([url]) => url === '/api/decks')
        .length;
    const times = asked();
    button('Marcar', host).click();
    await wait(300);
    expect(host.textContent).toContain('Asistentes (1)');
    expect(before).not.toBeNull();
    expect(section()).toBe(before);
    expect(asked()).toBe(times);
  });

  it('el buscador filtra también los pendientes y el conteo sale bajo los tabs', async () => {
    fakeApi();
    const host = mount(false);
    await wait(400);
    button('Pendientes (1)', host).click();
    await wait(200);
    const search = host.querySelector<HTMLInputElement>(
      'input[type="search"], input',
    );
    if (!search) throw new Error('falta el buscador');
    search.value = 'zzz';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(200);
    expect(host.textContent).not.toContain('Pedro Nuevo');
    expect(host.textContent).toContain('Nada coincide');
    expect(host.textContent).toContain('0 de 1');
    const summary = [...host.querySelectorAll('p')].find((item) =>
      item.textContent?.includes('0 de 1'),
    );
    expect(
      host
        .querySelector('nav, [role="tablist"]')
        ?.compareDocumentPosition(summary as Node),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('un tab vacío explica qué hacer', async () => {
    fakeApi();
    const host = mount();
    await wait(400);
    button('Asistentes (0)', host).click();
    await wait(200);
    expect(host.textContent).toContain('Todavía no ha llegado nadie');
    expect(host.textContent).toContain('Marca a cada persona en Invitadxs');
  });

  it('el CSV se pide por la ruta que queda anotada', async () => {
    const calls = fakeApi();
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => {};
    const host = mount();
    await wait(400);
    host
      .querySelector<HTMLElement>('[aria-label="Opciones del evento"]')
      ?.click();
    await wait(200);
    menuItem('Descargar CSV')?.click();
    await wait(200);
    expect(calls.map((call) => call.url)).toEqual([
      '/api/admin/events/e1/export',
    ]);
  });
});
