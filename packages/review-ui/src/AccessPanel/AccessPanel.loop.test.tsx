// @vitest-environment happy-dom
import { OverlayProvider as UiOverlayProvider } from '@enrique/ui';
// Prueba de regresión: si una recarga vuelve a dispararse a sí misma en bucle, esta
// prueba NO termina (las respuestas simuladas son inmediatas y acaparan el hilo).

import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReviewProvider from '../ReviewProvider/ReviewProvider';
import AccessPanel from './AccessPanel';

const admin = { id: 'r1', name: 'Ana', isAdmin: true, municipality: null };
const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

beforeEach(() => {
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: admin }),
  );
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('AccessPanel montado', () => {
  it('pide la lista de personas una vez, no en bucle', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls.push(url);
        const people = [
          {
            id: 'p1',
            name: 'Luis',
            municipality: 'La Ceja',
            isAdmin: false,
            devices: 0,
            maxDevices: 2,
            locked: false,
          },
        ];
        return new Response(JSON.stringify(people), { status: 200 });
      }),
    );
    const host = document.createElement('div');
    document.body.appendChild(host);
    disposers.push(
      render(
        () => (
          <UiOverlayProvider>
            <ReviewProvider>
              <AccessPanel PersonSheet={() => null} />
            </ReviewProvider>
          </UiOverlayProvider>
        ),
        host,
      ),
    );
    await wait(300);

    const lists = calls.filter((url) => url === '/api/admin/reviewers').length;
    expect(lists).toBeLessThanOrEqual(2);
    expect(host.textContent).toContain('Luis');
  });
});
