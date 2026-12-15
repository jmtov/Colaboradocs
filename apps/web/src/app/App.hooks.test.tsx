// @vitest-environment happy-dom

import { ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHomeRoute } from './App.hooks';

type HomeRoute = ReturnType<typeof useHomeRoute>;

const deck = { id: 'd1', title: 'Presentación de prueba' };

let home: HomeRoute | undefined;
let deckReply: () => Response = jsonReply([], 200);

/** Lee el hook montado; lanza si el componente no se montó, para que el test no pase en falso. */
function current(): HomeRoute {
  if (!home) throw new Error('useHomeRoute no se montó');
  return home;
}

function Probe() {
  home = useHomeRoute(() => 'documents');
  return null;
}

function jsonReply(body: unknown, status: number): () => Response {
  return () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
}

function mountHome(): void {
  localStorage.setItem(
    'review:session',
    JSON.stringify({
      token: 't',
      reviewer: { id: 'r1', name: 'Ana', isAdmin: false, municipality: null },
    }),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/decks') return deckReply();
      return new Response('[]', { status: 200 });
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  render(
    () => (
      <LayersProvider>
        <ReviewProvider>
          <Probe />
        </ReviewProvider>
      </LayersProvider>
    ),
    host,
  );
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
  home = undefined;
  deckReply = jsonReply([], 200);
});

describe('useHomeRoute: presentaciones', () => {
  it('con 200 devuelve la lista y no marca fallo', async () => {
    deckReply = jsonReply([deck], 200);
    mountHome();
    await settle();

    expect(current().decks()).toEqual([deck]);
    expect(current().decksFailed()).toBe(false);
  });

  it('un 404 es como no tener presentaciones, no un fallo', async () => {
    deckReply = jsonReply({ error: 'not_found' }, 404);
    mountHome();
    await settle();

    expect(current().decks()).toEqual([]);
    expect(current().decksFailed()).toBe(false);
  });

  it('un 500 deja la lista sin definir y marca el fallo', async () => {
    deckReply = jsonReply({ error: 'internal' }, 500);
    mountHome();
    await settle();

    expect(current().decks()).toBeUndefined();
    expect(current().decksFailed()).toBe(true);
  });

  it('si el fetch rechaza (sin red) también marca el fallo', async () => {
    deckReply = () => {
      throw new TypeError('Failed to fetch');
    };
    mountHome();
    await settle();

    expect(current().decks()).toBeUndefined();
    expect(current().decksFailed()).toBe(true);
  });

  it('tras un fallo, refetchDecks con respuesta buena se recupera', async () => {
    deckReply = jsonReply({ error: 'internal' }, 500);
    mountHome();
    await settle();
    expect(current().decksFailed()).toBe(true);

    deckReply = jsonReply([deck], 200);
    void current().refetchDecks();
    await settle();

    expect(current().decksFailed()).toBe(false);
    expect(current().decks()).toEqual([deck]);
  });
});
