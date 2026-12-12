// @vitest-environment happy-dom

import type { PersonRef } from '@colaboradocs/review-core';
import { ReviewProvider, useOverlay } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { onMount } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PersonSheet from './PersonSheet';

const me = { id: 'r1', name: 'Ana', isAdmin: false, municipality: null };
const wait = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];
const requested: string[] = [];

function Opener(props: { person: PersonRef }) {
  const overlay = useOverlay();
  onMount(() => void overlay.sheet(PersonSheet, { person: props.person }));
  return null;
}

async function open(person: PersonRef) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider>
            <Opener person={person} />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  await wait(400);
  return document.querySelector('dialog[open]') as HTMLElement;
}

beforeEach(() => {
  requested.length = 0;
  localStorage.setItem(
    'review:session',
    JSON.stringify({ token: 't', reviewer: me }),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      requested.push(url);
      if (url.endsWith('/people/p1')) {
        return new Response(
          JSON.stringify({
            id: 'p1',
            name: 'Luis Gómez',
            municipality: 'Rionegro',
            avatarAt: null,
            labels: [
              {
                id: 'l1',
                name: 'Salud',
                icon: null,
                color: null,
                roles: ['Apoyo', 'Líder'],
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    }),
  );
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('PersonSheet', () => {
  it('muestra nombre, rol y las etiquetas donde tiene un rol', async () => {
    const sheet = await open({
      id: 'p1',
      name: 'Luis Gómez',
      municipality: null,
      avatarAt: null,
    });
    // El nombre sale una vez a la vista; el título de la hoja es solo para lectores de pantalla.
    expect(sheet.querySelector('h2')?.textContent).toBe('Luis Gómez');
    expect(sheet.querySelectorAll('h2')).toHaveLength(1);
    expect(sheet.textContent).toContain('Rionegro');
    expect(sheet.textContent).toContain('Etiquetas');
    expect(sheet.textContent).toContain('Salud');
    expect(sheet.textContent).toContain('Apoyo, Líder');
  });

  it('sin id no pide nada: solo lo que ya se sabe, sin etiquetas', async () => {
    const sheet = await open({
      id: null,
      name: 'Marta',
      municipality: 'Sonsón',
      avatarAt: null,
    });
    expect(sheet.textContent).toContain('Marta');
    expect(sheet.textContent).toContain('Sonsón');
    expect(sheet.textContent).not.toContain('Etiquetas');
    expect(requested.some((url) => url.includes('/people/'))).toBe(false);
  });
});
