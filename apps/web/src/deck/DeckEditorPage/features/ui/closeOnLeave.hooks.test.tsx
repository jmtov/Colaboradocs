// @vitest-environment happy-dom

import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import { navigate } from '@/shared/router/router';
import { useCloseOnLeave } from './closeOnLeave.hooks';

describe('useCloseOnLeave', () => {
  it('cierra al cambiar de página, no al abrir ni al cambiar de slide', async () => {
    window.history.replaceState(null, '', '/p/charla/editar');
    window.dispatchEvent(new PopStateEvent('popstate'));
    const onClose = vi.fn();
    const dispose = createRoot((done) => {
      useCloseOnLeave(onClose);
      return done;
    });
    await Promise.resolve();
    navigate('/p/charla/editar?slide=2');
    await Promise.resolve();
    expect(onClose).not.toHaveBeenCalled();
    navigate('/p/charla');
    await Promise.resolve();
    expect(onClose).toHaveBeenCalledOnce();
    dispose();
  });
});
