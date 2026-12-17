// @vitest-environment happy-dom

import { ReviewProvider, useReview } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDocumentRoute, useHomeRoute } from './App.hooks';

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

/** Un canal en vivo de mentira: la prueba manda los avisos. */
class FakeSocket {
  static last: FakeSocket | undefined;
  onopen?: () => void;
  onmessage?: (message: { data: string }) => void;
  onclose?: () => void;
  constructor() {
    FakeSocket.last = this;
  }
  send() {}
  close() {}
}

describe('useDocumentRoute: publicación nueva', () => {
  let html = '<p>Antes</p>';
  let fails = false;
  let asked = 0;
  let route: ReturnType<typeof useDocumentRoute> | undefined;
  let dispose: (() => void) | undefined;

  function DocumentProbe() {
    useReview();
    route = useDocumentRoute(() => 'd');
    return null;
  }

  afterEach(() => {
    dispose?.();
    dispose = undefined;
    FakeSocket.last = undefined;
    html = '<p>Antes</p>';
    fails = false;
    asked = 0;
  });

  async function mountDocument() {
    localStorage.setItem(
      'review:session',
      JSON.stringify({
        token: 't',
        reviewer: { id: 'r1', name: 'Ana', isAdmin: false, municipality: null },
      }),
    );
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/live/ticket')
          return jsonReply({ ticket: 'x' }, 200)();
        if (url === '/api/documents/d/content') {
          asked += 1;
          if (fails) return jsonReply({ error: 'internal' }, 500)();
          return jsonReply({ id: 'd', html }, 200)();
        }
        if (url.endsWith('/review')) {
          return jsonReply(
            { comments: [], approvals: [], reviewers: {} },
            200,
          )();
        }
        // Sin notificaciones contestadas, el canal en vivo no se abre.
        if (url === '/api/notifications') {
          return jsonReply({ threads: [], unread: 0 }, 200)();
        }
        return jsonReply([], 200)();
      }),
    );
    const host = document.createElement('div');
    document.body.appendChild(host);
    dispose = render(
      () => (
        <LayersProvider>
          <ReviewProvider documentId="d">
            <DocumentProbe />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    );
    await settle();
  }

  const publish = async (actorName?: string) => {
    FakeSocket.last?.onmessage?.({
      data: JSON.stringify({ type: 'document', documentId: 'd', actorName }),
    });
    await settle();
  };
  const notices = () =>
    [...document.querySelectorAll('[role="status"]')].map((n) => n.textContent);
  const shown = () => (route?.content() as { html?: string } | undefined)?.html;

  it('trae el contenido nuevo y avisa quién lo actualizó', async () => {
    await mountDocument();
    html = '<p>Después</p>';
    await publish('Luis');
    expect(shown()).toBe('<p>Después</p>');
    expect(notices()).toEqual(['Luis actualizó el documento.']);
  });

  it('sin nombre (al reconectar) el aviso es genérico', async () => {
    await mountDocument();
    html = '<p>Después</p>';
    FakeSocket.last?.onopen?.();
    await settle();
    expect(notices()).toEqual(['El documento se actualizó.']);
  });

  it('si el contenido no cambió, o no se pudo pedir, se queda como está y no avisa', async () => {
    await mountDocument();
    const before = route?.content();
    await publish('Luis');
    expect(asked).toBe(2);
    expect(route?.content()).toBe(before);
    fails = true;
    await publish('Luis');
    expect(asked).toBe(3);
    expect(route?.content()).toBe(before);
    expect(route?.content.error).toBeUndefined();
    expect(notices()).toEqual([]);
  });
});
