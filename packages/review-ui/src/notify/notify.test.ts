import type { OverlayApi, SnackbarHandle } from '@enrique/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNotifier } from './notify';
import { MAX_NOTICES, NOTICE_MS } from './notify.constants';

type Shown = Parameters<OverlayApi['snackbar']>[0];

function setup() {
  const shown: Shown[] = [];
  const handles: {
    update: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
  }[] = [];
  const overlay = {
    snackbar: (options: Shown): SnackbarHandle => {
      shown.push(options);
      const handle = { update: vi.fn(), close: vi.fn() };
      handles.push(handle);
      return handle as unknown as SnackbarHandle;
    },
  };
  return { shown, handles, notifier: createNotifier(overlay) };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createNotifier', () => {
  it('traduce el tono al del snackbar y da más tiempo a un error', () => {
    const { shown, notifier } = setup();
    notifier.show('uno');
    notifier.success('dos');
    notifier.error('tres');
    expect(shown.map((item) => [item.tone, item.durationMs])).toEqual([
      ['default', NOTICE_MS.info],
      ['success', NOTICE_MS.success],
      ['danger', NOTICE_MS.error],
    ]);
    expect(NOTICE_MS.error).toBeGreaterThan(NOTICE_MS.info);
  });

  it('el mismo texto y tono renueva el aviso en vez de apilarlo', () => {
    const { shown, handles, notifier } = setup();
    notifier.error('Sin red');
    notifier.error('Sin red');
    expect(shown).toHaveLength(1);
    expect(handles[0]?.update).toHaveBeenCalledWith({
      durationMs: NOTICE_MS.error,
    });
  });

  it('el mismo texto con otro tono es otro aviso', () => {
    const { shown, notifier } = setup();
    notifier.success('Listo');
    notifier.error('Listo');
    expect(shown).toHaveLength(2);
  });

  it('pasado su tiempo, el mismo texto vuelve a mostrarse', () => {
    const { shown, notifier } = setup();
    notifier.success('Guardado');
    vi.advanceTimersByTime(NOTICE_MS.success + 1);
    notifier.success('Guardado');
    expect(shown).toHaveLength(2);
  });

  it('con más de tres a la vez, cierra el más viejo', () => {
    const { handles, notifier } = setup();
    for (let n = 0; n <= MAX_NOTICES; n++) notifier.show(`aviso ${n}`);
    expect(handles).toHaveLength(MAX_NOTICES + 1);
    expect(handles[0]?.close).toHaveBeenCalledTimes(1);
    for (const handle of handles.slice(1)) {
      expect(handle.close).not.toHaveBeenCalled();
    }
  });

  it('tocar un aviso con acción la hace y lo olvida', () => {
    const { shown, notifier } = setup();
    const action = vi.fn();
    notifier.show('Ana comentó', { onClick: action });
    shown[0]?.onClick?.();
    expect(action).toHaveBeenCalledTimes(1);
    notifier.show('Ana comentó', { onClick: action });
    expect(shown).toHaveLength(2);
  });
});
