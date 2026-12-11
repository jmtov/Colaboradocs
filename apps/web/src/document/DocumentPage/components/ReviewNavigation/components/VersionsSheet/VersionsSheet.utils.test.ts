import { describe, expect, it } from 'vitest';
import { describeVersion } from './VersionsSheet.utils';

describe('describeVersion', () => {
  it('la actual: publicada, con día y hora', () => {
    const text = describeVersion({
      version: '0.2',
      at: '2026-11-10T12:00:00.000Z',
      by: { name: 'Ana', municipality: 'Rionegro' },
      byId: 'r1',
      current: true,
    });
    expect(text).toMatch(/^Publicada el .*2026 a las \d{1,2}:\d{2}$/);
  });

  it('lleva la hora, no solo el día', () => {
    const text = describeVersion({
      version: '0.2',
      at: '2026-11-10T15:45:00.000Z',
      by: null,
      byId: null,
      current: false,
    });
    expect(text).toMatch(/ a las \d{1,2}:\d{2}$/);
  });

  it('la fila de creación dice «Creado»', () => {
    const text = describeVersion({
      version: '',
      at: '2026-11-09T12:00:00.000Z',
      by: { name: 'Ana', municipality: null },
      byId: 'r1',
      current: false,
      created: true,
    });
    expect(text).toMatch(/^Creado el .*2026 a las \d{1,2}:\d{2}$/);
  });

  it('una anterior: reemplazada', () => {
    const text = describeVersion({
      version: '0.1',
      at: '2026-11-09T12:00:00.000Z',
      by: null,
      byId: null,
      current: false,
    });
    expect(text.startsWith('Reemplazada el')).toBe(true);
    expect(text).not.toContain('Por');
  });
});
