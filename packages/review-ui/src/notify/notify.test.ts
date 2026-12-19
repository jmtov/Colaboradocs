import type { OverlayApi } from '@enrique/ui';
import { describe, expect, it, vi } from 'vitest';
import { createNotifier } from './notify';
import { NOTICE_MS } from './notify.constants';

type Shown = Parameters<OverlayApi['snackbar']>[0];

function setup() {
  const shown: Shown[] = [];
  const overlay = {
    snackbar: (options: Shown) => {
      shown.push(options);
      return { update: vi.fn(), close: vi.fn() };
    },
  };
  return { shown, notifier: createNotifier(overlay) };
}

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

  it('la clave junta texto y tono: lo repetido se renueva, lo distinto no', () => {
    const { shown, notifier } = setup();
    notifier.error('Sin red');
    notifier.error('Sin red');
    notifier.show('Sin red');
    const keys = shown.map((item) => item.key);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('respeta la duración pedida y pasa el onClick', () => {
    const { shown, notifier } = setup();
    const onClick = vi.fn();
    notifier.show('Abrir', { durationMs: 10_000, onClick });
    expect(shown[0]?.durationMs).toBe(10_000);
    shown[0]?.onClick?.();
    expect(onClick).toHaveBeenCalledOnce();
  });
});
