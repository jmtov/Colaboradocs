// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useOfflineCopy } from './offlineCopy.hooks';

const downloads = {
  has: vi.fn(() => false),
  busy: vi.fn(() => false),
  download: vi.fn(
    async () => ({ ok: true }) as { ok: boolean; message?: string },
  ),
  remove: vi.fn(async () => undefined),
};
const snackbar = { success: vi.fn(), error: vi.fn() };

vi.mock('@colaboradocs/review-ui', () => ({
  useReview: () => ({ downloads }),
  useSnackbar: () => snackbar,
}));

afterEach(() => {
  vi.clearAllMocks();
  downloads.has.mockReturnValue(false);
  downloads.busy.mockReturnValue(false);
  downloads.download.mockResolvedValue({ ok: true });
  vi.unstubAllGlobals();
});

function setup(onLine = true) {
  vi.stubGlobal('navigator', { onLine });
  return createRoot(() =>
    useOfflineCopy(
      'document',
      () => 'd1',
      () => ({ title: 'Acta' }),
    ),
  );
}

describe('useOfflineCopy', () => {
  it('descarga con el tipo, el id y el título, y avisa', async () => {
    await setup().toggle();
    expect(downloads.download).toHaveBeenCalledWith('document', 'd1', {
      title: 'Acta',
    });
    expect(snackbar.success).toHaveBeenCalledWith('Disponible sin conexión.');
  });

  it('si la descarga falla, muestra el motivo', async () => {
    downloads.download.mockResolvedValue({ ok: false, message: 'Sin espacio' });
    await setup().toggle();
    expect(snackbar.error).toHaveBeenCalledWith('Sin espacio');
    expect(snackbar.success).not.toHaveBeenCalled();
  });

  it('sin conexión no intenta descargar', async () => {
    await setup(false).toggle();
    expect(downloads.download).not.toHaveBeenCalled();
    expect(snackbar.error).toHaveBeenCalled();
  });

  it('si ya está descargado, la acción lo quita', async () => {
    downloads.has.mockReturnValue(true);
    const copy = setup();
    expect(copy.label()).toBe('Quitar de sin conexión');
    await copy.toggle();
    expect(downloads.remove).toHaveBeenCalledWith('document', 'd1');
    expect(downloads.download).not.toHaveBeenCalled();
  });

  it('quitar funciona también sin conexión', async () => {
    downloads.has.mockReturnValue(true);
    await setup(false).toggle();
    expect(downloads.remove).toHaveBeenCalled();
  });

  it('mientras descarga no repite la acción', async () => {
    downloads.busy.mockReturnValue(true);
    const copy = setup();
    expect(copy.label()).toBe('Descargando…');
    await copy.toggle();
    expect(downloads.download).not.toHaveBeenCalled();
    expect(downloads.remove).not.toHaveBeenCalled();
  });
});
