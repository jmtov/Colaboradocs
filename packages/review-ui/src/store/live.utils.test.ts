// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectLive } from './live.utils';

class FakeSocket {
  static all: FakeSocket[] = [];
  sent: string[] = [];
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
  const stop = connectLive({ ticket, onEvent, onOpen });
  return { onEvent, onOpen, stop };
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
});
