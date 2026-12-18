// @vitest-environment happy-dom

import { ReviewProvider } from '@colaboradocs/review-ui';
import { OverlayProvider as LayersProvider } from '@enrique/ui';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PresenceDock from './PresenceDock';

const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));
const disposers: (() => void)[] = [];

class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 1;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
    queueMicrotask(() => this.onopen?.());
  }
  send() {}
  close() {}
}

const person = (id: string, name: string, documentIds: string[]) => ({
  id,
  name,
  avatarAt: null,
  isAgent: false,
  documentIds,
});

/** Lo que el canal en vivo le cuenta a esta sesión. */
async function announce(online: ReturnType<typeof person>[]) {
  const socket = FakeSocket.all.at(-1);
  if (!socket?.onmessage) throw new Error('no hay canal en vivo');
  socket.onmessage({ data: JSON.stringify({ type: 'presence', online }) });
  await wait(30);
}

function mount(documentId?: string) {
  localStorage.setItem(
    'review:session',
    JSON.stringify({
      token: 't',
      reviewer: { id: 'yo', name: 'Yo', isAdmin: false, municipality: null },
    }),
  );
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const json = (body: unknown) => new Response(JSON.stringify(body));
      if (url === '/api/notifications') {
        return json({ tasks: [], unread: 0, changes: [], threads: [] });
      }
      if (url === '/api/live/ticket') return json({ ticket: 't' });
      if (url === '/api/documents') return json([]);
      return json({});
    }),
  );
  const host = document.createElement('div');
  document.body.appendChild(host);
  disposers.push(
    render(
      () => (
        <LayersProvider>
          <ReviewProvider>
            <PresenceDock documentId={documentId} />
          </ReviewProvider>
        </LayersProvider>
      ),
      host,
    ),
  );
  return host;
}

const dock = (host: HTMLElement) => host.querySelector('[class*="dock"]');

const faces = (host: HTMLElement) =>
  [...host.querySelectorAll('button[aria-haspopup="dialog"]')].map((item) =>
    item.getAttribute('aria-label'),
  );

beforeEach(() => {
  FakeSocket.all = [];
});

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('PresenceDock', () => {
  it('sin nadie conectado no pinta nada', async () => {
    const host = mount();
    await wait();
    await announce([]);
    expect(dock(host)).toBeNull();
  });

  it('sin documento muestra a todos los conectados, estén donde estén', async () => {
    const host = mount();
    await wait();
    await announce([
      person('1', 'Ana', ['a']),
      person('2', 'Luis', ['b']),
      person('3', 'Sara', []),
    ]);
    expect(faces(host)).toEqual([
      'Ana está conectado',
      'Luis está conectado',
      'Sara está conectado',
    ]);
  });

  it('con `documentId` muestra solo a quienes ven ese documento', async () => {
    const host = mount('a');
    await wait();
    await announce([
      person('1', 'Ana', ['a']),
      person('2', 'Luis', ['b']),
      person('3', 'Sara', []),
      person('4', 'Eva', ['b', 'a']),
    ]);
    expect(faces(host)).toEqual([
      'Ana está viendo este documento',
      'Eva está viendo este documento',
    ]);
  });

  it('con `documentId` y nadie viéndolo no pinta nada, aunque haya conectados', async () => {
    const host = mount('a');
    await wait();
    await announce([person('2', 'Luis', ['b'])]);
    expect(dock(host)).toBeNull();
  });

  it('se actualiza cuando llega otro aviso, y desaparece si se cae el canal', async () => {
    const host = mount();
    await wait();
    await announce([person('1', 'Ana', [])]);
    expect(dock(host)).not.toBeNull();
    expect(faces(host)).toEqual(['Ana está conectado']);
    await announce([person('1', 'Ana', []), person('2', 'Luis', [])]);
    expect(faces(host)).toHaveLength(2);
    FakeSocket.all.at(-1)?.onclose?.();
    await wait(30);
    expect(dock(host)).toBeNull();
  });
});
