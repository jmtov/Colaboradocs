// @vitest-environment happy-dom

import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PublicPage from './PublicPage';
import { type PublicRoute, publicRoute } from './public.utils';

const wait = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

type Call = { url: string; body: unknown };

function fakeApi(replies: Record<string, { status?: number; body?: unknown }>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        calls.push({ url, body: JSON.parse(String(init.body)) });
      }
      const reply = replies[url] ?? { status: 404, body: {} };
      return new Response(
        reply.body === undefined ? null : JSON.stringify(reply.body),
        { status: reply.status ?? 200 },
      );
    }),
  );
  return calls;
}

function mount(route: PublicRoute) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(render(() => <PublicPage route={route} />, host));
  return host;
}

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('publicRoute', () => {
  it('solo dos direcciones se abren sin PIN', () => {
    expect(publicRoute('/inscripcion/enero', '')).toEqual({
      kind: 'signup',
      eventId: 'enero',
    });
    expect(publicRoute('/invitacion', '#a.b.c')).toEqual({
      kind: 'invite',
      token: 'a.b.c',
    });
    expect(publicRoute('/eventos/e1', '')).toBeUndefined();
  });
});

describe('inscripción', () => {
  const open = {
    '/api/public/events/enero': { body: { name: 'Reunión de enero' } },
    '/api/public/events/enero/signups': { status: 202 },
  };

  it('no se envía sin autorización; con ella, confirma', async () => {
    const calls = fakeApi(open);
    const host = mount({ kind: 'signup', eventId: 'enero' });
    await wait();
    expect(host.textContent).toContain('Reunión de enero');
    const inputs = host.querySelectorAll<HTMLInputElement>(
      'input:not([type="checkbox"])',
    );
    const values = ['Rosa', '3001234567', 'Centro', 'Pueblo'];
    values.forEach((value, index) => {
      const input = inputs[index];
      if (!input) throw new Error('falta un campo');
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const send = () =>
      [...host.querySelectorAll('button')]
        .find((item) => item.textContent?.includes('Inscribirme'))
        ?.click();
    send();
    await wait();
    expect(calls).toHaveLength(0);
    host.querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();
    send();
    await wait();
    expect(calls[0]?.body).toMatchObject({
      consent: true,
      person: { name: 'Rosa', phone: '3001234567' },
    });
    expect(host.textContent).toContain('Recibimos tu inscripción');
  });

  it('cerrada lo dice, sin formulario', async () => {
    fakeApi({});
    const host = mount({ kind: 'signup', eventId: 'enero' });
    await wait();
    expect(host.textContent).toContain('La inscripción no está abierta');
    expect(host.querySelector('input')).toBeNull();
  });
});

describe('invitación', () => {
  it('muestra cuándo y dónde', async () => {
    fakeApi({
      '/api/public/invite': {
        body: {
          name: 'Reunión de enero',
          date: '2027-01-05',
          time: '18:00',
          place: 'Sede',
          link: '',
          description: '',
        },
      },
    });
    const host = mount({ kind: 'invite', token: 't' });
    await wait();
    expect(host.textContent).toContain('2027-01-05 · 18:00');
    expect(host.textContent).toContain('Sede');
  });

  it('un enlace muerto no muestra nada del evento', async () => {
    fakeApi({});
    const host = mount({ kind: 'invite', token: 't' });
    await wait();
    expect(host.textContent).toContain('Este enlace ya no sirve');
  });
});
