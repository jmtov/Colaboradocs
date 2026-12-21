// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/app/App';

const resize = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/Avatar/avatar.utils', async (original) => ({
  ...(await original<typeof import('@/shared/ui/Avatar/avatar.utils')>()),
  resizeToAvatar: resize,
}));

const me = {
  id: 'r2',
  name: 'Luis',
  isAdmin: false,
  isAgent: false,
  municipality: 'Un municipio',
};

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

Object.assign(HTMLElement.prototype, {
  togglePopover() {},
  showPopover() {},
  hidePopover() {},
});

type Call = { method: string; url: string; type?: string };

function fakeApi(devicesFail = false, hasAvatar = false) {
  const calls: Call[] = [];
  let avatar = hasAvatar;
  let devices = [
    {
      id: 'este-dispositivo',
      firstSeenAt: '2026-11-01T00:00:00Z',
      current: true,
    },
    {
      id: 'celular-viejo-1',
      firstSeenAt: '2026-10-05T00:00:00Z',
      current: false,
    },
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), { status });
      if (url === '/api/me/avatar') {
        if (method === 'GET') {
          return avatar
            ? new Response(new Blob(['x'], { type: 'image/webp' }))
            : json({ error: 'not_found' }, 404);
        }
        const type = (init?.headers as Record<string, string>)?.[
          'Content-Type'
        ];
        calls.push({ method, url, type });
        avatar = method === 'PUT';
        return new Response(null, { status: 204 });
      }
      if (method !== 'GET') calls.push({ method, url });
      if (url === '/api/me/person') return json(null);
      if (url === '/api/space') return json({ name: 'Mi espacio' });
      if (url === '/api/documents') return json([]);
      if (url === '/api/tasks') return json([]);
      if (url === '/api/me/devices' && method === 'GET') {
        return devicesFail
          ? json({ error: 'server' }, 500)
          : json({ devices, max: 3 });
      }
      if (url.startsWith('/api/me/devices/') && method === 'DELETE') {
        const id = decodeURIComponent(url.split('/').at(-1) ?? '');
        devices = devices.filter((item) => item.id !== id);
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
    JSON.stringify({ token: 't', reviewer: me }),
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
  let count = 0;
  // una subclase y no un objeto suelto: la imagen necesita `new URL()` para no dar error
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => `blob:avatar-${++count}`;
      static revokeObjectURL = () => {};
    },
  );
  resize.mockReset();
  localStorage.setItem('review:howto-dismissed', '1');
  window.history.replaceState(null, '', '/configuracion');
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo = () => {};
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('Configuración: perfil', () => {
  it('muestra quién eres, el tema y los dispositivos, con el de ahora marcado', async () => {
    fakeApi();
    const host = mount();
    await wait(300);
    expect(host.querySelector('h1')?.textContent).toBe('Configuración');
    expect(host.textContent).toContain('Luis');
    expect(host.textContent).toContain('Persona');
    expect(host.textContent).toContain('Un municipio');
    expect(host.querySelector('[aria-label="Tema"]')).not.toBeNull();
    expect(host.textContent).toContain('2 de 3 dispositivos');
    expect(host.textContent).toContain('Este dispositivo');
    expect(host.textContent).toContain('Dispositivo celula');
  });

  it('cerrar la sesión de otro dispositivo pide confirmar, lo quita y sigues dentro', async () => {
    const calls = fakeApi();
    const host = mount();
    await wait(300);
    // El primero es «este dispositivo»; el segundo, el celular viejo.
    buttons('Cerrar sesión', host)[1]?.click();
    await wait(300);
    expect(calls).toEqual([]);
    buttons('Cerrar sesión').at(-1)?.click();
    await wait(400);
    expect(calls).toEqual([
      { method: 'DELETE', url: '/api/me/devices/celular-viejo-1' },
    ]);
    expect(host.textContent).toContain('1 de 3 dispositivos');
    expect(host.textContent).not.toContain('Dispositivo celula');
    expect(localStorage.getItem('review:session')).not.toBeNull();
  });

  it('cerrar la sesión de este dispositivo te saca', async () => {
    const calls = fakeApi();
    const host = mount();
    await wait(300);
    buttons('Cerrar sesión', host)[0]?.click();
    await wait(300);
    buttons('Cerrar sesión').at(-1)?.click();
    await wait(400);
    expect(calls).toEqual([
      { method: 'DELETE', url: '/api/me/devices/este-dispositivo' },
    ]);
    expect(localStorage.getItem('review:session')).toBeNull();
  });

  it('si no carga la lista de dispositivos, lo dice y lo demás sigue', async () => {
    fakeApi(true);
    const host = mount();
    await wait(300);
    expect(host.textContent).toContain('No pudimos traer los dispositivos');
    expect(host.textContent).toContain('Luis');
  });

  it('«Reintentar» vuelve a pedir la lista de dispositivos', async () => {
    fakeApi(true);
    const host = mount();
    await wait(300);
    const asked = () =>
      vi
        .mocked(fetch)
        .mock.calls.filter(([url]) => String(url) === '/api/me/devices').length;
    expect(asked()).toBe(1);
    buttons('Reintentar', host)[0]?.click();
    await wait(300);
    expect(asked()).toBe(2);
  });

  const choose = (host: HTMLElement, file: File) => {
    const input = host.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('falta el selector de archivo');
    Object.defineProperty(input, 'files', {
      value: [file],
      configurable: true,
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  it('sin imagen muestra las iniciales; subir una la reduce, la manda con su tipo y la muestra', async () => {
    const calls = fakeApi();
    resize.mockResolvedValue(new Blob(['chica'], { type: 'image/webp' }));
    const host = mount();
    await wait(300);
    expect(host.querySelector('main img')).toBeNull();
    expect(host.textContent).toContain('L');
    expect(buttons('Subir imagen', host)).toHaveLength(1);
    choose(host, new File(['grande'], 'foto.png', { type: 'image/png' }));
    await wait(300);
    expect(calls).toEqual([
      { method: 'PUT', url: '/api/me/avatar', type: 'image/webp' },
    ]);
    expect(host.querySelector('main img')?.getAttribute('src')).toBe(
      'blob:avatar-1',
    );
    expect(buttons('Cambiar imagen', host)).toHaveLength(1);
  });

  it('si el archivo no es una imagen que se pueda usar, avisa y no sube nada', async () => {
    const calls = fakeApi();
    resize.mockResolvedValue(null);
    const host = mount();
    await wait(300);
    choose(host, new File(['no'], 'nota.txt', { type: 'text/plain' }));
    await wait(300);
    expect(calls).toEqual([]);
    expect(document.body.textContent).toContain('no se pudo usar');
  });

  it('con imagen se puede quitar', async () => {
    const calls = fakeApi(false, true);
    const host = mount();
    await wait(300);
    expect(host.querySelector('main img')).not.toBeNull();
    buttons('Quitar', host)[0]?.click();
    await wait(300);
    expect(calls).toEqual([
      { method: 'DELETE', url: '/api/me/avatar', type: 'application/json' },
    ]);
    expect(host.querySelector('main img')).toBeNull();
  });
});
