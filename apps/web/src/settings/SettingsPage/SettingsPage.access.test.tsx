// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';

const admin = {
  id: 'r1',
  name: 'Ana Ruiz',
  isAdmin: true,
  isAgent: false,
  municipality: null,
};

const person = (id: string, name: string, municipality: string | null) => ({
  id,
  name,
  municipality,
  isAdmin: false,
  devices: 0,
  maxDevices: 3,
  locked: false,
});

const PEOPLE = [
  person('p1', 'María Gómez', 'Un municipio'),
  person('p2', 'Luis Pérez', null),
  person('p3', 'Carla Díaz', 'Otro lugar'),
];

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

function mount() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/documents') return json([]);
      if (url === '/api/admin/reviewers') return json(PEOPLE);
      return json({ error: 'not_found' }, 404);
    }),
  );
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: admin }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <App />, host));
  return host;
}

const names = (host: HTMLElement) =>
  [...host.querySelectorAll('main ul li')].map(
    (item) => item.querySelector('div > span')?.textContent?.trim() ?? '',
  );

function search(host: HTMLElement, text: string) {
  const input = host.querySelector<HTMLInputElement>('input[type="search"]');
  if (!input) throw new Error('falta el buscador');
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

beforeEach(() => {
  localStorage.setItem('review:howto-dismissed', '1');
  window.history.replaceState(null, '', '/configuracion/accesos');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('Configuración: accesos', () => {
  it('tiene el mismo buscador de las listas, con «Agregar persona» junto a él', async () => {
    const host = mount();
    await wait(300);
    const input = host.querySelector('input[type="search"]');
    expect(input?.getAttribute('placeholder')).toBe('Buscar personas');
    expect(host.textContent).toContain('Agregar persona');
    expect(names(host)).toHaveLength(3);
  });

  it('lista a las personas por orden alfabético, no por orden de llegada', async () => {
    const host = mount();
    await wait(300);
    expect(names(host).map((name) => name.replace('Tú', '').trim())).toEqual([
      'Carla Díaz',
      'Luis Pérez',
      'María Gómez',
    ]);
  });

  it('filtra por nombre o por rol sin distinguir acentos, dice cuántas son y se puede borrar', async () => {
    const host = mount();
    await wait(300);
    search(host, 'maria');
    await wait(50);
    expect(names(host)).toEqual(['María Gómez']);
    expect(host.textContent).toContain('1 de 3');
    search(host, 'otro lugar');
    await wait(50);
    expect(names(host)).toEqual(['Carla Díaz']);
    host
      .querySelector<HTMLButtonElement>('[aria-label="Borrar búsqueda"]')
      ?.click();
    await wait(50);
    expect(names(host)).toHaveLength(3);
    expect(host.textContent).not.toContain(' de 3');
  });

  it('sin coincidencias lo dice', async () => {
    const host = mount();
    await wait(300);
    search(host, 'zzz');
    await wait(50);
    expect(host.textContent).toContain('Ninguna persona coincide');
  });
});
