// @vitest-environment happy-dom

import { ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HomePage from './HomePage';

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('HomePage con la lista de documentos caída', () => {
  it('el título y los tabs siguen; el error queda dentro del tab y «Reintentar» lo pide de nuevo', async () => {
    localStorage.setItem(
      'review:session',
      JSON.stringify({
        token: 't',
        reviewer: { id: 'r1', name: 'Ana', isAdmin: false, municipality: null },
      }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('[]', { status: 200 })),
    );
    const onRetry = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    render(
      () => (
        <LayersProvider>
          <ReviewProvider>
            <HomePage
              name="Espacio de prueba"
              tab="documents"
              documents={undefined}
              decks={[]}
              failed
              onRetry={onRetry}
            />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    );
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(host.querySelector('h1')?.textContent).toBe('Espacio de prueba');
    expect(host.querySelector('nav[aria-label="Secciones"]')).not.toBeNull();
    expect(host.textContent).toContain('No pudimos traer los documentos');
    const retry = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Reintentar'),
    );
    retry?.click();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('presentaciones caídas: no ofrece «Nueva presentación» como si no hubiera ninguna', async () => {
    localStorage.setItem(
      'review:session',
      JSON.stringify({
        token: 't',
        reviewer: { id: 'r1', name: 'Ana', isAdmin: true, municipality: null },
      }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('[]', { status: 200 })),
    );
    const onDecksChange = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    render(
      () => (
        <LayersProvider>
          <ReviewProvider>
            <HomePage
              name="Espacio de prueba"
              tab="decks"
              documents={[]}
              decks={undefined}
              decksFailed
              onDecksChange={onDecksChange}
            />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    );
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(host.textContent).toContain('No pudimos traer las presentaciones');
    expect(host.textContent).not.toContain('Nueva presentación');
    const retry = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Reintentar'),
    );
    retry?.click();
    expect(onDecksChange).toHaveBeenCalledOnce();
  });
});
