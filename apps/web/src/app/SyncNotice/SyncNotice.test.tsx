// @vitest-environment happy-dom
import type { SyncEntry } from '@colaboradocs/review-ui';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SyncNotice from './SyncNotice';

const [entries, setEntries] = createSignal<SyncEntry[]>([]);
const sheet = vi.fn(async () => undefined);
const isOpen = vi.fn(() => false);
const error = vi.fn();
const retry = vi.fn();
const keepMine = vi.fn();
const discard = vi.fn();

vi.mock('@colaboradocs/review-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@colaboradocs/review-ui')>()),
  useOverlay: () => ({ sheet, isOpen }),
  useSnackbar: () => ({ error, success: vi.fn(), show: vi.fn() }),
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
  sheet.mockClear();
  isOpen.mockReturnValue(false);
  error.mockClear();
});

function entry(id: string, status: SyncEntry['status']): SyncEntry {
  return {
    id,
    seq: 1,
    scope: 'ana',
    kind: 'task.comment',
    payload: { kind: 'task.comment', taskId: 't', text: 'x' },
    status,
    createdAt: 0,
    updatedAt: 0,
  } as SyncEntry;
}

function mount() {
  const host = document.createElement('div');
  document.body.append(host);
  disposers.push(render(() => <SyncNotice />, host));
  return host;
}

describe('SyncNotice', () => {
  it('sin nada en la cola no muestra nada', () => {
    expect(mount().querySelector('button')).toBeNull();
  });

  it('lo que espera se avisa con calma, y se cuenta en singular y plural', async () => {
    const host = mount();
    setEntries([entry('a', 'pending')]);
    await wait();
    expect(host.textContent).toContain('1 cambio sin enviar');
    setEntries([entry('a', 'pending'), entry('b', 'sending')]);
    await wait();
    expect(host.textContent).toContain('2 cambios sin enviar');
    expect(host.querySelector('button')?.hasAttribute('data-stuck')).toBe(
      false,
    );
  });

  it('lo que no se pudo enviar se dice primero, resaltado', async () => {
    const host = mount();
    setEntries([
      entry('a', 'pending'),
      entry('b', 'conflict'),
      entry('c', 'rejected'),
    ]);
    await wait();
    expect(host.textContent).toContain('2 cambios no se pudo sincronizar');
    expect(host.textContent).not.toContain('sin enviar');
    expect(host.querySelector('button')?.hasAttribute('data-stuck')).toBe(true);
  });

  it('tocarlo abre la bandeja; con otra hoja abierta, no abre una encima', async () => {
    const host = mount();
    setEntries([entry('a', 'rejected')]);
    await wait();
    host.querySelector('button')?.click();
    expect(sheet).toHaveBeenCalledTimes(1);
    isOpen.mockReturnValue(true);
    host.querySelector('button')?.click();
    expect(sheet).toHaveBeenCalledTimes(1);
  });

  it('un cambio que se traba después avisa una vez; los que ya estaban, no', async () => {
    setEntries([entry('a', 'rejected')]);
    mount();
    await wait();
    expect(error).not.toHaveBeenCalled();
    setEntries([entry('a', 'rejected'), entry('b', 'conflict')]);
    await wait();
    expect(error).toHaveBeenCalledTimes(1);
    setEntries([entry('b', 'conflict')]);
    await wait();
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('los que solo esperan no disparan el aviso de error', async () => {
    mount();
    setEntries([entry('a', 'pending')]);
    await wait();
    expect(error).not.toHaveBeenCalled();
  });
});
