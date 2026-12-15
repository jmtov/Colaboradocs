// @vitest-environment happy-dom
import type { SyncEntry } from '@colaboradocs/review-ui';
import { createSignal, Show } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHideOfflineNotice } from '@/shared/offline/OfflineNotice/OfflineNotice.hooks';
import StatusBar from './StatusBar';

const [entries, setEntries] = createSignal<SyncEntry[]>([]);
const sheet = vi.fn(async () => undefined);
const isOpen = vi.fn(() => false);
const error = vi.fn();
const syncNow = vi.fn(async () => undefined);
const show = vi.fn();
const success = vi.fn();

vi.mock('@colaboradocs/review-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@colaboradocs/review-ui')>()),
  useOverlay: () => ({ sheet, isOpen }),
  useSnackbar: () => ({ error, success, show }),
  useReview: () => ({
    copySavedAt: () => null,
    sync: {
      stuck: () =>
        entries().filter(
          (e) => e.status === 'rejected' || e.status === 'conflict',
        ),
      waiting: () =>
        entries().filter(
          (e) => e.status === 'pending' || e.status === 'sending',
        ),
      syncNow,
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
  syncNow.mockReset();
  syncNow.mockResolvedValue(undefined);
  show.mockClear();
  success.mockClear();
  vi.unstubAllGlobals();
  error.mockClear();
  isOpen.mockReturnValue(false);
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

function mount(savedAt: () => number | null = () => null, fixed = false) {
  const host = document.createElement('div');
  document.body.append(host);
  disposers.push(
    render(() => <StatusBar savedAt={savedAt} fixed={fixed} />, host),
  );
  return host;
}
const bar = () => document.querySelector('[role="status"]');
const text = () =>
  document.querySelector<HTMLButtonElement>('button[class*="text"]');
const syncButton = () =>
  document.querySelector<HTMLButtonElement>('[aria-label="Sincronizar ahora"]');
const COPY = new Date(2026, 11, 10, 15, 30).getTime();

describe('StatusBar: sin conexión', () => {
  it('si todo viene del servidor y no hay cambios, no muestra nada', () => {
    mount();
    expect(bar()).toBeNull();
  });

  it('con una copia dice «Sin conexión» y de cuándo es, sin botón de sincronizar', () => {
    mount(() => COPY);
    expect(bar()?.textContent).toContain('Sin conexión · copia del');
    expect(bar()?.textContent).toContain('2026');
    expect(syncButton()).toBeNull();
  });

  it('dentro de un encabezado va en el flujo; sin encabezado, fija arriba', () => {
    mount(() => COPY);
    expect(bar()?.className).not.toContain('fixed');
    document.body.innerHTML = '';
    mount(() => COPY, true);
    expect(bar()?.className).toContain('fixed');
  });

  it('desaparece al volver a leer del servidor', () => {
    const [savedAt, setSavedAt] = createSignal<number | null>(COPY);
    mount(savedAt);
    expect(bar()).not.toBeNull();
    setSavedAt(null);
    expect(bar()).toBeNull();
  });

  it('se calla mientras una pantalla que no cargó lo pide, y vuelve al salir', () => {
    const [failed, setFailed] = createSignal(true);
    function Failure() {
      useHideOfflineNotice();
      return null;
    }
    const host = document.createElement('div');
    document.body.append(host);
    disposers.push(
      render(
        () => (
          <>
            <StatusBar savedAt={() => COPY} />
            <Show when={failed()}>
              <Failure />
            </Show>
          </>
        ),
        host,
      ),
    );
    expect(bar()).toBeNull();
    setFailed(false);
    expect(bar()).not.toBeNull();
  });
});

describe('StatusBar: cambios sin guardar', () => {
  it('lo que espera se cuenta en singular y plural, con el botón de sincronizar y su punto', async () => {
    mount();
    setEntries([entry('a', 'pending')]);
    await wait();
    expect(bar()?.textContent).toContain('1 cambio sin guardar');
    expect(syncButton()).not.toBeNull();
    expect(document.querySelector('[class*="dot"]')).not.toBeNull();
    setEntries([entry('a', 'pending'), entry('b', 'sending')]);
    await wait();
    expect(bar()?.textContent).toContain('2 cambios sin guardar');
    expect(bar()?.hasAttribute('data-stuck')).toBe(false);
  });

  it('lo que no se pudo enviar se dice así, resaltado', async () => {
    mount();
    setEntries([
      entry('a', 'pending'),
      entry('b', 'conflict'),
      entry('c', 'rejected'),
    ]);
    await wait();
    expect(bar()?.textContent).toContain('2 cambios no se pudo sincronizar');
    expect(bar()?.textContent).not.toContain('sin guardar');
    expect(bar()?.hasAttribute('data-stuck')).toBe(true);
  });

  it('sin conexión y con cambios muestra las dos líneas', async () => {
    mount(() => COPY);
    setEntries([entry('a', 'pending')]);
    await wait();
    expect(bar()?.textContent).toContain('Sin conexión · copia del');
    expect(bar()?.textContent).toContain('1 cambio sin guardar');
  });

  it('con cambios y la pantalla que pide callar la copia, solo queda lo de los cambios', async () => {
    mount(() => COPY);
    setEntries([entry('a', 'pending')]);
    function Failure() {
      useHideOfflineNotice();
      return null;
    }
    const host = document.createElement('div');
    document.body.append(host);
    disposers.push(render(() => <Failure />, host));
    await wait();
    expect(bar()?.textContent).not.toContain('Sin conexión');
    expect(bar()?.textContent).toContain('1 cambio sin guardar');
  });

  it('tocar el texto abre la hoja; con otra hoja abierta, no abre una encima', async () => {
    mount();
    setEntries([entry('a', 'rejected')]);
    await wait();
    text()?.click();
    expect(sheet).toHaveBeenCalledTimes(1);
    isOpen.mockReturnValue(true);
    text()?.click();
    expect(sheet).toHaveBeenCalledTimes(1);
  });

  it('el botón sincroniza ahora y no abre la hoja', async () => {
    mount();
    setEntries([entry('a', 'pending')]);
    await wait();
    syncNow.mockImplementation(async () => {
      setEntries([]);
    });
    syncButton()?.click();
    await wait();
    expect(syncNow).toHaveBeenCalledTimes(1);
    expect(sheet).not.toHaveBeenCalled();
    expect(success).toHaveBeenCalledWith('Todo sincronizado');
  });

  it('si tras sincronizar algo sigue trabado, abre la hoja para decidir', async () => {
    mount();
    setEntries([entry('a', 'rejected')]);
    await wait();
    sheet.mockClear();
    syncButton()?.click();
    await wait();
    expect(syncNow).toHaveBeenCalledTimes(1);
    expect(sheet).toHaveBeenCalledTimes(1);
    expect(success).not.toHaveBeenCalled();
  });

  it('si no hubo conexión con el servidor, lo dice y no abre nada', async () => {
    mount();
    setEntries([entry('a', 'pending')]);
    await wait();
    syncButton()?.click();
    await wait();
    expect(show).toHaveBeenCalledWith(
      'No se pudo conectar con el servidor. Se reintenta solo.',
    );
    expect(sheet).not.toHaveBeenCalled();
  });

  it('sin red del navegador, no intenta: avisa', async () => {
    vi.stubGlobal('navigator', { ...navigator, onLine: false });
    mount();
    setEntries([entry('a', 'pending')]);
    await wait();
    syncButton()?.click();
    await wait();
    expect(syncNow).not.toHaveBeenCalled();
    expect(show).toHaveBeenCalledWith(
      'Sin conexión: se envía al volver la red.',
    );
  });
});

describe('StatusBar: aviso de lo que se traba', () => {
  it('un cambio nuevo que el servidor no aceptó avisa una vez; los de antes, no', async () => {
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

  it('lo que solo espera no dispara el aviso', async () => {
    mount();
    setEntries([entry('a', 'pending')]);
    await wait();
    expect(error).not.toHaveBeenCalled();
  });
});
