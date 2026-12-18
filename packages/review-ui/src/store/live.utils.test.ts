// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectLive } from './live.utils';

class FakeSocket {
  static all: FakeSocket[] = [];
  sent: string[] = [];
  static readonly OPEN = 1;
  readyState = 0;
  closed = false;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    this.onclose?.();
  }
}

const socket = (index: number) => {
  const found = FakeSocket.all[index];
  if (!found) throw new Error(`no hay conexión ${index}`);
  return found;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  FakeSocket.all = [];
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function start(ticket: () => Promise<string> = async () => 't') {
  const onEvent = vi.fn();
  const onOpen = vi.fn();
  const onPresence = vi.fn();
  const onClose = vi.fn();
  const stop = connectLive({ ticket, onEvent, onOpen, onPresence, onClose });
  return { onEvent, onOpen, onPresence, onClose, stop };
}

describe('connectLive', () => {
  it('entra con el ticket, pide lo atrasado al abrir y entrega los avisos', async () => {
    const { onEvent, onOpen } = start();
    await vi.advanceTimersByTimeAsync(0);
    expect(socket(0).url).toContain('/api/live?ticket=t');
    socket(0).onopen?.();
    socket(0).onmessage?.({ data: 'pong' });
    socket(0).onmessage?.({ data: '{"type":"comments","documentId":"d"}' });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onEvent.mock.calls).toEqual([
      [{ type: 'comments', documentId: 'd' }],
    ]);
  });

  it('se reconecta si se cae, y no después de cerrarlo', async () => {
    const { stop } = start();
    await vi.advanceTimersByTimeAsync(0);
    socket(0).close();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(socket(1).closed).toBe(true);
  });

  it('rehace una conexión que deja de contestar el latido', async () => {
    start();
    await vi.advanceTimersByTimeAsync(0);
    socket(0).onopen?.();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(socket(0).sent).toEqual(['ping']);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(socket(0).closed).toBe(true);
  });

  it('si la instancia no tiene canal en vivo, no insiste', async () => {
    const ticket = vi.fn(async () => {
      throw Object.assign(new Error('not_found'), { status: 404 });
    });
    start(ticket);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(ticket).toHaveBeenCalledTimes(1);
    expect(FakeSocket.all).toHaveLength(0);
  });

  it('los avisos de presencia van a onPresence y no a onEvent', async () => {
    const { onEvent, onPresence } = start();
    await vi.advanceTimersByTimeAsync(0);
    socket(0).onopen?.();
    const presence = {
      type: 'presence',
      online: [
        {
          id: 'u1',
          name: 'Ana',
          avatarAt: null,
          isAgent: false,
          documentIds: ['d'],
        },
      ],
    };
    socket(0).onmessage?.({ data: JSON.stringify(presence) });
    expect(onPresence.mock.calls).toEqual([[presence]]);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('onOpen recibe un envío que manda su estado por la conexión abierta, y no hace nada con otra cerrada', async () => {
    const { onOpen } = start();
    await vi.advanceTimersByTimeAsync(0);
    const open = socket(0);
    open.readyState = FakeSocket.OPEN;
    open.onopen?.();
    const send = onOpen.mock.calls[0]?.[0] as (status: unknown) => void;
    send({ type: 'view', documentId: 'd', away: false });
    expect(open.sent).toEqual([
      '{"type":"view","documentId":"d","away":false}',
    ]);
    open.readyState = 3;
    send({ type: 'view', documentId: null, away: true });
    expect(open.sent).toHaveLength(1);
  });

  it('al caerse avisa con onClose (lo que se sabía de quién está ya no vale) y se reconecta', async () => {
    const { onClose } = start();
    await vi.advanceTimersByTimeAsync(0);
    socket(0).onclose?.();
    expect(onClose).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(2);
  });
});
