// @vitest-environment happy-dom
import type { SyncEntry, SyncOp } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SyncSheet from './SyncSheet';

const [entries, setEntries] = createSignal<SyncEntry[]>([]);
const retry = vi.fn();
const keepMine = vi.fn();
const discard = vi.fn();
const success = vi.fn();
const error = vi.fn();
const confirm = vi.fn(async (..._args: unknown[]) => true as unknown);

vi.mock('@enrique/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@enrique/ui')>()),
  useOverlay: () => ({ confirm }),
}));

vi.mock('@colaboradocs/review-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@colaboradocs/review-ui')>()),
  useSnackbar: () => ({ success, error, show: vi.fn() }),
  useReview: () => ({
    sync: {
      entries,
      stuck: () =>
        entries().filter(
          (e) => e.status === 'rejected' || e.status === 'conflict',
        ),
      waiting: () =>
        entries().filter(
          (e) => e.status === 'pending' || e.status === 'sending',
        ),
      retry,
      keepMine,
      discard,
    },
  }),
}));

const disposers: (() => void)[] = [];
const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  setEntries([]);
  for (const fn of [retry, keepMine, discard, success, error]) fn.mockReset();
  confirm.mockReset();
  confirm.mockResolvedValue(true);
});

function entry(
  id: string,
  status: SyncEntry['status'],
  payload: SyncOp,
  extra: Partial<SyncEntry> = {},
): SyncEntry {
  return {
    id,
    seq: 1,
    scope: 'ana',
    kind: payload.kind,
    payload,
    status,
    createdAt: Date.now(),
    updatedAt: 0,
    ...extra,
  } as SyncEntry;
}

const conflict = entry(
  'c1',
  'conflict',
  {
    kind: 'task.patch',
    taskId: 't',
    patch: { done: true },
    version: 2,
    label: 'Hacer algo',
  },
  {
    reason: 'Otra persona cambió la tarea mientras no tenías conexión.',
    detail: {
      title: 'Hacer algo',
      status: 'doing',
      lastChange: { by: 'Ana', at: new Date().toISOString() },
    },
  },
);
const rejected = entry(
  'r1',
  'rejected',
  {
    kind: 'task.comment',
    taskId: 't',
    text: 'Mi comentario largo',
    label: 'Hacer algo',
  },
  { reason: 'Ya no existe esa tarea (se borró o ya no la ves).' },
);
const waiting = entry('p1', 'pending', {
  kind: 'block.approval',
  documentId: 'd',
  blockId: 'b',
  approved: true,
  label: 'Plan',
});

function mount() {
  const close = vi.fn();
  const host = document.createElement('div');
  document.body.append(host);
  disposers.push(
    render(
      () => <SyncSheet open onClose={() => undefined} close={close} />,
      host,
    ),
  );
  return { host, close };
}

const button = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll('button')].find((b) =>
    b.textContent?.includes(label),
  );

describe('SyncSheet', () => {
  it('lo que no se pudo enviar va primero, con su motivo y lo que escribió la persona', async () => {
    setEntries([waiting, rejected, conflict]);
    const { host } = mount();
    await wait();
    const text = host.textContent ?? '';
    expect(text.indexOf('Necesitan tu decisión')).toBeLessThan(
      text.indexOf('Esperando conexión'),
    );
    expect(text).toContain('Ya no existe esa tarea');
    expect(text).toContain('Mi comentario largo');
    // El conflicto dice quién cambió la tarea y cómo está ahora, en una caja aparte de lo propio.
    expect(text).toContain('Ana cambió la tarea mientras no tenías conexión.');
    expect(text).toContain('Tu cambio · hace un momento');
    expect(text).toContain('Ana · hace un momento');
    expect(text).toContain('Estado: En curso');
    expect(text).toContain('Se envía al volver la conexión.');
  });

  it('un conflicto se resuelve quedándose con el propio o descartándolo; no se «reintenta»', async () => {
    setEntries([conflict]);
    const { host } = mount();
    await wait();
    expect(button(host, 'Reintentar')).toBeUndefined();
    button(host, 'Quedarme con el mío')?.click();
    expect(keepMine).toHaveBeenCalledWith('c1');
    button(host, 'Descartar')?.click();
    await wait();
    expect(discard).toHaveBeenCalledWith('c1');
  });

  it('descartar lo trabado pide confirmación: si se cancela, no se borra', async () => {
    setEntries([conflict]);
    const { host } = mount();
    await wait();
    confirm.mockResolvedValue(false);
    button(host, 'Descartar')?.click();
    await wait();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(discard).not.toHaveBeenCalled();
  });

  it('un rechazo se reintenta o se descarta; no ofrece quedarse con el propio', async () => {
    setEntries([rejected]);
    const { host } = mount();
    await wait();
    expect(button(host, 'Quedarme con el mío')).toBeUndefined();
    button(host, 'Reintentar')?.click();
    expect(retry).toHaveBeenCalledWith('r1');
    button(host, 'Descartar')?.click();
    await wait();
    expect(discard).toHaveBeenCalledWith('r1');
  });

  it('copia el texto de un comentario que no se pudo enviar', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    setEntries([rejected]);
    const { host } = mount();
    await wait();
    button(host, 'Copiar el texto')?.click();
    await wait();
    expect(writeText).toHaveBeenCalledWith('Mi comentario largo');
    expect(success).toHaveBeenCalledWith('Texto copiado');
    vi.unstubAllGlobals();
  });

  it('si no se pudo copiar, avisa', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: vi.fn(async () => Promise.reject(new Error('no'))),
      },
    });
    setEntries([rejected]);
    const { host } = mount();
    await wait();
    button(host, 'Copiar el texto')?.click();
    await wait();
    expect(error).toHaveBeenCalledWith('No se pudo copiar el texto.');
    vi.unstubAllGlobals();
  });

  it('lo que solo espera se puede descartar, pero no reintentar ni copiar, y dice que se envía al volver', async () => {
    const pendingComment = entry('p2', 'pending', {
      kind: 'task.comment',
      taskId: 't',
      text: 'Esperando',
    });
    setEntries([waiting, pendingComment]);
    const { host } = mount();
    await wait();
    expect(button(host, 'Reintentar')).toBeUndefined();
    expect(button(host, 'Copiar el texto')).toBeUndefined();
    expect(host.textContent).toContain('Se envía al volver la conexión.');
    button(host, 'Descartar')?.click();
    await wait();
    // Lo que solo espera red se descarta sin preguntar.
    expect(confirm).not.toHaveBeenCalled();
    expect(discard).toHaveBeenCalledWith('p1');
  });

  it('lo que no se pudo enviar no dice que se envía solo', async () => {
    setEntries([rejected, conflict]);
    const { host } = mount();
    await wait();
    expect(host.textContent).not.toContain('Se envía al volver la conexión.');
  });

  it('se cierra sola cuando no queda nada', async () => {
    setEntries([rejected]);
    const { close } = mount();
    await wait();
    expect(close).not.toHaveBeenCalled();
    setEntries([]);
    await wait();
    expect(close).toHaveBeenCalled();
  });
});
